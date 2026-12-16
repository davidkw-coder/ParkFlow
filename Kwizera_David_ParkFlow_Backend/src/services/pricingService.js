import { ApiError } from '../utils/apiError.js';
import { calculateParkingFee } from '../utils/calculateParkingFee.js';

export async function getPricingRule(executor, facilityId, vehicleType, pricingTime) {
  const [rows] = await executor.execute(
    `SELECT id, hourly_rate, minimum_charge, maximum_daily_charge,
            grace_period_minutes, effective_from, effective_until
       FROM pricing_rules
      WHERE facility_id = ?
        AND vehicle_type = ?
        AND is_active = TRUE
        AND effective_from <= ?
        AND (effective_until IS NULL OR effective_until > ?)
      ORDER BY effective_from DESC, id DESC
      LIMIT 1`,
    [facilityId, vehicleType, pricingTime, pricingTime],
  );
  if (rows.length === 0) {
    throw new ApiError(409, 'No active pricing rule applies to this vehicle and facility.');
  }
  return rows[0];
}

export async function priceCheckout(executor, session) {
  const pricingRule = await getPricingRule(
    executor,
    session.facility_id,
    session.vehicle_type,
    session.pricing_time,
  );
  const calculated = calculateParkingFee({
    durationSeconds: session.duration_seconds,
    hourlyRate: pricingRule.hourly_rate,
    minimumCharge: pricingRule.minimum_charge,
    gracePeriodMinutes: pricingRule.grace_period_minutes,
    maximumDailyCharge: pricingRule.maximum_daily_charge,
  });

  return {
    ...calculated,
    currency: session.currency,
    pricingRule,
  };
}
