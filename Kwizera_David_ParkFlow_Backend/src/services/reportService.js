import { pool } from '../config/db.js';
import { normalizeRegistration } from '../utils/normalizeRegistration.js';
import {
  dateRangePredicates,
  facilityPredicate,
  pagination,
  resolveFacilityScope,
  vehicleFacilityPredicate,
} from './reportAccessService.js';

function reportFilter(where, values, {
  alias,
  facilityIds,
  startDate,
  endDate,
  dateColumn,
}) {
  const dateRange = dateRangePredicates(dateColumn, startDate, endDate);
  where.push(...dateRange.predicates);
  values.push(...dateRange.values);
  const scope = facilityPredicate(alias, facilityIds);
  if (scope.sql) {
    where.push(scope.sql);
  }
  values.push(...scope.values);
}

function slotStatistics(row) {
  const total = Number(row.total_slots);
  const occupied = Number(row.occupied_slots);
  return {
    total_slots: total,
    available_slots: Number(row.available_slots),
    occupied_slots: occupied,
    maintenance_slots: Number(row.maintenance_slots),
    occupancy_percentage: total === 0
      ? 0
      : Number(((occupied / total) * 100).toFixed(2)),
  };
}

const sessionDurationExpression = `CASE
  WHEN ps.duration_minutes IS NOT NULL THEN ps.duration_minutes
  WHEN ps.status = 'ACTIVE' THEN GREATEST(TIMESTAMPDIFF(MINUTE, ps.entry_time, UTC_TIMESTAMP()), 0)
  ELSE NULL
END`;

export async function getRevenueReport(user, {
  startDate,
  endDate,
  facilityId,
  paymentMethod,
}) {
  const facilityIds = await resolveFacilityScope(user, facilityId);
  const where = ["p.status = 'SUCCESS'"];
  const values = [];
  reportFilter(where, values, {
    alias: 'ps',
    facilityIds,
    startDate,
    endDate,
    dateColumn: 'p.paid_at',
  });
  if (paymentMethod !== undefined) {
    where.push('p.payment_method = ?');
    values.push(paymentMethod);
  }
  const whereSql = where.join(' AND ');

  const [
    [totalRows],
    [methodRows],
    [dateRows],
    [facilityRows],
  ] = await Promise.all([
    pool.execute(
      `SELECT COALESCE(SUM(p.amount), 0.00) AS total_successful_revenue,
              COUNT(*) AS successful_payment_count
         FROM payments AS p
         INNER JOIN parking_sessions AS ps ON ps.id = p.parking_session_id
        WHERE ${whereSql}`,
      values,
    ),
    pool.execute(
      `SELECT p.payment_method, COALESCE(SUM(p.amount), 0.00) AS revenue,
              COUNT(*) AS payment_count
         FROM payments AS p
         INNER JOIN parking_sessions AS ps ON ps.id = p.parking_session_id
        WHERE ${whereSql}
        GROUP BY p.payment_method
        ORDER BY p.payment_method`,
      values,
    ),
    pool.execute(
      `SELECT DATE_FORMAT(DATE(p.paid_at), '%Y-%m-%d') AS report_date,
              COALESCE(SUM(p.amount), 0.00) AS revenue, COUNT(*) AS payment_count
         FROM payments AS p
         INNER JOIN parking_sessions AS ps ON ps.id = p.parking_session_id
        WHERE ${whereSql}
        GROUP BY DATE(p.paid_at)
        ORDER BY DATE(p.paid_at)`,
      values,
    ),
    pool.execute(
      `SELECT f.id AS facility_id, f.name AS facility_name,
              COALESCE(SUM(p.amount), 0.00) AS revenue, COUNT(*) AS payment_count
         FROM payments AS p
         INNER JOIN parking_sessions AS ps ON ps.id = p.parking_session_id
         INNER JOIN facilities AS f ON f.id = ps.facility_id
        WHERE ${whereSql}
        GROUP BY f.id, f.name
        ORDER BY f.name, f.id`,
      values,
    ),
  ]);
  const total = totalRows[0];

  return {
    total_successful_revenue: total.total_successful_revenue,
    successful_payment_count: Number(total.successful_payment_count),
    by_payment_method: methodRows.map((row) => ({
      payment_method: row.payment_method,
      revenue: row.revenue,
      payment_count: Number(row.payment_count),
    })),
    by_date: dateRows.map((row) => ({
      date: row.report_date,
      revenue: row.revenue,
      payment_count: Number(row.payment_count),
    })),
    by_facility: facilityRows.map((row) => ({
      facility_id: row.facility_id,
      facility_name: row.facility_name,
      revenue: row.revenue,
      payment_count: Number(row.payment_count),
    })),
  };
}

