import { body } from 'express-validator';

const maximumDatabaseId = 18446744073709551615n;

export function isPositiveDatabaseId(value) {
  const text = String(value ?? '');
  if (text.length > 20 || !/^\d+$/.test(text)) {
    return false;
  }
  const id = BigInt(text);
  return id > 0n && id <= maximumDatabaseId;
}

export function objectBodyValidator(allowedFields) {
  return body().custom((value) => (
    value !== null
    && typeof value === 'object'
    && !Array.isArray(value)
    && Object.keys(value).length > 0
    && Object.keys(value).every((field) => allowedFields.includes(field))
  )).withMessage(`Request body must be an object containing only: ${allowedFields.join(', ')}.`);
}
