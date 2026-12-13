import { Router } from 'express';
import { pool, query } from '../../config/db.js';
import { authenticate } from '../../middleware/auth.js';
import { require_roles } from '../../middleware/role_guard.js';
import { require_tenant } from '../../middleware/tenant_guard.js';
import { diff_changes, log_activity } from '../../utils/audit_log.js';
import { normalize_phone, normalize_text } from '../../utils/sanitize.js';

const router = Router();

router.use(authenticate, require_tenant);

router.get('/', require_roles('owner', 'employee'), async (req, res, next) => {
  try {
    const org_id = req.user.organization_id;
    const search = normalize_text(req.query.search);
    const active_only = req.query.active_only === 'true';
    const deleted_only = req.query.deleted_only === 'true';

    const conditions = ['s.organization_id = ?'];
    const params = [org_id];

    conditions.push(deleted_only ? 's.is_deleted = 1' : 's.is_deleted = 0');

    if (active_only) {
      conditions.push('s.is_active = 1');
    }

    if (search) {
      conditions.push('(s.name LIKE ? OR s.city LIKE ? OR s.phone LIKE ?)');
      const like_val = `%${search}%`;
      params.push(like_val, like_val, like_val);
    }

    const suppliers = await query(
      `SELECT
         s.*,
         COUNT(DISTINCT CASE WHEN b.is_deleted = 0 THEN b.id END) AS total_boxes,
         COUNT(DISTINCT CASE WHEN u.is_deleted = 0 THEN u.id END) AS total_laptops
       FROM t_suppliers s
       LEFT JOIN t_inward_boxes b ON b.supplier_id = s.id AND b.organization_id = s.organization_id
       LEFT JOIN t_laptop_units u ON u.supplier_id = s.id AND u.organization_id = s.organization_id
       WHERE ${conditions.join(' AND ')}
       GROUP BY s.id
       ORDER BY s.is_active DESC, s.name ASC`,
      params
    );

    res.json({ suppliers });
  } catch (err) {
    next(err);
  }
});

router.post('/', require_roles('owner'), async (req, res, next) => {
  const connection = await pool.getConnection();
  try {
    const org_id = req.user.organization_id;
    const name = normalize_text(req.body?.name);
    const phone = normalize_phone(req.body?.phone);
    const city = normalize_text(req.body?.city);
    const notes = normalize_text(req.body?.notes);

    if (!name) {
      return res.status(400).json({ message: 'supplier name is required' });
    }

    await connection.beginTransaction();

    const [result] = await connection.execute(
      `INSERT INTO t_suppliers (organization_id, name, phone, city, notes, is_active, is_deleted)
       VALUES (?, ?, ?, ?, ?, 1, 0)`,
      [org_id, name, phone, city, notes]
    );

    await log_activity(connection, {
      organization_id: org_id,
      entity_type: 'supplier',
      entity_id: result.insertId,
      entity_label: name,
      action: 'create',
      changes: { name: { old: null, new: name }, city: { old: null, new: city } },
      performed_by_user_id: req.user.id,
    });

    await connection.commit();

    const rows = await query(`SELECT * FROM t_suppliers WHERE id = ? LIMIT 1`, [result.insertId]);
    res.status(201).json({ supplier: rows[0] });
  } catch (err) {
    await connection.rollback();
    next(err);
  } finally {
    connection.release();
  }
});

