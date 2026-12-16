import { pool } from '../config/db.js';
import {
  facilityPredicate,
  resolveFacilityScope,
  vehicleFacilityPredicate,
} from './reportAccessService.js';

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

export async function getDashboardOverview(user, { facilityId } = {}) {
  const facilityIds = await resolveFacilityScope(user, facilityId);
  const slotsFilter = facilityPredicate('s', facilityIds);
  const sessionsFilter = facilityPredicate('ps', facilityIds);
  const paymentsFilter = facilityPredicate('ps', facilityIds);
  const vehiclesFilter = vehicleFacilityPredicate(facilityIds);

  const [
    [slotRows],
    [activeSessionRows],
    [vehicleRows],
    [revenueRows],
    [paymentMethodRows],
    [activityRows],
  ] = await Promise.all([
    pool.execute(
      `SELECT COUNT(*) AS total_slots,
              COALESCE(SUM(s.status = 'AVAILABLE'), 0) AS available_slots,
              COALESCE(SUM(s.status = 'OCCUPIED'), 0) AS occupied_slots,
              COALESCE(SUM(s.status = 'MAINTENANCE'), 0) AS maintenance_slots
         FROM parking_slots AS s
        WHERE ${slotsFilter.sql ?? '1 = 1'}`,
      slotsFilter.values,
    ),
    pool.execute(
      `SELECT ps.facility_id, f.name AS facility_name,
              v.vehicle_type, COUNT(*) AS active_sessions
         FROM parking_sessions AS ps
         INNER JOIN facilities AS f ON f.id = ps.facility_id
         INNER JOIN vehicles AS v ON v.id = ps.vehicle_id
        WHERE ps.status = 'ACTIVE'
          AND ${sessionsFilter.sql ?? '1 = 1'}
        GROUP BY ps.facility_id, f.name, v.vehicle_type
        ORDER BY f.name, v.vehicle_type`,
      sessionsFilter.values,
    ),
    pool.execute(
      `SELECT v.vehicle_type, COUNT(*) AS registration_count
         FROM vehicles AS v
        WHERE v.created_at >= UTC_DATE()
          AND v.created_at < DATE_ADD(UTC_DATE(), INTERVAL 1 DAY)
          AND ${vehiclesFilter.sql ?? '1 = 1'}
        GROUP BY v.vehicle_type
        ORDER BY v.vehicle_type`,
      vehiclesFilter.values,
    ),
    pool.execute(
      `SELECT COALESCE(SUM(CASE WHEN p.status = 'SUCCESS' THEN p.amount ELSE 0 END), 0.00)
                AS total_successful_revenue,
              COALESCE(SUM(CASE
                WHEN p.status = 'SUCCESS' AND p.paid_at >= UTC_DATE()
                  AND p.paid_at < DATE_ADD(UTC_DATE(), INTERVAL 1 DAY)
                THEN p.amount ELSE 0 END), 0.00) AS today_successful_revenue,
              COALESCE(SUM(CASE
                WHEN p.status = 'SUCCESS'
                  AND p.paid_at >= DATE_FORMAT(UTC_DATE(), '%Y-%m-01')
                  AND p.paid_at < DATE_ADD(UTC_DATE(), INTERVAL 1 DAY)
                THEN p.amount ELSE 0 END), 0.00) AS month_successful_revenue,
              COUNT(CASE WHEN p.status = 'SUCCESS' THEN 1 END) AS successful_payments,
              COUNT(CASE WHEN p.status = 'PENDING' THEN 1 END) AS pending_payments,
              COUNT(CASE WHEN p.status = 'FAILED' THEN 1 END) AS failed_payments,
              DATE_FORMAT(UTC_TIMESTAMP(3), '%Y-%m-%dT%H:%i:%s.%fZ') AS as_of_utc
         FROM payments AS p
         INNER JOIN parking_sessions AS ps ON ps.id = p.parking_session_id
        WHERE ${paymentsFilter.sql ?? '1 = 1'}`,
      paymentsFilter.values,
    ),
    pool.execute(
      `SELECT p.payment_method, COALESCE(SUM(p.amount), 0.00) AS revenue,
              COUNT(*) AS successful_payments
         FROM payments AS p
         INNER JOIN parking_sessions AS ps ON ps.id = p.parking_session_id
        WHERE p.status = 'SUCCESS'
          AND ${paymentsFilter.sql ?? '1 = 1'}
        GROUP BY p.payment_method
        ORDER BY p.payment_method`,
      paymentsFilter.values,
    ),
    (async () => {
      const entryFilter = facilityPredicate('ps', facilityIds);
      const completedFilter = facilityPredicate('ps', facilityIds);
      const successfulPaymentFilter = facilityPredicate('ps', facilityIds);
      return pool.execute(
        `SELECT activity_type, entity_id, ticket_number, registration_number,
                facility_id, facility_name, amount, status, occurred_at
           FROM (
             SELECT 'VEHICLE_ENTRY' AS activity_type,
                    ps.id AS entity_id, ps.ticket_number,
                    v.registration_number, f.id AS facility_id, f.name AS facility_name,
                    NULL AS amount, ps.status,
                    DATE_FORMAT(ps.entry_time, '%Y-%m-%dT%H:%i:%s.000Z') AS occurred_at
               FROM parking_sessions AS ps
               INNER JOIN vehicles AS v ON v.id = ps.vehicle_id
               INNER JOIN facilities AS f ON f.id = ps.facility_id
              WHERE ${entryFilter.sql ?? '1 = 1'}
             UNION ALL
             SELECT 'SESSION_COMPLETED' AS activity_type,
                    ps.id AS entity_id, ps.ticket_number,
                    v.registration_number, f.id AS facility_id, f.name AS facility_name,
                    ps.parking_fee AS amount, ps.status,
                    DATE_FORMAT(ps.exit_time, '%Y-%m-%dT%H:%i:%s.000Z') AS occurred_at
               FROM parking_sessions AS ps
               INNER JOIN vehicles AS v ON v.id = ps.vehicle_id
               INNER JOIN facilities AS f ON f.id = ps.facility_id
              WHERE ps.status = 'COMPLETED'
                AND ${completedFilter.sql ?? '1 = 1'}
             UNION ALL
             SELECT 'PAYMENT_SUCCEEDED' AS activity_type,
                    p.id AS entity_id, ps.ticket_number,
                    v.registration_number, f.id AS facility_id, f.name AS facility_name,
                    p.amount, p.status,
                    DATE_FORMAT(p.paid_at, '%Y-%m-%dT%H:%i:%s.000Z') AS occurred_at
               FROM payments AS p
               INNER JOIN parking_sessions AS ps ON ps.id = p.parking_session_id
               INNER JOIN vehicles AS v ON v.id = ps.vehicle_id
               INNER JOIN facilities AS f ON f.id = ps.facility_id
              WHERE p.status = 'SUCCESS'
                AND ${successfulPaymentFilter.sql ?? '1 = 1'}
           ) AS recent_activity
          ORDER BY occurred_at DESC, entity_id DESC
          LIMIT ?`,
        [
          ...entryFilter.values,
          ...completedFilter.values,
          ...successfulPaymentFilter.values,
          20,
        ],
      );
    })(),
  ]);

  const activeByFacility = new Map();
  const activeByVehicleType = new Map();
  let activeSessions = 0;
  for (const row of activeSessionRows) {
    const count = Number(row.active_sessions);
    activeSessions += count;
    const facilityKey = String(row.facility_id);
    const existing = activeByFacility.get(facilityKey) ?? {
      facility_id: row.facility_id,
      facility_name: row.facility_name,
      active_sessions: 0,
    };
    existing.active_sessions += count;
    activeByFacility.set(facilityKey, existing);
    activeByVehicleType.set(
      row.vehicle_type,
      (activeByVehicleType.get(row.vehicle_type) ?? 0) + count,
    );
  }

  const registeredToday = vehicleRows.reduce(
    (total, row) => total + Number(row.registration_count),
    0,
  );
  const revenue = revenueRows[0];

  return {
    as_of_utc: revenue.as_of_utc,
    parking: slotStatistics(slotRows[0]),
    sessions: {
      active_sessions: activeSessions,
      vehicles_currently_parked: activeSessions,
      by_facility: [...activeByFacility.values()],
      by_vehicle_type: [...activeByVehicleType.entries()].map(
        ([vehicleType, count]) => ({ vehicle_type: vehicleType, active_sessions: count }),
      ),
    },
    vehicles: {
      registered_today: registeredToday,
      registered_today_by_type: vehicleRows.map((row) => ({
        vehicle_type: row.vehicle_type,
        registrations: Number(row.registration_count),
      })),
    },
    revenue: {
      total_successful_revenue: revenue.total_successful_revenue,
      today_successful_revenue: revenue.today_successful_revenue,
      this_month_successful_revenue: revenue.month_successful_revenue,
      successful_payments: Number(revenue.successful_payments),
      pending_payments: Number(revenue.pending_payments),
      failed_payments: Number(revenue.failed_payments),
      by_payment_method: paymentMethodRows.map((row) => ({
        payment_method: row.payment_method,
        revenue: row.revenue,
        successful_payments: Number(row.successful_payments),
      })),
    },
    recent_activity: activityRows,
  };
}
