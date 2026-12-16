export function normalizeRegistration(registrationNumber) {
  if (typeof registrationNumber !== 'string') {
    return registrationNumber;
  }
  return registrationNumber.trim().replace(/[\s-]+/g, '').toUpperCase();
}