router.patch('/:id', require_roles('owner'), async (req, res, next) => {
  const connection = await pool.getConnection();
  try {
    const org_id = req.user.organization_id;
    const supplier_id = Number(req.params.id);

    const [rows] = await connection.execute(
      `SELECT * FROM t_suppliers WHERE id = ? AND organization_id = ? AND is_deleted = 0 LIMIT 1`,
      [supplier_id, org_id]
    );
    if (rows.length === 0) {
      return res.status(404).json({ message: 'supplier not found' });
    }

    const current = rows[0];
    const name = req.body?.name !== undefined ? normalize_text(req.body.name) : current.name;
    const phone = req.body?.phone !== undefined ? normalize_phone(req.body.phone) : current.phone;
    const city = req.body?.city !== undefined ? normalize_text(req.body.city) : current.city;
    const notes = req.body?.notes !== undefined ? normalize_text(req.body.notes) : current.notes;
    const is_active =
      req.body?.is_active !== undefined ? (req.body.is_active ? 1 : 0) : current.is_active;

    if (!name) {
      return res.status(400).json({ message: 'supplier name cannot be empty' });
    }

    const changes = diff_changes(
      current,
      { name, phone, city, notes, is_active },
      ['name', 'phone', 'city', 'notes', 'is_active']
    );

    await connection.beginTransaction();

    await connection.execute(
      `UPDATE t_suppliers
       SET name = ?, phone = ?, city = ?, notes = ?, is_active = ?
       WHERE id = ? AND organization_id = ?`,
      [name, phone, city, notes, is_active, supplier_id, org_id]
    );

    if (changes) {
      await log_activity(connection, {
        organization_id: org_id,
        entity_type: 'supplier',
        entity_id: supplier_id,
        entity_label: name,
        action: 'update',
        changes,
        performed_by_user_id: req.user.id,
      });
    }

    await connection.commit();

    const updated = await query(`SELECT * FROM t_suppliers WHERE id = ? LIMIT 1`, [supplier_id]);
    res.json({ supplier: updated[0] });
  } catch (err) {
    await connection.rollback();
    next(err);
  } finally {
    connection.release();
  }
});

router.delete('/:id', require_roles('owner'), async (req, res, next) => {
  const connection = await pool.getConnection();
  try {
    const org_id = req.user.organization_id;
    const supplier_id = Number(req.params.id);

    const [rows] = await connection.execute(
      `SELECT * FROM t_suppliers WHERE id = ? AND organization_id = ? AND is_deleted = 0 LIMIT 1`,
      [supplier_id, org_id]
    );
    if (rows.length === 0) {
      return res.status(404).json({ message: 'supplier not found' });
    }

    const current = rows[0];
    await connection.beginTransaction();

    await connection.execute(
      `UPDATE t_suppliers
       SET is_deleted = 1, deleted_at = CURRENT_TIMESTAMP, deleted_by_user_id = ?
       WHERE id = ? AND organization_id = ?`,
      [req.user.id, supplier_id, org_id]
    );

    await log_activity(connection, {
      organization_id: org_id,
      entity_type: 'supplier',
      entity_id: supplier_id,
      entity_label: current.name,
      action: 'soft_delete',
      note: normalize_text(req.body?.note),
      performed_by_user_id: req.user.id,
    });

    await connection.commit();
    res.json({ deleted: true, id: supplier_id });
  } catch (err) {
    await connection.rollback();
    next(err);
  } finally {
    connection.release();
  }
});

router.post('/:id/restore', require_roles('owner'), async (req, res, next) => {
  const connection = await pool.getConnection();
  try {
    const org_id = req.user.organization_id;
    const supplier_id = Number(req.params.id);

    const [rows] = await connection.execute(
      `SELECT * FROM t_suppliers WHERE id = ? AND organization_id = ? AND is_deleted = 1 LIMIT 1`,
      [supplier_id, org_id]
    );
    if (rows.length === 0) {
      return res.status(404).json({ message: 'deleted supplier not found' });
    }

    const current = rows[0];
    await connection.beginTransaction();

    await connection.execute(
      `UPDATE t_suppliers
       SET is_deleted = 0, deleted_at = NULL, deleted_by_user_id = NULL
       WHERE id = ? AND organization_id = ?`,
      [supplier_id, org_id]
    );

    await log_activity(connection, {
      organization_id: org_id,
      entity_type: 'supplier',
      entity_id: supplier_id,
      entity_label: current.name,
      action: 'restore',
      performed_by_user_id: req.user.id,
    });

    await connection.commit();
    const restored = await query(`SELECT * FROM t_suppliers WHERE id = ? LIMIT 1`, [supplier_id]);
    res.json({ supplier: restored[0] });
  } catch (err) {
    await connection.rollback();
    next(err);
  } finally {
    connection.release();
  }
});

export default router;
