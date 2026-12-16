import { randomInt } from 'node:crypto';
import { config } from '../config/env.js';
import { pool } from '../config/db.js';
import { ApiError } from '../utils/apiError.js';
import {
  formatCents,
  parseMoneyToCents,
} from '../utils/calculateParkingFee.js';
import {
  generatePaymentReference,
  getSimulatedMobileMoneyStatus,
} from '../utils/generatePaymentReference.js';
import { withTransaction } from '../utils/withTransaction.js';
import {
  assertCurrentFacilityAssignments,
  lockActiveActor,
} from './facilityAccessService.js';
import { lockCheckoutContext } from './checkoutService.js';
import { priceCheckout } from './pricingService.js';

const paymentInsertAttempts = 3;
const paymentSelect = `
  SELECT p.id, p.parking_session_id, p.amount, p.payment_method,
         p.payment_reference, p.status, p.received_by,
         receiver.full_name AS receiver_name,
         DATE_FORMAT(p.paid_at, '%Y-%m-%dT%H:%i:%s.%fZ') AS paid_at,
         p.created_at, ps.ticket_number, ps.status AS session_status,
         DATE_FORMAT(ps.entry_time, '%Y-%m-%dT%H:%i:%s.000Z') AS entry_time,
         DATE_FORMAT(ps.exit_time, '%Y-%m-%dT%H:%i:%s.000Z') AS exit_time,
         ps.duration_minutes, ps.parking_fee,
         f.id AS facility_id, f.name AS facility_name,
         s.id AS slot_id, s.slot_number, s.status AS slot_status,
         v.registration_number, v.vehicle_type
`;
const paymentJoins = `
  FROM payments AS p
  INNER JOIN parking_sessions AS ps ON ps.id = p.parking_session_id
  INNER JOIN facility_users AS fu
    ON fu.facility_id = ps.facility_id AND fu.user_id = ?
  INNER JOIN facilities AS f ON f.id = ps.facility_id
  INNER JOIN parking_slots AS s ON s.id = ps.slot_id
  INNER JOIN vehicles AS v ON v.id = ps.vehicle_id
  LEFT JOIN users AS receiver ON receiver.id = p.received_by
`;

function isDuplicateOf(error, indexName) {
  return error.code === 'ER_DUP_ENTRY'
    && String(error.message).toLowerCase().includes(indexName.toLowerCase());
}

function pageData(page, limit, total) {
  return {
    page,
    limit,
    total,
    total_pages: Math.ceil(total / limit),
  };
}

function toPayment(row) {
  return {
    id: row.id,
    parking_session_id: row.parking_session_id,
    amount: row.amount,
    payment_method: row.payment_method,
    payment_reference: row.payment_reference,
    status: row.status,
    received_by: row.received_by === null
      ? null
      : { id: row.received_by, full_name: row.receiver_name },
    paid_at: row.paid_at,
    created_at: row.created_at,
    session: {
      ticket_number: row.ticket_number,
      status: row.session_status,
      entry_time: row.entry_time,
      exit_time: row.exit_time,
      duration_minutes: row.duration_minutes,
      parking_fee: row.parking_fee,
    },
    vehicle: {
      registration_number: row.registration_number,
      vehicle_type: row.vehicle_type,
    },
    facility: {
      id: row.facility_id,
      name: row.facility_name,
    },
    slot: {
      id: row.slot_id,
      slot_number: row.slot_number,
      status: row.slot_status,
    },
  };
}

async function getPaymentRow(executor, paymentId, userId) {
  const [rows] = await executor.execute(
    `${paymentSelect}
     ${paymentJoins}
     WHERE p.id = ?
     LIMIT 1`,
    [userId, paymentId],
  );
  return rows[0] ?? null;
}

