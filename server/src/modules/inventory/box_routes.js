import { Router } from 'express';
import { pool, query } from '../../config/db.js';
import { authenticate } from '../../middleware/auth.js';
import { require_roles } from '../../middleware/role_guard.js';
import { require_tenant } from '../../middleware/tenant_guard.js';
import { diff_changes, log_activity, sanitize_activity_row } from '../../utils/audit_log.js';
import { normalize_code, normalize_text } from '../../utils/sanitize.js';
import {
  BOX_STATUSES,
  CONDITION_GRADES,
  LAPTOP_STATUSES,
  STORAGE_TYPES,
  sanitize_laptop_for_role,
} from './inventory_helpers.js';

const router = Router();

router.use(authenticate, require_tenant, require_roles('owner', 'employee'));

function resolve_box_date(input) {
  if (input instanceof Date) {
    return input.toISOString().slice(0, 10);
  }
  const raw = String(input || '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    return raw;
  }
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

async function generate_unique_box_code(connection, org_id, box_date) {
  const compact_date = box_date.replace(/-/g, '');
  const prefix = `box_${compact_date}_`;
  const [rows] = await connection.execute(
    `SELECT COUNT(*) AS cnt FROM t_inward_boxes WHERE organization_id = ? AND box_date = ?`,
    [org_id, box_date]
  );
  let seq = Number(rows[0]?.cnt || 0) + 1;

  while (true) {
    const candidate = `${prefix}${String(seq).padStart(2, '0')}`;
    const [existing] = await connection.execute(
      `SELECT id FROM t_inward_boxes WHERE organization_id = ? AND box_code = ? LIMIT 1`,
      [org_id, candidate]
    );
    if (existing.length === 0) {
      return candidate;
    }
    seq += 1;
  }
}

router.get('/', async (req, res, next) => {
  try {
    const org_id = req.user.organization_id;
    const search = normalize_text(req.query.search);
    const status = normalize_code(req.query.status);
    const box_date = String(req.query.date || '').trim();
    const deleted_only = req.query.deleted_only === 'true';

    const conditions = ['b.organization_id = ?'];
    const params = [org_id];

    conditions.push(deleted_only ? 'b.is_deleted = 1' : 'b.is_deleted = 0');

    if (status && BOX_STATUSES.includes(status)) {
      conditions.push('b.status = ?');
      params.push(status);
    }

    if (/^\d{4}-\d{2}-\d{2}$/.test(box_date)) {
      conditions.push('b.box_date = ?');
      params.push(box_date);
    }

    if (search) {
      conditions.push('(b.box_code LIKE ? OR s.name LIKE ? OR b.notes LIKE ?)');
      const like_val = `%${search}%`;
      params.push(like_val, like_val, like_val);
    }

    const boxes = await query(
      `SELECT
         b.id,
         b.organization_id,
         b.supplier_id,
         b.box_code,
         DATE_FORMAT(b.box_date, '%Y-%m-%d') AS box_date,
         b.expected_total_qty,
         b.received_total_qty,
         b.status,
         b.received_at,
         b.checked_by_user_id,
         b.created_by_user_id,
         b.notes,
         b.is_deleted,
         b.deleted_at,
         b.created_at,
         b.updated_at,
         s.name AS supplier_name,
         cu.full_name AS created_by_name,
         chu.full_name AS checked_by_name,
         COUNT(CASE WHEN u.is_deleted = 0 THEN u.id END) AS logged_units_count,
         SUM(CASE WHEN u.is_deleted = 0 AND u.status = 'ready' THEN 1 ELSE 0 END) AS ready_units_count,
         SUM(CASE WHEN u.is_deleted = 0 AND u.status IN ('testing', 'in_repair', 'received') THEN 1 ELSE 0 END) AS in_process_count,
         SUM(CASE WHEN u.is_deleted = 0 AND u.status IN ('return_pending', 'returned') THEN 1 ELSE 0 END) AS return_count
       FROM t_inward_boxes b
       LEFT JOIN t_suppliers s ON s.id = b.supplier_id
       LEFT JOIN t_users cu ON cu.id = b.created_by_user_id
       LEFT JOIN t_users chu ON chu.id = b.checked_by_user_id
       LEFT JOIN t_laptop_units u ON u.box_id = b.id AND u.organization_id = b.organization_id
       WHERE ${conditions.join(' AND ')}
       GROUP BY b.id
       ORDER BY b.box_date DESC, b.id DESC`,
      params
    );

    res.json({ boxes });
  } catch (err) {
    next(err);
  }
});

router.post('/', async (req, res, next) => {
  const connection = await pool.getConnection();
  try {
    const org_id = req.user.organization_id;
    const supplier_id = req.body?.supplier_id ? Number(req.body.supplier_id) : null;
    const box_date = resolve_box_date(req.body?.box_date);
    const notes = normalize_text(req.body?.notes);
    const expected_items = Array.isArray(req.body?.expected_items) ? req.body.expected_items : [];

    if (supplier_id) {
      const [sup_rows] = await connection.execute(
        `SELECT id FROM t_suppliers WHERE id = ? AND organization_id = ? AND is_deleted = 0 LIMIT 1`,
        [supplier_id, org_id]
      );
      if (sup_rows.length === 0) {
        return res.status(404).json({ message: 'supplier not found' });
      }
    }

    const sanitized_items = expected_items
      .map((item) => ({
        brand: normalize_text(item?.brand),
        model: normalize_text(item?.model),
        specs_summary: normalize_text(item?.specs_summary),
        expected_qty: Math.max(1, Number(item?.expected_qty || 1)),
      }))
      .filter((item) => item.brand && item.model);

    const computed_expected_total = sanitized_items.reduce((sum, item) => sum + item.expected_qty, 0);

    await connection.beginTransaction();

    const provided_code = normalize_code(req.body?.box_code);
    const box_code = provided_code || (await generate_unique_box_code(connection, org_id, box_date));

    if (provided_code) {
      const [dup_rows] = await connection.execute(
        `SELECT id FROM t_inward_boxes WHERE organization_id = ? AND box_code = ? LIMIT 1`,
        [org_id, provided_code]
      );
      if (dup_rows.length > 0) {
        await connection.rollback();
        return res.status(409).json({ message: 'box_code already exists in your organization' });
      }
    }

    const [box_result] = await connection.execute(
      `INSERT INTO t_inward_boxes
         (organization_id, supplier_id, box_code, box_date, expected_total_qty, received_total_qty, status, created_by_user_id, notes, is_deleted)
       VALUES (?, ?, ?, ?, ?, 0, 'expected', ?, ?, 0)`,
      [org_id, supplier_id, box_code, box_date, computed_expected_total, req.user.id, notes]
    );

    const box_id = box_result.insertId;

    for (const item of sanitized_items) {
      await connection.execute(
        `INSERT INTO t_inward_box_expected_items
           (organization_id, box_id, brand, model, specs_summary, expected_qty, received_qty)
         VALUES (?, ?, ?, ?, ?, ?, 0)`,
        [org_id, box_id, item.brand, item.model, item.specs_summary, item.expected_qty]
      );
    }

    await log_activity(connection, {
      organization_id: org_id,
      entity_type: 'box',
      entity_id: box_id,
      entity_label: box_code,
      action: 'create',
      changes: {
        box_date: { old: null, new: box_date },
        expected_total_qty: { old: null, new: computed_expected_total },
      },
      performed_by_user_id: req.user.id,
    });

    await connection.commit();

    const [created] = await connection.execute(
      `SELECT
         b.id,
         b.organization_id,
         b.supplier_id,
         b.box_code,
         DATE_FORMAT(b.box_date, '%Y-%m-%d') AS box_date,
         b.expected_total_qty,
         b.received_total_qty,
         b.status,
         b.notes,
         b.created_at,
         s.name AS supplier_name
       FROM t_inward_boxes b
       LEFT JOIN t_suppliers s ON s.id = b.supplier_id
       WHERE b.id = ? LIMIT 1`,
      [box_id]
    );

    res.status(201).json({ box: created[0] });
  } catch (err) {
    await connection.rollback();
    next(err);
  } finally {
    connection.release();
  }
});

router.get('/:id', async (req, res, next) => {
  try {
    const org_id = req.user.organization_id;
    const box_id = Number(req.params.id);

    const boxes = await query(
      `SELECT
         b.id,
         b.organization_id,
         b.supplier_id,
         b.box_code,
         DATE_FORMAT(b.box_date, '%Y-%m-%d') AS box_date,
         b.expected_total_qty,
         b.received_total_qty,
         b.status,
         b.received_at,
         b.checked_by_user_id,
         b.created_by_user_id,
         b.notes,
         b.is_deleted,
         b.deleted_at,
         b.created_at,
         b.updated_at,
         s.name AS supplier_name,
         cu.full_name AS created_by_name,
         chu.full_name AS checked_by_name
       FROM t_inward_boxes b
       LEFT JOIN t_suppliers s ON s.id = b.supplier_id
       LEFT JOIN t_users cu ON cu.id = b.created_by_user_id
       LEFT JOIN t_users chu ON chu.id = b.checked_by_user_id
       WHERE b.id = ? AND b.organization_id = ? AND b.is_deleted = 0
       LIMIT 1`,
      [box_id, org_id]
    );

    if (boxes.length === 0) {
      return res.status(404).json({ message: 'inward box not found' });
    }

    const expected_items = await query(
      `SELECT * FROM t_inward_box_expected_items
       WHERE box_id = ? AND organization_id = ?
       ORDER BY id ASC`,
      [box_id, org_id]
    );

    const laptops_raw = await query(
      `SELECT
         u.*,
         tu.full_name AS tested_by_name
       FROM t_laptop_units u
       LEFT JOIN t_users tu ON tu.id = u.tested_by_user_id
       WHERE u.box_id = ? AND u.organization_id = ? AND u.is_deleted = 0
       ORDER BY u.created_at DESC, u.id DESC`,
      [box_id, org_id]
    );

    const activity_rows = await query(
      `SELECT
         a.*,
         u.full_name AS performed_by_name
       FROM t_activity_logs a
       LEFT JOIN t_users u ON u.id = a.performed_by_user_id
       WHERE a.organization_id = ? AND a.entity_type = 'box' AND a.entity_id = ?
       ORDER BY a.created_at DESC, a.id DESC
       LIMIT 50`,
      [org_id, box_id]
    );

    res.json({
      box: boxes[0],
      expected_items,
      laptops: laptops_raw.map((row) => sanitize_laptop_for_role(row, req.user.role)),
      activity_logs: activity_rows.map((row) => sanitize_activity_row(row, req.user.role)),
    });
  } catch (err) {
    next(err);
  }
});

router.patch('/:id', async (req, res, next) => {
  const connection = await pool.getConnection();
  try {
    const org_id = req.user.organization_id;
    const box_id = Number(req.params.id);

    const [rows] = await connection.execute(
      `SELECT * FROM t_inward_boxes WHERE id = ? AND organization_id = ? AND is_deleted = 0 LIMIT 1`,
      [box_id, org_id]
    );
    if (rows.length === 0) {
      return res.status(404).json({ message: 'inward box not found' });
    }

    const current = rows[0];
    const current_date = resolve_box_date(current.box_date);
    const notes = req.body?.notes !== undefined ? normalize_text(req.body.notes) : current.notes;
    const status = req.body?.status !== undefined ? normalize_code(req.body.status) : current.status;
    const supplier_id =
      req.body?.supplier_id !== undefined
        ? req.body.supplier_id
          ? Number(req.body.supplier_id)
          : null
        : current.supplier_id;
    const box_date =
      req.body?.box_date !== undefined && /^\d{4}-\d{2}-\d{2}$/.test(String(req.body.box_date).trim())
        ? String(req.body.box_date).trim()
        : current_date;

    if (!BOX_STATUSES.includes(status)) {
      return res.status(400).json({ message: 'invalid box status' });
    }

    if (supplier_id) {
      const [sup_rows] = await connection.execute(
        `SELECT id FROM t_suppliers WHERE id = ? AND organization_id = ? AND is_deleted = 0 LIMIT 1`,
        [supplier_id, org_id]
      );
      if (sup_rows.length === 0) {
        return res.status(404).json({ message: 'supplier not found' });
      }
    }

    const changes = diff_changes(
      { ...current, box_date: current_date },
      { box_date, supplier_id, notes, status },
      ['box_date', 'supplier_id', 'notes', 'status']
    );

    await connection.beginTransaction();

    await connection.execute(
      `UPDATE t_inward_boxes
       SET box_date = ?, supplier_id = ?, notes = ?, status = ?,
           checked_by_user_id = COALESCE(checked_by_user_id, ?),
           received_at = COALESCE(received_at, CURRENT_TIMESTAMP)
       WHERE id = ? AND organization_id = ?`,
      [box_date, supplier_id, notes, status, req.user.id, box_id, org_id]
    );

    if (changes) {
      await log_activity(connection, {
        organization_id: org_id,
        entity_type: 'box',
        entity_id: box_id,
        entity_label: current.box_code,
        action: 'update',
        changes,
        performed_by_user_id: req.user.id,
      });
    }

    await connection.commit();

    const updated = await query(
      `SELECT *, DATE_FORMAT(box_date, '%Y-%m-%d') AS box_date FROM t_inward_boxes WHERE id = ? LIMIT 1`,
      [box_id]
    );
    res.json({ box: updated[0] });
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
    const box_id = Number(req.params.id);

    const [rows] = await connection.execute(
      `SELECT * FROM t_inward_boxes WHERE id = ? AND organization_id = ? AND is_deleted = 0 LIMIT 1`,
      [box_id, org_id]
    );
    if (rows.length === 0) {
      return res.status(404).json({ message: 'inward box not found' });
    }

    const current = rows[0];
    await connection.beginTransaction();

    await connection.execute(
      `UPDATE t_inward_boxes
       SET is_deleted = 1, deleted_at = CURRENT_TIMESTAMP, deleted_by_user_id = ?
       WHERE id = ? AND organization_id = ?`,
      [req.user.id, box_id, org_id]
    );

    await log_activity(connection, {
      organization_id: org_id,
      entity_type: 'box',
      entity_id: box_id,
      entity_label: current.box_code,
      action: 'soft_delete',
      note: normalize_text(req.body?.note),
      performed_by_user_id: req.user.id,
    });

    await connection.commit();
    res.json({ deleted: true, id: box_id });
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
    const box_id = Number(req.params.id);

    const [rows] = await connection.execute(
      `SELECT * FROM t_inward_boxes WHERE id = ? AND organization_id = ? AND is_deleted = 1 LIMIT 1`,
      [box_id, org_id]
    );
    if (rows.length === 0) {
      return res.status(404).json({ message: 'deleted box not found' });
    }

    const current = rows[0];
    await connection.beginTransaction();

    await connection.execute(
      `UPDATE t_inward_boxes
       SET is_deleted = 0, deleted_at = NULL, deleted_by_user_id = NULL
       WHERE id = ? AND organization_id = ?`,
      [box_id, org_id]
    );

    await log_activity(connection, {
      organization_id: org_id,
      entity_type: 'box',
      entity_id: box_id,
      entity_label: current.box_code,
      action: 'restore',
      performed_by_user_id: req.user.id,
    });

    await connection.commit();
    const restored = await query(
      `SELECT *, DATE_FORMAT(box_date, '%Y-%m-%d') AS box_date FROM t_inward_boxes WHERE id = ? LIMIT 1`,
      [box_id]
    );
    res.json({ box: restored[0] });
  } catch (err) {
    await connection.rollback();
    next(err);
  } finally {
    connection.release();
  }
});

router.post('/:id/check_in', async (req, res, next) => {
  const connection = await pool.getConnection();
  try {
    const org_id = req.user.organization_id;
    const box_id = Number(req.params.id);

    const [box_rows] = await connection.execute(
      `SELECT * FROM t_inward_boxes WHERE id = ? AND organization_id = ? AND is_deleted = 0 LIMIT 1`,
      [box_id, org_id]
    );
    if (box_rows.length === 0) {
      return res.status(404).json({ message: 'inward box not found' });
    }

    const box = box_rows[0];
    const brand = normalize_text(req.body?.brand);
    const model = normalize_text(req.body?.model);
    const processor = normalize_text(req.body?.processor);
    const ram_gb = normalize_text(req.body?.ram_gb);
    const storage_type = normalize_code(req.body?.storage_type) || 'nvme';
    const storage_gb = normalize_text(req.body?.storage_gb);
    const screen_size = normalize_text(req.body?.screen_size);
    const condition_grade = normalize_code(req.body?.condition_grade) || 'a';
    const initial_status = normalize_code(req.body?.status) || 'received';
    const issue_notes = normalize_text(req.body?.issue_notes);
    const purchase_cost =
      req.user.role === 'owner' && req.body?.purchase_cost !== undefined && req.body?.purchase_cost !== ''
        ? Number(req.body.purchase_cost)
        : null;

    const raw_serials = Array.isArray(req.body?.serial_numbers)
      ? req.body.serial_numbers
      : req.body?.serial_number
      ? [req.body.serial_number]
      : [];

    const serial_numbers = [...new Set(raw_serials.map((s) => normalize_code(s)).filter(Boolean))];

    if (!brand || !model) {
      return res.status(400).json({ message: 'brand and model are required' });
    }
    if (serial_numbers.length === 0) {
      return res.status(400).json({ message: 'at least one serial_number is required' });
    }
    if (!STORAGE_TYPES.includes(storage_type)) {
      return res.status(400).json({ message: 'invalid storage_type' });
    }
    if (!CONDITION_GRADES.includes(condition_grade)) {
      return res.status(400).json({ message: 'invalid condition_grade' });
    }
    if (!LAPTOP_STATUSES.includes(initial_status)) {
      return res.status(400).json({ message: 'invalid laptop status' });
    }

    await connection.beginTransaction();

    const placeholders = serial_numbers.map(() => '?').join(', ');
    const [existing_serials] = await connection.execute(
      `SELECT serial_number, is_deleted FROM t_laptop_units
       WHERE organization_id = ? AND serial_number IN (${placeholders})`,
      [org_id, ...serial_numbers]
    );
    if (existing_serials.length > 0) {
      await connection.rollback();
      const dups = existing_serials.map((r) => r.serial_number).join(', ');
      return res.status(409).json({ message: `serial_number already exists: ${dups}` });
    }

    const inserted_ids = [];
    for (const serial of serial_numbers) {
      const [unit_res] = await connection.execute(
        `INSERT INTO t_laptop_units
           (organization_id, box_id, supplier_id, serial_number, brand, model, processor, ram_gb,
            storage_type, storage_gb, screen_size, condition_grade, status, issue_notes, purchase_cost,
            tested_by_user_id, created_by_user_id, is_deleted)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)`,
        [
          org_id,
          box_id,
          box.supplier_id,
          serial,
          brand,
          model,
          processor,
          ram_gb,
          storage_type,
          storage_gb,
          screen_size,
          condition_grade,
          initial_status,
          issue_notes,
          purchase_cost,
          initial_status !== 'received' ? req.user.id : null,
          req.user.id,
        ]
      );

      inserted_ids.push(unit_res.insertId);

      await connection.execute(
        `INSERT INTO t_laptop_status_logs
           (organization_id, laptop_unit_id, from_status, to_status, note, changed_by_user_id)
         VALUES (?, ?, NULL, ?, ?, ?)`,
        [org_id, unit_res.insertId, initial_status, `checked_in_box_${box.box_code}`, req.user.id]
      );

      await log_activity(connection, {
        organization_id: org_id,
        entity_type: 'laptop',
        entity_id: unit_res.insertId,
        entity_label: serial,
        action: 'create',
        changes: {
          brand: { old: null, new: brand },
          model: { old: null, new: model },
          status: { old: null, new: initial_status },
          ...(purchase_cost !== null ? { purchase_cost: { old: null, new: purchase_cost } } : {}),
        },
        note: `checked_in_box_${box.box_code}`,
        performed_by_user_id: req.user.id,
      });
    }

    await connection.execute(
      `UPDATE t_inward_box_expected_items
       SET received_qty = received_qty + ?
       WHERE organization_id = ? AND box_id = ? AND brand = ? AND model = ?
       LIMIT 1`,
      [serial_numbers.length, org_id, box_id, brand, model]
    );

    const [count_rows] = await connection.execute(
      `SELECT COUNT(*) AS cnt FROM t_laptop_units WHERE organization_id = ? AND box_id = ? AND is_deleted = 0`,
      [org_id, box_id]
    );
    const total_received = Number(count_rows[0].cnt || 0);
    const next_box_status =
      box.expected_total_qty > 0 && total_received === Number(box.expected_total_qty)
        ? 'completed'
        : box.expected_total_qty > 0 && total_received > Number(box.expected_total_qty)
        ? 'discrepancy'
        : 'checking';

    await connection.execute(
      `UPDATE t_inward_boxes
       SET received_total_qty = ?,
           status = ?,
           received_at = COALESCE(received_at, CURRENT_TIMESTAMP),
           checked_by_user_id = ?
       WHERE id = ? AND organization_id = ?`,
      [total_received, next_box_status, req.user.id, box_id, org_id]
    );

    await connection.commit();

    res.status(201).json({
      added_count: inserted_ids.length,
      received_total_qty: total_received,
      box_status: next_box_status,
    });
  } catch (err) {
    await connection.rollback();
    next(err);
  } finally {
    connection.release();
  }
});

export default router;