export async function getSessionsReport(user, {
  startDate,
  endDate,
  facilityId,
  status,
  vehicleType,
  page = 1,
  limit = 20,
}) {
  const facilityIds = await resolveFacilityScope(user, facilityId);
  const where = ['1 = 1'];
  const values = [];
  reportFilter(where, values, {
    alias: 'ps',
    facilityIds,
    startDate,
    endDate,
    dateColumn: 'ps.entry_time',
  });
  if (status !== undefined) {
    where.push('ps.status = ?');
    values.push(status);
  }
  if (vehicleType !== undefined) {
    where.push('v.vehicle_type = ?');
    values.push(vehicleType);
  }
  const whereSql = where.join(' AND ');

  const [
    [summaryRows],
    [dateRows],
    [facilityRows],
  ] = await Promise.all([
    pool.execute(
      `SELECT COUNT(*) AS total_sessions,
              COALESCE(SUM(ps.status = 'ACTIVE'), 0) AS active_sessions,
              COALESCE(SUM(ps.status = 'COMPLETED'), 0) AS completed_sessions,
              COALESCE(SUM(ps.status = 'CANCELLED'), 0) AS cancelled_sessions,
              COALESCE(SUM(${sessionDurationExpression}), 0) AS total_duration_minutes,
              COALESCE(ROUND(AVG(${sessionDurationExpression}), 2), 0) AS average_duration_minutes
         FROM parking_sessions AS ps
         INNER JOIN vehicles AS v ON v.id = ps.vehicle_id
        WHERE ${whereSql}`,
      values,
    ),
    pool.execute(
      `SELECT DATE_FORMAT(DATE(ps.entry_time), '%Y-%m-%d') AS report_date,
              COUNT(*) AS total_sessions
         FROM parking_sessions AS ps
         INNER JOIN vehicles AS v ON v.id = ps.vehicle_id
        WHERE ${whereSql}
        GROUP BY DATE(ps.entry_time)
        ORDER BY DATE(ps.entry_time)`,
      values,
    ),
    pool.execute(
      `SELECT f.id AS facility_id, f.name AS facility_name, COUNT(*) AS total_sessions
         FROM parking_sessions AS ps
         INNER JOIN vehicles AS v ON v.id = ps.vehicle_id
         INNER JOIN facilities AS f ON f.id = ps.facility_id
        WHERE ${whereSql}
        GROUP BY f.id, f.name
        ORDER BY f.name, f.id`,
      values,
    ),
  ]);
  const total = Number(summaryRows[0].total_sessions);
  const [items] = await pool.execute(
    `SELECT ps.id, ps.ticket_number, ps.facility_id, f.name AS facility_name,
            ps.slot_id, s.slot_number, v.registration_number, v.vehicle_type,
            DATE_FORMAT(ps.entry_time, '%Y-%m-%dT%H:%i:%s.000Z') AS entry_time,
            DATE_FORMAT(ps.exit_time, '%Y-%m-%dT%H:%i:%s.000Z') AS exit_time,
            ${sessionDurationExpression} AS duration_minutes,
            ps.parking_fee, ps.status
       FROM parking_sessions AS ps
       INNER JOIN vehicles AS v ON v.id = ps.vehicle_id
       INNER JOIN facilities AS f ON f.id = ps.facility_id
       INNER JOIN parking_slots AS s ON s.id = ps.slot_id
      WHERE ${whereSql}
      ORDER BY ps.entry_time DESC, ps.id DESC
      LIMIT ? OFFSET ?`,
    [...values, limit, (page - 1) * limit],
  );
  const summary = summaryRows[0];

  return {
    total_sessions: Number(summary.total_sessions),
    status_counts: {
      active: Number(summary.active_sessions),
      completed: Number(summary.completed_sessions),
      cancelled: Number(summary.cancelled_sessions),
    },
    total_duration_minutes: Number(summary.total_duration_minutes),
    average_duration_minutes: Number(summary.average_duration_minutes),
    by_date: dateRows.map((row) => ({
      date: row.report_date,
      total_sessions: Number(row.total_sessions),
    })),
    by_facility: facilityRows.map((row) => ({
      facility_id: row.facility_id,
      facility_name: row.facility_name,
      total_sessions: Number(row.total_sessions),
    })),
    items,
    pagination: pagination(page, limit, total),
  };
}

