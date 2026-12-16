import { config } from '../config/env.js';
import { ApiError } from '../utils/apiError.js';
import { withTransaction } from '../utils/withTransaction.js';
import {
  assertFacilityAssignments,
  lockActiveActor,
} from './facilityAccessService.js';
import { priceCheckout } from './pricingService.js';

export async function lockCheckoutContext(
  connection,
  sessionId,
  userId,
  allowedRoles,
  { actorAlreadyLocked = false } = {},
) {
  if (!actorAlreadyLocked) {
    await lockActiveActor(connection, userId, allowedRoles);
  }

  const [lookupRows] = await connection.execute(
    'SELECT facility_id FROM parking_sessions WHERE id = ? LIMIT 1',
    [sessionId],
  );
  const lookup = lookupRows[0];
  if (!lookup) {
    throw new ApiError(404, 'Parking session not found.');
  }

  const [facilityRows] = await connection.execute(
    `SELECT id, name, location, is_active
       FROM facilities
      WHERE id = ?
      FOR UPDATE`,
    [lookup.facility_id],
  );
  const facility = facilityRows[0];
  if (!facility) {
    throw new ApiError(404, 'Facility not found.');
  }
  await assertFacilityAssignments(
    connection,
    userId,
    [facility.id],
    { includeInactive: true },
  );
  if (!facility.is_active) {
    throw new ApiError(409, 'Checkout cannot be processed while the facility is inactive.');
  }

  const [sessionRows] = await connection.execute(
    `SELECT ps.id, ps.ticket_number, ps.facility_id, ps.slot_id, ps.status,
            DATE_FORMAT(ps.entry_time, '%Y-%m-%dT%H:%i:%s.000Z') AS entry_time,
            DATE_FORMAT(UTC_TIMESTAMP(3), '%Y-%m-%dT%H:%i:%s.%fZ') AS calculation_time,
            DATE_FORMAT(UTC_TIMESTAMP(3), '%Y-%m-%d %H:%i:%s.%f') AS pricing_time,
            GREATEST(TIMESTAMPDIFF(SECOND, ps.entry_time, UTC_TIMESTAMP(3)), 0) AS duration_seconds,
            v.registration_number, v.vehicle_type
       FROM parking_sessions AS ps
       INNER JOIN vehicles AS v ON v.id = ps.vehicle_id
      WHERE ps.id = ?
      FOR UPDATE`,
    [sessionId],
  );
  const session = sessionRows[0];
  if (!session) {
    throw new ApiError(404, 'Parking session not found.');
  }
  if (session.status !== 'ACTIVE') {
    throw new ApiError(409, 'Only active parking sessions can be checked out.');
  }

  const [slotRows] = await connection.execute(
    `SELECT id, facility_id, slot_number, status
       FROM parking_slots
      WHERE id = ?
      FOR UPDATE`,
    [session.slot_id],
  );
  const slot = slotRows[0];
  if (!slot || String(slot.facility_id) !== String(session.facility_id)) {
    throw new ApiError(409, 'The parking session slot is no longer available.');
  }
  if (slot.status !== 'OCCUPIED') {
    throw new ApiError(409, 'The parking session slot is not marked occupied.');
  }

  return {
    session,
    facility,
    slot,
    currency: config.parkingCurrency,
  };
}

async function recordAudit(connection, { userId, facilityId, action, description, entityId }) {
  await connection.execute(
    `INSERT INTO audit_logs
      (user_id, facility_id, action, description, entity_type, entity_id)
     VALUES (?, ?, ?, ?, 'PARKING_SESSION', ?)`,
    [userId, facilityId, action, description, entityId],
  );
}

export async function getCheckoutSummary(sessionId, userId) {
  return withTransaction(async (connection) => {
    const context = await lockCheckoutContext(
      connection,
      sessionId,
      userId,
      ['OWNER', 'MANAGER', 'CASHIER'],
    );
    const price = await priceCheckout(connection, {
      ...context.session,
      facility_id: context.facility.id,
      currency: context.currency,
    });

    await recordAudit(connection, {
      userId,
      facilityId: context.facility.id,
      action: 'CHECKOUT_CALCULATED',
      description: `Checkout fee ${price.parkingFee} ${price.currency} calculated for ticket ${context.session.ticket_number}.`,
      entityId: context.session.id,
    });

    return {
      session_id: context.session.id,
      ticket_number: context.session.ticket_number,
      registration_number: context.session.registration_number,
      vehicle_type: context.session.vehicle_type,
      facility_name: context.facility.name,
      slot_number: context.slot.slot_number,
      entry_time: context.session.entry_time,
      calculated_at: context.session.calculation_time,
      duration_minutes: price.durationMinutes,
      parking_fee: price.parkingFee,
      currency: price.currency,
      pricing_rule: {
        id: price.pricingRule.id,
        hourly_rate: price.pricingRule.hourly_rate,
        minimum_charge: price.pricingRule.minimum_charge,
        maximum_daily_charge: price.pricingRule.maximum_daily_charge,
        grace_period_minutes: price.pricingRule.grace_period_minutes,
      },
    };
  });
}
