CREATE TABLE IF NOT EXISTS t_organizations (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  name VARCHAR(150) NOT NULL,
  slug VARCHAR(150) NOT NULL,
  phone VARCHAR(30) NULL,
  email VARCHAR(150) NULL,
  address TEXT NULL,
  currency_code VARCHAR(10) NOT NULL DEFAULT 'inr',
  currency_symbol VARCHAR(8) NOT NULL DEFAULT '₹',
  max_employees INT UNSIGNED NOT NULL DEFAULT 10,
  status ENUM('active', 'suspended') NOT NULL DEFAULT 'active',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_t_organizations_slug (slug),
  KEY idx_t_organizations_status (status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS t_users (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  organization_id BIGINT UNSIGNED NULL,
  full_name VARCHAR(150) NOT NULL,
  email VARCHAR(150) NOT NULL,
  phone VARCHAR(30) NULL,
  password_hash VARCHAR(255) NOT NULL,
  role ENUM('super_admin', 'owner', 'employee') NOT NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_t_users_email (email),
  KEY idx_t_users_org_role (organization_id, role),
  CONSTRAINT fk_t_users_organization
    FOREIGN KEY (organization_id) REFERENCES t_organizations (id)
    ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS t_suppliers (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  organization_id BIGINT UNSIGNED NOT NULL,
  name VARCHAR(150) NOT NULL,
  phone VARCHAR(30) NULL,
  city VARCHAR(100) NULL,
  notes TEXT NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  is_deleted TINYINT(1) NOT NULL DEFAULT 0,
  deleted_at TIMESTAMP NULL,
  deleted_by_user_id BIGINT UNSIGNED NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_t_suppliers_org_name (organization_id, name),
  KEY idx_t_suppliers_org_deleted (organization_id, is_deleted),
  CONSTRAINT fk_t_suppliers_organization
    FOREIGN KEY (organization_id) REFERENCES t_organizations (id)
    ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS t_inward_boxes (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  organization_id BIGINT UNSIGNED NOT NULL,
  supplier_id BIGINT UNSIGNED NULL,
  box_code VARCHAR(80) NOT NULL,
  box_date DATE NOT NULL,
  expected_total_qty INT UNSIGNED NOT NULL DEFAULT 0,
  received_total_qty INT UNSIGNED NOT NULL DEFAULT 0,
  status ENUM('expected', 'checking', 'completed', 'discrepancy') NOT NULL DEFAULT 'expected',
  received_at TIMESTAMP NULL,
  checked_by_user_id BIGINT UNSIGNED NULL,
  created_by_user_id BIGINT UNSIGNED NULL,
  notes TEXT NULL,
  is_deleted TINYINT(1) NOT NULL DEFAULT 0,
  deleted_at TIMESTAMP NULL,
  deleted_by_user_id BIGINT UNSIGNED NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_t_inward_boxes_org_code (organization_id, box_code),
  KEY idx_t_inward_boxes_org_status (organization_id, status),
  KEY idx_t_inward_boxes_org_date (organization_id, box_date),
  KEY idx_t_inward_boxes_org_deleted (organization_id, is_deleted),
  CONSTRAINT fk_t_inward_boxes_organization
    FOREIGN KEY (organization_id) REFERENCES t_organizations (id)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_t_inward_boxes_supplier
    FOREIGN KEY (supplier_id) REFERENCES t_suppliers (id)
    ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT fk_t_inward_boxes_checked_by
    FOREIGN KEY (checked_by_user_id) REFERENCES t_users (id)
    ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT fk_t_inward_boxes_created_by
    FOREIGN KEY (created_by_user_id) REFERENCES t_users (id)
    ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS t_inward_box_expected_items (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  organization_id BIGINT UNSIGNED NOT NULL,
  box_id BIGINT UNSIGNED NOT NULL,
  brand VARCHAR(80) NOT NULL,
  model VARCHAR(120) NOT NULL,
  specs_summary VARCHAR(255) NULL,
  expected_qty INT UNSIGNED NOT NULL DEFAULT 1,
  received_qty INT UNSIGNED NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_t_box_expected_org_box (organization_id, box_id),
  CONSTRAINT fk_t_box_expected_organization
    FOREIGN KEY (organization_id) REFERENCES t_organizations (id)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_t_box_expected_box
    FOREIGN KEY (box_id) REFERENCES t_inward_boxes (id)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS t_laptop_units (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  organization_id BIGINT UNSIGNED NOT NULL,
  box_id BIGINT UNSIGNED NULL,
  supplier_id BIGINT UNSIGNED NULL,
  serial_number VARCHAR(120) NOT NULL,
  brand VARCHAR(80) NOT NULL,
  model VARCHAR(120) NOT NULL,
  processor VARCHAR(120) NULL,
  ram_gb VARCHAR(40) NULL,
  storage_type ENUM('nvme', 'm2_sata', 'sata_ssd', 'hdd', 'other') NOT NULL DEFAULT 'nvme',
  storage_gb VARCHAR(40) NULL,
  screen_size VARCHAR(40) NULL,
  condition_grade ENUM('a', 'b', 'c') NOT NULL DEFAULT 'a',
  status ENUM(
    'received',
    'testing',
    'in_repair',
    'return_pending',
    'returned',
    'ready',
    'reserved',
    'packed',
    'dispatched',
    'sold'
  ) NOT NULL DEFAULT 'received',
  issue_notes TEXT NULL,
  repair_notes TEXT NULL,
  purchase_cost DECIMAL(12, 2) NULL,
  tested_by_user_id BIGINT UNSIGNED NULL,
  created_by_user_id BIGINT UNSIGNED NULL,
  is_deleted TINYINT(1) NOT NULL DEFAULT 0,
  deleted_at TIMESTAMP NULL,
  deleted_by_user_id BIGINT UNSIGNED NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_t_laptop_units_org_serial (organization_id, serial_number),
  KEY idx_t_laptop_units_org_model (organization_id, brand, model),
  KEY idx_t_laptop_units_org_status (organization_id, status),
  KEY idx_t_laptop_units_org_box (organization_id, box_id),
  KEY idx_t_laptop_units_org_deleted (organization_id, is_deleted),
  CONSTRAINT fk_t_laptop_units_organization
    FOREIGN KEY (organization_id) REFERENCES t_organizations (id)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_t_laptop_units_box
    FOREIGN KEY (box_id) REFERENCES t_inward_boxes (id)
    ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT fk_t_laptop_units_supplier
    FOREIGN KEY (supplier_id) REFERENCES t_suppliers (id)
    ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT fk_t_laptop_units_tested_by
    FOREIGN KEY (tested_by_user_id) REFERENCES t_users (id)
    ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT fk_t_laptop_units_created_by
    FOREIGN KEY (created_by_user_id) REFERENCES t_users (id)
    ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS t_laptop_status_logs (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  organization_id BIGINT UNSIGNED NOT NULL,
  laptop_unit_id BIGINT UNSIGNED NOT NULL,
  from_status VARCHAR(40) NULL,
  to_status VARCHAR(40) NOT NULL,
  note TEXT NULL,
  changed_by_user_id BIGINT UNSIGNED NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_t_laptop_logs_org_unit (organization_id, laptop_unit_id),
  CONSTRAINT fk_t_laptop_logs_organization
    FOREIGN KEY (organization_id) REFERENCES t_organizations (id)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_t_laptop_logs_unit
    FOREIGN KEY (laptop_unit_id) REFERENCES t_laptop_units (id)
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT fk_t_laptop_logs_user
    FOREIGN KEY (changed_by_user_id) REFERENCES t_users (id)
    ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS t_activity_logs (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  organization_id BIGINT UNSIGNED NULL,
  entity_type VARCHAR(50) NOT NULL,
  entity_id BIGINT UNSIGNED NOT NULL,
  entity_label VARCHAR(150) NULL,
  action VARCHAR(50) NOT NULL,
  changes_json JSON NULL,
  note TEXT NULL,
  performed_by_user_id BIGINT UNSIGNED NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_t_activity_org_entity (organization_id, entity_type, entity_id),
  KEY idx_t_activity_org_created (organization_id, created_at),
  CONSTRAINT fk_t_activity_organization
    FOREIGN KEY (organization_id) REFERENCES t_organizations (id)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_t_activity_user
    FOREIGN KEY (performed_by_user_id) REFERENCES t_users (id)
    ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