export async function getVehiclesReport(user, {
  startDate,
  endDate,
  facilityId,
  vehicleType,
  registrationNumber,
  page = 1,
  limit = 20,
}) {
  const facilityIds = await resolveFacilityScope(user, facilityId);
  const where = ['1 = 1'];
  const values = [];
  const dateRange = dateRangePredicates('v.created_at', startDate, endDate);
  where.push(...dateRange.predicates);
  values.push(...dateRange.values);
  const scope = vehicleFacilityPredicate(facilityIds);
  if (scope.sql) {
    where.push(scope.sql);
  }
  values.push(...scope.values);
  if (vehicleType !== undefined) {
    where.push('v.vehicle_type = ?');
    values.push(vehicleType);
  }
  if (registrationNumber !== undefined) {
    where.push('v.registration_number LIKE ?');
    values.push(`%${normalizeRegistration(registrationNumber)}%`);
  }
  const whereSql = where.join(' AND ');
  const [
    [typeRows],
    [items],
  ] = await Promise.all([
    pool.execute(
      `SELECT v.vehicle_type, COUNT(*) AS registrations
         FROM vehicles AS v
        WHERE ${whereSql}
        GROUP BY v.vehicle_type
        ORDER BY v.vehicle_type`,
      values,
    ),
    pool.execute(
      `SELECT v.id, v.registration_number, v.vehicle_type,
              DATE_FORMAT(v.created_at, '%Y-%m-%dT%H:%i:%s.%fZ') AS registered_at
         FROM vehicles AS v
        WHERE ${whereSql}
        ORDER BY v.created_at DESC, v.id DESC
        LIMIT ? OFFSET ?`,
      [...values, limit, (page - 1) * limit],
    ),
  ]);
  const total = typeRows.reduce((count, row) => count + Number(row.registrations), 0);

  return {
    total_registrations: total,
    registrations_by_vehicle_type: typeRows.map((row) => ({
      vehicle_type: row.vehicle_type,
      registrations: Number(row.registrations),
    })),
    items,
    pagination: pagination(page, limit, total),
  };
}

export async function getOccupancyReport(user, {
  facilityId,
  startDate,
  endDate,
}) {
  const facilityIds = await resolveFacilityScope(user, facilityId);
  const scope = facilityIds === null
    ? { sql: null, values: [] }
    : facilityIds.length === 0
      ? { sql: '1 = 0', values: [] }
      : {
        sql: `f.id IN (${facilityIds.map(() => '?').join(', ')})`,
        values: facilityIds,
      };
  const [
    [facilityRows],
    [timeRows],
  ] = await Promise.all([
    pool.execute(
      `SELECT f.id AS facility_id, f.name AS facility_name,
              COUNT(s.id) AS total_slots,
              COALESCE(SUM(s.status = 'AVAILABLE'), 0) AS available_slots,
              COALESCE(SUM(s.status = 'OCCUPIED'), 0) AS occupied_slots,
              COALESCE(SUM(s.status = 'MAINTENANCE'), 0) AS maintenance_slots
         FROM facilities AS f
         LEFT JOIN parking_slots AS s ON s.facility_id = f.id
        WHERE ${scope.sql ?? '1 = 1'}
        GROUP BY f.id, f.name
        ORDER BY f.name, f.id`,
      scope.values,
    ),
    pool.execute(
      `SELECT DATE_FORMAT(UTC_TIMESTAMP(3), '%Y-%m-%dT%H:%i:%s.%fZ') AS as_of_utc`,
    ),
  ]);
  const totals = facilityRows.reduce((result, row) => ({
    total_slots: result.total_slots + Number(row.total_slots),
    available_slots: result.available_slots + Number(row.available_slots),
    occupied_slots: result.occupied_slots + Number(row.occupied_slots),
    maintenance_slots: result.maintenance_slots + Number(row.maintenance_slots),
  }), {
    total_slots: 0,
    available_slots: 0,
    occupied_slots: 0,
    maintenance_slots: 0,
  });
  const total = slotStatistics(totals);

  return {
    as_of_utc: timeRows[0].as_of_utc,
    current_snapshot: true,
    historical_data_available: false,
    requested_period: {
      start_date: startDate ?? null,
      end_date: endDate ?? null,
      applied: false,
    },
    ...total,
    by_facility: facilityRows.map((row) => ({
      facility_id: row.facility_id,
      facility_name: row.facility_name,
      ...slotStatistics(row),
    })),
  };
}