async function insertAudit(connection, {
  userId,
  facilityId,
  action,
  description,
  entityType = 'PAYMENT',
  entityId,
}) {
  await connection.execute(
    `INSERT INTO audit_logs
      (user_id, facility_id, action, description, entity_type, entity_id)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [userId, facilityId, action, description, entityType, entityId],
  );
}

async function insertPendingPayment(connection, {
  sessionId,
  amount,
  method,
  userId,
}) {
  for (let attempt = 0; attempt < paymentInsertAttempts; attempt += 1) {
    const reference = generatePaymentReference();
    try {
      const [result] = await connection.execute(
        `INSERT INTO payments
          (parking_session_id, amount, payment_method, payment_reference, status, received_by)
         VALUES (?, ?, ?, ?, 'PENDING', ?)`,
        [sessionId, amount, method, reference, userId],
      );
      return { id: result.insertId, reference };
    } catch (error) {
      if (!isDuplicateOf(error, 'uq_payments_reference')) {
        throw error;
      }
    }
  }
  throw new ApiError(503, 'A unique payment reference could not be generated. Please retry.');
}

async function assertNoSuccessfulPayment(connection, sessionId) {
  const [rows] = await connection.execute(
    `SELECT id
       FROM payments
      WHERE successful_session_id = ?
      LIMIT 1
      FOR UPDATE`,
    [sessionId],
  );
  if (rows.length > 0) {
    throw new ApiError(409, 'A successful payment already exists for this session.');
  }
}

async function completeSession(connection, context, price, userId) {
  const [sessionUpdate] = await connection.execute(
    `UPDATE parking_sessions
        SET exit_time = ?,
            duration_minutes = ?,
            parking_fee = ?,
            status = 'COMPLETED',
            checked_out_by = ?
      WHERE id = ? AND status = 'ACTIVE'`,
    [
      context.session.pricing_time,
      price.durationMinutes,
      price.parkingFee,
      userId,
      context.session.id,
    ],
  );
  if (sessionUpdate.affectedRows !== 1) {
    throw new ApiError(409, 'The parking session is no longer active.');
  }

  const [slotUpdate] = await connection.execute(
    `UPDATE parking_slots
        SET status = 'AVAILABLE'
      WHERE id = ? AND facility_id = ? AND status = 'OCCUPIED'`,
    [context.slot.id, context.facility.id],
  );
  if (slotUpdate.affectedRows !== 1) {
    throw new ApiError(409, 'The parking slot could not be released safely.');
  }

  await insertAudit(connection, {
    userId,
    facilityId: context.facility.id,
    action: 'PARKING_SESSION_COMPLETED',
    description: `Ticket ${context.session.ticket_number} completed after successful payment.`,
    entityType: 'PARKING_SESSION',
    entityId: context.session.id,
  });
  await insertAudit(connection, {
    userId,
    facilityId: context.facility.id,
    action: 'PARKING_SLOT_RELEASED',
    description: `Slot ${context.slot.slot_number} released after ticket ${context.session.ticket_number} completed.`,
    entityType: 'PARKING_SLOT',
    entityId: context.slot.id,
  });
}

async function finalizePayment(connection, paymentId, status, paidAt) {
  const [result] = await connection.execute(
    `UPDATE payments
        SET status = ?, paid_at = ?
      WHERE id = ? AND status = 'PENDING'`,
    [status, status === 'SUCCESS' ? paidAt : null, paymentId],
  );
  if (result.affectedRows !== 1) {
    throw new ApiError(409, 'The payment is no longer pending.');
  }
}

function checkoutPrice(context, connection) {
  return priceCheckout(connection, {
    ...context.session,
    facility_id: context.facility.id,
    currency: config.parkingCurrency,
  });
}

async function assertSubmittedAmount(inputAmount, calculatedAmount) {
  const submittedCents = parseMoneyToCents(inputAmount);
  const calculatedCents = parseMoneyToCents(calculatedAmount);
  if (submittedCents === null || submittedCents !== calculatedCents) {
    throw new ApiError(400, `Payment amount must exactly match the calculated fee of ${calculatedAmount}.`);
  }
  return formatCents(submittedCents);
}

async function completePaymentResult(connection, paymentId, userId, context) {
  const row = await getPaymentRow(connection, paymentId, userId);
  if (!row) {
    throw new ApiError(404, 'Payment not found.');
  }
  return {
    payment: toPayment(row),
    session: {
      id: row.parking_session_id,
      ticket_number: row.ticket_number,
      status: row.session_status,
      exit_time: row.exit_time,
    },
    slot: {
      id: row.slot_id,
      slot_number: row.slot_number,
      status: row.slot_status,
    },
    facility: context.facility,
  };
}

export async function processPayment(input, userId) {
  try {
    return await withTransaction(async (connection) => {
      const context = await lockCheckoutContext(
        connection,
        input.session_id,
        userId,
        ['OWNER', 'MANAGER', 'CASHIER'],
      );
      const price = await checkoutPrice(context, connection);
      const amount = await assertSubmittedAmount(input.amount, price.parkingFee);
      await assertNoSuccessfulPayment(connection, context.session.id);

      const pendingPayment = await insertPendingPayment(connection, {
        sessionId: context.session.id,
        amount,
        method: input.method,
        userId,
      });
      const status = input.method === 'CASH'
        ? 'SUCCESS'
        : getSimulatedMobileMoneyStatus(
          config.simulatedMobileMoneySuccessRate,
          randomInt(100),
        );
      await finalizePayment(
        connection,
        pendingPayment.id,
        status,
        context.session.pricing_time,
      );

      const action = input.method === 'CASH'
        ? 'CASH_PAYMENT_SUCCEEDED'
        : `MOBILE_MONEY_PAYMENT_${status}`;
      const description = status === 'SUCCESS'
        ? `${input.method} payment ${pendingPayment.reference} succeeded for ${amount} ${price.currency}.`
        : `Simulated Mobile Money payment ${pendingPayment.reference} failed; the session remains active.`;
      await insertAudit(connection, {
        userId,
        facilityId: context.facility.id,
        action,
        description,
        entityId: pendingPayment.id,
      });

      if (status === 'SUCCESS') {
        await completeSession(connection, context, price, userId);
      }

      return completePaymentResult(connection, pendingPayment.id, userId, context);
    });
  } catch (error) {
    if (isDuplicateOf(error, 'uq_payments_successful_session')) {
      throw new ApiError(409, 'A successful payment already exists for this session.');
    }
    throw error;
  }
}

async function findPaymentSession(connection, paymentId) {
  const [rows] = await connection.execute(
    `SELECT p.parking_session_id
       FROM payments AS p
      WHERE p.id = ?
      LIMIT 1`,
    [paymentId],
  );
  if (rows.length === 0) {
    throw new ApiError(404, 'Payment not found.');
  }
  return rows[0].parking_session_id;
}

async function lockPaymentForSession(connection, paymentId, sessionId) {
  const [rows] = await connection.execute(
    `SELECT id, amount, status
       FROM payments
      WHERE id = ? AND parking_session_id = ?
      FOR UPDATE`,
    [paymentId, sessionId],
  );
  if (rows.length === 0) {
    throw new ApiError(404, 'Payment not found.');
  }
  return rows[0];
}

export async function confirmPendingPayment(paymentId, userId) {
  try {
    return await withTransaction(async (connection) => {
      await lockActiveActor(connection, userId, ['OWNER', 'MANAGER']);
      const sessionId = await findPaymentSession(connection, paymentId);
      const context = await lockCheckoutContext(
        connection,
        sessionId,
        userId,
        ['OWNER', 'MANAGER'],
        { actorAlreadyLocked: true },
      );
      const payment = await lockPaymentForSession(connection, paymentId, sessionId);
      if (payment.status !== 'PENDING') {
        throw new ApiError(409, 'Only pending payments can be confirmed.');
      }

      const price = await checkoutPrice(context, connection);
      await assertSubmittedAmount(payment.amount, price.parkingFee);
      await assertNoSuccessfulPayment(connection, sessionId);
      await finalizePayment(connection, paymentId, 'SUCCESS', context.session.pricing_time);
      await insertAudit(connection, {
        userId,
        facilityId: context.facility.id,
        action: 'PAYMENT_CONFIRMED',
        description: `Pending payment ${paymentId} was explicitly confirmed by an authorized manager.`,
        entityId: paymentId,
      });
      await completeSession(connection, context, price, userId);
      return completePaymentResult(connection, paymentId, userId, context);
    });
  } catch (error) {
    if (isDuplicateOf(error, 'uq_payments_successful_session')) {
      throw new ApiError(409, 'A successful payment already exists for this session.');
    }
    throw error;
  }
}

export async function voidPendingPayment(paymentId, userId) {
  return withTransaction(async (connection) => {
    await lockActiveActor(connection, userId, ['OWNER', 'MANAGER']);
    const sessionId = await findPaymentSession(connection, paymentId);
    const context = await lockCheckoutContext(
      connection,
      sessionId,
      userId,
      ['OWNER', 'MANAGER'],
      { actorAlreadyLocked: true },
    );
    const payment = await lockPaymentForSession(connection, paymentId, sessionId);
    if (payment.status !== 'PENDING') {
      throw new ApiError(409, 'Only pending payments can be voided.');
    }

    await finalizePayment(connection, paymentId, 'VOIDED', null);
    await insertAudit(connection, {
      userId,
      facilityId: context.facility.id,
      action: 'PAYMENT_VOIDED',
      description: `Pending payment ${paymentId} was voided by an authorized manager.`,
      entityId: paymentId,
    });
    return completePaymentResult(connection, paymentId, userId, context);
  });
}

export async function getPayment(paymentId, user) {
  const row = await getPaymentRow(pool, paymentId, user.id);
  if (!row) {
    throw new ApiError(404, 'Payment not found.');
  }
  return toPayment(row);
}

export async function listPayments(user, {
  facilityId,
  method,
  status,
  from,
  to,
  page,
  limit,
}) {
  if (facilityId !== undefined) {
    await assertCurrentFacilityAssignments(
      pool,
      user.id,
      [facilityId],
      { includeInactive: true },
    );
  }
  if (from && to && from > to) {
    throw new ApiError(400, 'The from date must be on or before the to date.');
  }

  const filters = [];
  const values = [user.id];
  if (facilityId !== undefined) {
    filters.push('ps.facility_id = ?');
    values.push(facilityId);
  }
  if (method !== undefined) {
    filters.push('p.payment_method = ?');
    values.push(method);
  }
  if (status !== undefined) {
    filters.push('p.status = ?');
    values.push(status);
  }
  if (from !== undefined) {
    filters.push('p.created_at >= ?');
    values.push(`${from} 00:00:00`);
  }
  if (to !== undefined) {
    filters.push('p.created_at < DATE_ADD(?, INTERVAL 1 DAY)');
    values.push(`${to} 00:00:00`);
  }
  const where = filters.length > 0 ? `AND ${filters.join(' AND ')}` : '';
  const joins = `
    FROM payments AS p
    INNER JOIN parking_sessions AS ps ON ps.id = p.parking_session_id
    INNER JOIN facility_users AS fu
      ON fu.facility_id = ps.facility_id AND fu.user_id = ?
  `;
  const [[countRow]] = await pool.execute(
    `SELECT COUNT(*) AS total ${joins} WHERE 1 = 1 ${where}`,
    values,
  );
  const total = Number(countRow.total);
  const [rows] = await pool.execute(
    `${paymentSelect}
     ${paymentJoins}
     WHERE 1 = 1 ${where}
     ORDER BY p.created_at DESC, p.id DESC
     LIMIT ? OFFSET ?`,
    [...values, limit, (page - 1) * limit],
  );
  return {
    items: rows.map(toPayment),
    pagination: pageData(page, limit, total),
  };
}

export async function getPaymentReceipt(paymentId, user) {
  const row = await getPaymentRow(pool, paymentId, user.id);
  if (!row) {
    throw new ApiError(404, 'Payment not found.');
  }
  if (row.status !== 'SUCCESS') {
    throw new ApiError(409, 'A receipt is available only for successful payments.');
  }

  return {
    receipt_number: row.payment_reference,
    parking_ticket_number: row.ticket_number,
    vehicle: {
      registration_number: row.registration_number,
      vehicle_type: row.vehicle_type,
    },
    facility: {
      id: row.facility_id,
      name: row.facility_name,
    },
    parking_slot: {
      id: row.slot_id,
      slot_number: row.slot_number,
    },
    entry_time: row.entry_time,
    exit_time: row.exit_time,
    duration_minutes: row.duration_minutes,
    parking_fee: row.parking_fee,
    payment_amount: row.amount,
    payment_method: row.payment_method,
    payment_reference: row.payment_reference,
    payment_status: row.status,
    cashier: row.received_by === null
      ? null
      : { id: row.received_by, full_name: row.receiver_name },
    paid_at: row.paid_at,
    currency: config.parkingCurrency,
  };
}
