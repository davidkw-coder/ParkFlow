import { query } from 'express-validator';
import { isPositiveDatabaseId } from './validation.js';

export function facilityIdValidator() {
  return query('facility_id')
    .optional()
    .custom(isPositiveDatabaseId)
    .withMessage('facility_id must be a positive database ID.');
}

export function dateValidator(field) {
  return query(field)
    .optional()
    .matches(/^\d{4}-\d{2}-\d{2}$/)
    .withMessage(`${field} must use YYYY-MM-DD format.`)
    .bail()
    .isISO8601({ strict: true, strictSeparator: true })
    .withMessage(`${field} must be a valid calendar date.`);
}

export const dateRangeValidator = query('start_date')
  .custom((startDate, { req }) => (
    !startDate || !req.query.end_date || startDate <= req.query.end_date
  ))
  .withMessage('start_date must be on or before end_date.');

export const paginationValidators = [
  query('page')
    .optional()
    .isInt({ min: 1, max: 1000000 })
    .withMessage('page must be a positive integer.')
    .bail()
    .toInt(),
  query('limit')
    .optional()
    .isInt({ min: 1, max: 100 })
    .withMessage('limit must be an integer from 1 to 100.')
    .bail()
    .toInt(),
];
