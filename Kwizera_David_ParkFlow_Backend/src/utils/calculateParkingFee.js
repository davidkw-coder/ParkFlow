function decimalToCents(value) {
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(String(value));
  if (!match) {
    throw new TypeError('Pricing values must be non-negative decimals with at most two fraction digits.');
  }
  return BigInt(match[1]) * 100n + BigInt((match[2] ?? '').padEnd(2, '0'));
}

export function parseMoneyToCents(value) {
  if (typeof value !== 'string' && typeof value !== 'number') {
    return null;
  }
  const match = /^(\d{1,8})(?:\.(\d{1,2}))?$/.exec(String(value));
  if (!match) {
    return null;
  }
  return BigInt(match[1]) * 100n + BigInt((match[2] ?? '').padEnd(2, '0'));
}

export function formatCents(cents) {
  const amount = BigInt(cents);
  return `${amount / 100n}.${String(amount % 100n).padStart(2, '0')}`;
}

export function calculateParkingFee({
  durationSeconds,
  hourlyRate,
  minimumCharge,
  gracePeriodMinutes,
  maximumDailyCharge,
}) {
  const seconds = BigInt(String(durationSeconds));
  const graceSeconds = BigInt(String(gracePeriodMinutes)) * 60n;
  if (seconds < 0n || graceSeconds < 0n) {
    throw new RangeError('Duration and grace period cannot be negative.');
  }

  const durationMinutes = Number((seconds + 59n) / 60n);
  const billableSeconds = seconds > graceSeconds ? seconds - graceSeconds : 0n;
  if (billableSeconds === 0n) {
    return { durationMinutes, parkingFee: '0.00' };
  }

  const hourlyCents = decimalToCents(hourlyRate);
  const minimumCents = decimalToCents(minimumCharge);
  const dailyCap = maximumDailyCharge === null
    ? null
    : decimalToCents(maximumDailyCharge);
  const billableHours = (billableSeconds + 3599n) / 3600n;
  const fullDays = billableHours / 24n;
  const remainingHours = billableHours % 24n;
  const fullDayCharge = dailyCap === null || hourlyCents * 24n < dailyCap
    ? hourlyCents * 24n
    : dailyCap;
  let totalCents = fullDays * fullDayCharge;
  let remainingCharge = remainingHours * hourlyCents;
  if (dailyCap !== null && remainingCharge > dailyCap) {
    remainingCharge = dailyCap;
  }
  totalCents += remainingCharge;
  if (totalCents < minimumCents) {
    totalCents = minimumCents;
  }

  return {
    durationMinutes,
    parkingFee: formatCents(totalCents),
  };
}
