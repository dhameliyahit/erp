import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import mysql from 'mysql2/promise';
import bcrypt from 'bcryptjs';
import { env } from '../config/env.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function init_db() {
  const connection = await mysql.createConnection({
    host: env.db.host,
    port: env.db.port,
    user: env.db.user,
    password: env.db.password,
    multipleStatements: true,
    charset: 'utf8mb4',
  });

  try {
    await connection.query(
      `CREATE DATABASE IF NOT EXISTS \`${env.db.database}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;`
    );
    await connection.query(`USE \`${env.db.database}\`;`);

    const schema_sql = await fs.readFile(path.join(__dirname, 'schema.sql'), 'utf8');
    await connection.query(schema_sql);

    // Ensure box_date column exists if t_inward_boxes was created earlier
    const [box_date_cols] = await connection.execute(
      `SHOW COLUMNS FROM t_inward_boxes LIKE 'box_date'`
    );
    if (box_date_cols.length === 0) {
      await connection.query(
        `ALTER TABLE t_inward_boxes ADD COLUMN box_date DATE NOT NULL DEFAULT (CURRENT_DATE) AFTER box_code`
      );
      await connection.query(
        `ALTER TABLE t_inward_boxes ADD KEY idx_t_inward_boxes_org_date (organization_id, box_date)`
      );
    }

    // Ensure storage_type enum includes m2_sata and sata_ssd
    const [storage_cols] = await connection.execute(
      `SHOW COLUMNS FROM t_laptop_units LIKE 'storage_type'`
    );
    if (storage_cols.length > 0 && !String(storage_cols[0].Type || '').includes('m2_sata')) {
      await connection.query(
        `ALTER TABLE t_laptop_units MODIFY COLUMN storage_type ENUM('nvme', 'ssd', 'm2_sata', 'sata_ssd', 'hdd', 'other') NOT NULL DEFAULT 'nvme'`
      );
      await connection.query(
        `UPDATE t_laptop_units SET storage_type = 'sata_ssd' WHERE storage_type = 'ssd'`
      );
      await connection.query(
        `ALTER TABLE t_laptop_units MODIFY COLUMN storage_type ENUM('nvme', 'm2_sata', 'sata_ssd', 'hdd', 'other') NOT NULL DEFAULT 'nvme'`
      );
    }

    // Ensure soft-delete columns exist on inventory tables
    for (const tbl of ['t_suppliers', 't_inward_boxes', 't_laptop_units']) {
      const [del_cols] = await connection.execute(`SHOW COLUMNS FROM ${tbl} LIKE 'is_deleted'`);
      if (del_cols.length === 0) {
        await connection.query(
          `ALTER TABLE ${tbl}
             ADD COLUMN is_deleted TINYINT(1) NOT NULL DEFAULT 0,
             ADD COLUMN deleted_at TIMESTAMP NULL,
             ADD COLUMN deleted_by_user_id BIGINT UNSIGNED NULL,
             ADD KEY idx_${tbl}_org_deleted (organization_id, is_deleted)`
        );
      }
    }

    const [existing_admins] = await connection.execute(
      `SELECT id FROM t_users WHERE role = 'super_admin' LIMIT 1`
    );

    if (existing_admins.length === 0) {
      const password_hash = await bcrypt.hash('123456', 10);
      await connection.execute(
        `INSERT INTO t_users (organization_id, full_name, email, phone, password_hash, role, is_active)
         VALUES (NULL, ?, ?, ?, ?, 'super_admin', 1)`,
        ['super admin', 'admin@gmail.com', null, password_hash]
      );
      console.log('Seeded super_admin: admin@gmail.com / 123456');
    }

    console.log(`Database '${env.db.database}' initialized successfully.`);
  } finally {
    await connection.end();
  }
}

init_db().catch((err) => {
  console.error('Database initialization failed:', err.message);
  process.exit(1);
});
