-- Apply once to an existing ParkFlow database to index date-based vehicle reports.
USE parkflow_db;

ALTER TABLE vehicles
  ADD KEY idx_vehicles_created_at (created_at);
