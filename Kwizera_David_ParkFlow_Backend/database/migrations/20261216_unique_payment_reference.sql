-- Apply once to an existing ParkFlow database before starting the payment API.
-- The ALTER fails without changing existing rows if duplicate non-null references exist.
USE parkflow_db;

SELECT payment_reference, COUNT(*) AS duplicate_count
  FROM payments
 WHERE payment_reference IS NOT NULL
 GROUP BY payment_reference
HAVING COUNT(*) > 1;

-- Proceed only if the preflight query above returns no rows.
ALTER TABLE payments
  DROP INDEX idx_payments_reference,
  ADD CONSTRAINT uq_payments_reference UNIQUE (payment_reference);
