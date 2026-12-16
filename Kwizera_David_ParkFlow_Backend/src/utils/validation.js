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

export function isSafePhotoReference(value) {
  if (
    typeof value !== 'string'
    || value.length > 2048
    || /[\u0000-\u001f\u007f\\]/.test(value)
  ) {
    return false;
  }

  if (/^https:\/\//i.test(value)) {
    try {
      const url = new URL(value);
      return url.protocol === 'https:' && url.hostname.length > 0
        && url.username.length === 0 && url.password.length === 0;
    } catch {
      return false;
    }
  }

  return /^\/?uploads\/vehicles\/[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/i.test(value)
    && !/(^|\/)\.\.?($|\/)/.test(value);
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
