-- ParkFlow database schema and development reference data
-- Requires MySQL 8.0.16 or later (CHECK constraints are enforced from 8.0.16).

CREATE DATABASE IF NOT EXISTS parkflow_db
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE parkflow_db;

-- Users ----------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS users (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  full_name VARCHAR(150) NOT NULL,
  email VARCHAR(254) NOT NULL,
  phone VARCHAR(32) NULL,
  password_hash VARCHAR(255) NOT NULL,
  role ENUM('OWNER', 'MANAGER', 'ATTENDANT', 'CASHIER') NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  CONSTRAINT uq_users_email UNIQUE (email),
  KEY idx_users_role_active (role, is_active)
) ENGINE=InnoDB
  DEFAULT CHARACTER SET=utf8mb4
  COLLATE=utf8mb4_unicode_ci;

-- Facilities ----------------------------------------------------------------
CREATE TABLE IF NOT EXISTS facilities (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  name VARCHAR(150) NOT NULL,
  location VARCHAR(255) NOT NULL,
  address VARCHAR(500) NULL,
  description TEXT NULL,
  total_capacity INT UNSIGNED NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_facilities_active_name (is_active, name),
  CONSTRAINT chk_facilities_capacity CHECK (total_capacity >= 0)
) ENGINE=InnoDB
  DEFAULT CHARACTER SET=utf8mb4
  COLLATE=utf8mb4_unicode_ci;

-- Facility access assignments ----------------------------------------------
CREATE TABLE IF NOT EXISTS facility_users (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  facility_id BIGINT UNSIGNED NOT NULL,
  user_id BIGINT UNSIGNED NOT NULL,
  assigned_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  CONSTRAINT uq_facility_users_assignment UNIQUE (facility_id, user_id),
  KEY idx_facility_users_user (user_id),
  CONSTRAINT fk_facility_users_facility
    FOREIGN KEY (facility_id) REFERENCES facilities (id)
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT fk_facility_users_user
    FOREIGN KEY (user_id) REFERENCES users (id)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB
  DEFAULT CHARACTER SET=utf8mb4
  COLLATE=utf8mb4_unicode_ci;

-- Registered vehicles -------------------------------------------------------
-- Store registration_number uppercase with spaces and separators removed.
CREATE TABLE IF NOT EXISTS vehicles (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  registration_number VARCHAR(20) CHARACTER SET ascii COLLATE ascii_general_ci NOT NULL,
  vehicle_type ENUM('CAR', 'MOTORCYCLE', 'VAN', 'TRUCK', 'BUS', 'OTHER') NOT NULL,
  phone_number VARCHAR(32) NULL,
  photo_reference VARCHAR(2048) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  CONSTRAINT uq_vehicles_registration_number UNIQUE (registration_number),
  KEY idx_vehicles_created_at (created_at),
  KEY idx_vehicles_type (vehicle_type)
) ENGINE=InnoDB
  DEFAULT CHARACTER SET=utf8mb4
  COLLATE=utf8mb4_unicode_ci;

-- Parking slots -------------------------------------------------------------
CREATE TABLE IF NOT EXISTS parking_slots (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  facility_id BIGINT UNSIGNED NOT NULL,
  slot_number VARCHAR(30) NOT NULL,
  slot_type ENUM('STANDARD', 'ACCESSIBLE', 'EV', 'MOTORCYCLE') NOT NULL DEFAULT 'STANDARD',
  status ENUM('AVAILABLE', 'OCCUPIED', 'MAINTENANCE') NOT NULL DEFAULT 'AVAILABLE',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  CONSTRAINT uq_parking_slots_facility_number UNIQUE (facility_id, slot_number),
  CONSTRAINT uq_parking_slots_id_facility UNIQUE (id, facility_id),
  KEY idx_parking_slots_facility_status (facility_id, status),
  CONSTRAINT fk_parking_slots_facility
    FOREIGN KEY (facility_id) REFERENCES facilities (id)
    ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB
  DEFAULT CHARACTER SET=utf8mb4
  COLLATE=utf8mb4_unicode_ci;

-- Facility pricing ----------------------------------------------------------
CREATE TABLE IF NOT EXISTS pricing_rules (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  facility_id BIGINT UNSIGNED NOT NULL,
  vehicle_type ENUM('CAR', 'MOTORCYCLE', 'VAN', 'TRUCK', 'BUS', 'OTHER') NOT NULL,
  hourly_rate DECIMAL(10, 2) NOT NULL,
  minimum_charge DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
  maximum_daily_charge DECIMAL(10, 2) NULL,
  grace_period_minutes SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  effective_from DATETIME NOT NULL,
  effective_until DATETIME NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_pricing_rules_lookup (facility_id, vehicle_type, is_active, effective_from),
  CONSTRAINT chk_pricing_hourly_rate CHECK (hourly_rate >= 0),
  CONSTRAINT chk_pricing_minimum_charge CHECK (minimum_charge >= 0),
  CONSTRAINT chk_pricing_maximum_daily CHECK (
    maximum_daily_charge IS NULL OR maximum_daily_charge >= minimum_charge
  ),
  CONSTRAINT chk_pricing_effective_period CHECK (
    effective_until IS NULL OR effective_until > effective_from
  ),
  CONSTRAINT fk_pricing_rules_facility
    FOREIGN KEY (facility_id) REFERENCES facilities (id)
    ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB
  DEFAULT CHARACTER SET=utf8mb4
  COLLATE=utf8mb4_unicode_ci;

-- Parking sessions ----------------------------------------------------------
-- Generated nullable columns and unique indexes allow only one ACTIVE session
-- per vehicle and per slot, while allowing any number of historical sessions.
CREATE TABLE IF NOT EXISTS parking_sessions (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  ticket_number VARCHAR(40) NOT NULL,
  vehicle_id BIGINT UNSIGNED NOT NULL,
  facility_id BIGINT UNSIGNED NOT NULL,
  slot_id BIGINT UNSIGNED NOT NULL,
  entry_time DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  exit_time DATETIME NULL,
  duration_minutes INT UNSIGNED NULL,
  parking_fee DECIMAL(10, 2) NULL,
  status ENUM('ACTIVE', 'COMPLETED', 'CANCELLED') NOT NULL DEFAULT 'ACTIVE',
  registered_by BIGINT UNSIGNED NOT NULL,
  checked_out_by BIGINT UNSIGNED NULL,
  active_vehicle_id BIGINT UNSIGNED
    GENERATED ALWAYS AS (CASE WHEN status = 'ACTIVE' THEN vehicle_id ELSE NULL END) STORED,
  active_slot_id BIGINT UNSIGNED
    GENERATED ALWAYS AS (CASE WHEN status = 'ACTIVE' THEN slot_id ELSE NULL END) STORED,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  CONSTRAINT uq_parking_sessions_ticket UNIQUE (ticket_number),
  CONSTRAINT uq_parking_sessions_active_vehicle UNIQUE (active_vehicle_id),
  CONSTRAINT uq_parking_sessions_active_slot UNIQUE (active_slot_id),
  KEY idx_parking_sessions_active_facility (status, facility_id, entry_time),
  KEY idx_parking_sessions_vehicle_history (vehicle_id, entry_time),
  KEY idx_parking_sessions_facility_dates (facility_id, entry_time, exit_time),
  KEY idx_parking_sessions_registered_by (registered_by),
  KEY idx_parking_sessions_checked_out_by (checked_out_by),
  CONSTRAINT chk_parking_sessions_fee CHECK (parking_fee IS NULL OR parking_fee >= 0),
  CONSTRAINT chk_parking_sessions_exit CHECK (
    exit_time IS NULL OR exit_time >= entry_time
  ),
  CONSTRAINT fk_parking_sessions_vehicle
    FOREIGN KEY (vehicle_id) REFERENCES vehicles (id)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_parking_sessions_facility
    FOREIGN KEY (facility_id) REFERENCES facilities (id)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_parking_sessions_slot_facility
    FOREIGN KEY (slot_id, facility_id) REFERENCES parking_slots (id, facility_id)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_parking_sessions_registered_by
    FOREIGN KEY (registered_by) REFERENCES users (id)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_parking_sessions_checked_out_by
    FOREIGN KEY (checked_out_by) REFERENCES users (id)
    ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB
  DEFAULT CHARACTER SET=utf8mb4
  COLLATE=utf8mb4_unicode_ci;

-- Payment attempts ----------------------------------------------------------
-- A session can have multiple failed/pending attempts but at most one SUCCESS.
CREATE TABLE IF NOT EXISTS payments (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  parking_session_id BIGINT UNSIGNED NOT NULL,
  amount DECIMAL(10, 2) NOT NULL,
  payment_method ENUM('CASH', 'MOBILE_MONEY') NOT NULL,
  payment_reference VARCHAR(120) NULL,
  status ENUM('PENDING', 'SUCCESS', 'FAILED', 'VOIDED') NOT NULL DEFAULT 'PENDING',
  received_by BIGINT UNSIGNED NULL,
  paid_at DATETIME NULL,
  successful_session_id BIGINT UNSIGNED
    GENERATED ALWAYS AS (
      CASE WHEN status = 'SUCCESS' THEN parking_session_id ELSE NULL END
    ) STORED,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  CONSTRAINT uq_payments_successful_session UNIQUE (successful_session_id),
  KEY idx_payments_session_status (parking_session_id, status),
  CONSTRAINT uq_payments_reference UNIQUE (payment_reference),
  KEY idx_payments_received_by (received_by),
  KEY idx_payments_paid_at (paid_at),
  CONSTRAINT chk_payments_amount CHECK (amount >= 0),
  CONSTRAINT fk_payments_session
    FOREIGN KEY (parking_session_id) REFERENCES parking_sessions (id)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_payments_received_by
    FOREIGN KEY (received_by) REFERENCES users (id)
    ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB
  DEFAULT CHARACTER SET=utf8mb4
  COLLATE=utf8mb4_unicode_ci;

-- Audit trail ---------------------------------------------------------------
-- User/facility references are nulled on deletion so audit rows are retained.
CREATE TABLE IF NOT EXISTS audit_logs (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id BIGINT UNSIGNED NULL,
  facility_id BIGINT UNSIGNED NULL,
  action VARCHAR(80) NOT NULL,
  description TEXT NULL,
  entity_type VARCHAR(80) NULL,
  entity_id BIGINT UNSIGNED NULL,
  ip_address VARCHAR(45) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_audit_logs_user_created (user_id, created_at),
  KEY idx_audit_logs_facility_created (facility_id, created_at),
  KEY idx_audit_logs_entity (entity_type, entity_id, created_at),
  KEY idx_audit_logs_created_at (created_at),
  CONSTRAINT fk_audit_logs_user
    FOREIGN KEY (user_id) REFERENCES users (id)
    ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT fk_audit_logs_facility
    FOREIGN KEY (facility_id) REFERENCES facilities (id)
    ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB
  DEFAULT CHARACTER SET=utf8mb4
  COLLATE=utf8mb4_unicode_ci;

-- Reference data ------------------------------------------------------------
-- No demo users are created: user accounts must be seeded separately with
-- password hashes generated by the backend's password-hashing library.
INSERT INTO facilities
  (id, name, location, address, description, total_capacity, is_active)
VALUES
  (1, 'Harbor Center', 'Central District', '1 Harbor Avenue', 'Multi-level public parking facility.', 7, TRUE),
  (2, 'Juniper Hotel', 'Juniper Quarter', '24 Juniper Road', 'Guest and visitor parking facility.', 7, TRUE)
ON DUPLICATE KEY UPDATE id = id;

INSERT INTO parking_slots (id, facility_id, slot_number, slot_type, status)
VALUES
  (1, 1, 'A-01', 'STANDARD', 'AVAILABLE'),
  (2, 1, 'A-02', 'STANDARD', 'AVAILABLE'),
  (3, 1, 'A-03', 'ACCESSIBLE', 'AVAILABLE'),
  (4, 1, 'A-04', 'EV', 'MAINTENANCE'),
  (5, 1, 'A-05', 'STANDARD', 'AVAILABLE'),
  (6, 1, 'A-06', 'MOTORCYCLE', 'AVAILABLE'),
  (7, 1, 'A-07', 'STANDARD', 'AVAILABLE'),
  (8, 2, 'B-01', 'STANDARD', 'AVAILABLE'),
  (9, 2, 'B-02', 'STANDARD', 'AVAILABLE'),
  (10, 2, 'B-03', 'ACCESSIBLE', 'AVAILABLE'),
  (11, 2, 'B-04', 'EV', 'AVAILABLE'),
  (12, 2, 'B-05', 'STANDARD', 'MAINTENANCE'),
  (13, 2, 'B-06', 'MOTORCYCLE', 'AVAILABLE'),
  (14, 2, 'B-07', 'STANDARD', 'AVAILABLE')
ON DUPLICATE KEY UPDATE id = id;

INSERT INTO vehicles (id, registration_number, vehicle_type, phone_number, photo_reference)
VALUES
  (1, 'KDA123A', 'CAR', '+254700000101', NULL),
  (2, 'KDB456B', 'MOTORCYCLE', '+254700000102', NULL),
  (3, 'KDC789C', 'VAN', '+254700000103', NULL),
  (4, 'KDD234D', 'BUS', '+254700000104', NULL)
ON DUPLICATE KEY UPDATE id = id;

INSERT INTO pricing_rules
  (id, facility_id, vehicle_type, hourly_rate, minimum_charge, maximum_daily_charge,
   grace_period_minutes, is_active, effective_from, effective_until)
VALUES
  (1, 1, 'CAR', 2.50, 2.50, 20.00, 10, TRUE, '2026-01-01 00:00:00', NULL),
  (2, 1, 'MOTORCYCLE', 1.25, 1.25, 10.00, 10, TRUE, '2026-01-01 00:00:00', NULL),
  (3, 1, 'VAN', 3.50, 3.50, 28.00, 10, TRUE, '2026-01-01 00:00:00', NULL),
  (4, 2, 'CAR', 3.00, 3.00, 24.00, 10, TRUE, '2026-01-01 00:00:00', NULL),
  (5, 2, 'MOTORCYCLE', 1.50, 1.50, 12.00, 10, TRUE, '2026-01-01 00:00:00', NULL),
  (6, 2, 'BUS', 5.00, 5.00, 40.00, 15, TRUE, '2026-01-01 00:00:00', NULL)
ON DUPLICATE KEY UPDATE id = id;
