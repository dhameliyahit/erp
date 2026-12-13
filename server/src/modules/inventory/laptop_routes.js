import { Router } from 'express';
import { pool, query } from '../../config/db.js';
import { authenticate } from '../../middleware/auth.js';
import { require_roles } from '../../middleware/role_guard.js';
import { require_tenant } from '../../middleware/tenant_guard.js';
import { diff_changes, log_activity, sanitize_activity_row } from '../../utils/audit_log.js';
import { normalize_code, normalize_text } from '../../utils/sanitize.js';
import {
  CONDITION_GRADES,
  LAPTOP_STATUSES,
  STORAGE_TYPES,
  build_search_tokens,
  sanitize_laptop_for_role,
} from './inventory_helpers.js';

const router = Router();

router.use(authenticate, require_tenant, require_roles('owner', 'employee'));

async function sync_box_received_count(connection, org_id, box_id) {
  if (!box_id) return;
  const [count_rows] = await connection.execute(
    `SELECT COUNT(*) AS cnt FROM t_laptop_units WHERE organization_id = ? AND box_id = ? AND is_deleted = 0`,
    [org_id, box_id]
  );
  const total_received = Number(count_rows[0]?.cnt || 0);
  await connection.execute(
    `UPDATE t_inward_boxes SET received_total_qty = ? WHERE id = ? AND organization_id = ?`,
    [total_received, box_id, org_id]
  );
}

router.get('/summary', async (req, res, next) => {
  try {
    const org_id = req.user.organization_id;
    const tokens = build_search_tokens(req.query.search);

    const conditions = ['u.organization_id = ?', 'u.is_deleted = 0'];
    const params = [org_id];

    for (const token of tokens) {
      conditions.push(
        `CONCAT_WS(' ', u.brand, u.model, COALESCE(u.processor, ''), COALESCE(u.ram_gb, ''), COALESCE(u.storage_gb, ''), u.serial_number, COALESCE(b.box_code, '')) LIKE ?`
      );
      params.push(`%${token}%`);
    }

    const where_sql = conditions.join(' AND ');

    const models = await query(
      `SELECT
         u.brand,
         u.model,
         SUM(CASE WHEN u.status = 'ready' THEN 1 ELSE 0 END) AS ready_count,
         SUM(CASE WHEN u.status = 'received' THEN 1 ELSE 0 END) AS received_count,
         SUM(CASE WHEN u.status = 'testing' THEN 1 ELSE 0 END) AS testing_count,
         SUM(CASE WHEN u.status = 'in_repair' THEN 1 ELSE 0 END) AS in_repair_count,
         SUM(CASE WHEN u.status = 'return_pending' THEN 1 ELSE 0 END) AS return_pending_count,
         SUM(CASE WHEN u.status = 'returned' THEN 1 ELSE 0 END) AS returned_count,
         COUNT(*) AS total_count
       FROM t_laptop_units u
       LEFT JOIN t_inward_boxes b ON b.id = u.box_id
       WHERE ${where_sql}
       GROUP BY u.brand, u.model
       ORDER BY ready_count DESC, total_count DESC, u.brand ASC, u.model ASC`,
      params
    );

    const [totals] = await query(
      `SELECT
         SUM(CASE WHEN u.status = 'ready' THEN 1 ELSE 0 END) AS ready_count,
         SUM(CASE WHEN u.status = 'received' THEN 1 ELSE 0 END) AS received_count,
         SUM(CASE WHEN u.status = 'testing' THEN 1 ELSE 0 END) AS testing_count,
         SUM(CASE WHEN u.status = 'in_repair' THEN 1 ELSE 0 END) AS in_repair_count,
         SUM(CASE WHEN u.status = 'return_pending' THEN 1 ELSE 0 END) AS return_pending_count,
         SUM(CASE WHEN u.status = 'returned' THEN 1 ELSE 0 END) AS returned_count,
         COUNT(*) AS total_count
       FROM t_laptop_units u
       LEFT JOIN t_inward_boxes b ON b.id = u.box_id
       WHERE ${where_sql}`,
      params
    );

    res.json({
      totals: {
        ready_count: Number(totals?.ready_count || 0),
        received_count: Number(totals?.received_count || 0),
        testing_count: Number(totals?.testing_count || 0),
        in_repair_count: Number(totals?.in_repair_count || 0),
        return_pending_count: Number(totals?.return_pending_count || 0),
        returned_count: Number(totals?.returned_count || 0),
        total_count: Number(totals?.total_count || 0),
      },
      models: models.map((row) => ({
        brand: row.brand,
        model: row.model,
        ready_count: Number(row.ready_count || 0),
        received_count: Number(row.received_count || 0),
        testing_count: Number(row.testing_count || 0),
        in_repair_count: Number(row.in_repair_count || 0),
        return_pending_count: Number(row.return_pending_count || 0),
        returned_count: Number(row.returned_count || 0),
        total_count: Number(row.total_count || 0),
      })),
    });
  } catch (err) {
    next(err);
  }
});

router.get('/', async (req, res, next) => {
  try {
    const org_id = req.user.organization_id;
    const tokens = build_search_tokens(req.query.search);
    const status = normalize_code(req.query.status);
    const brand = normalize_text(req.query.brand);
    const model = normalize_text(req.query.model);
    const box_id = req.query.box_id ? Number(req.query.box_id) : null;
    const deleted_only = req.query.deleted_only === 'true';

    const conditions = ['u.organization_id = ?'];
    const params = [org_id];

    conditions.push(deleted_only ? 'u.is_deleted = 1' : 'u.is_deleted = 0');

    if (status && LAPTOP_STATUSES.includes(status)) {
      conditions.push('u.status = ?');
      params.push(status);
    }
    if (brand) {
      conditions.push('u.brand = ?');
      params.push(brand);
    }
    if (model) {
      conditions.push('u.model = ?');
      params.push(model);
    }
    if (box_id) {
      conditions.push('u.box_id = ?');
      params.push(box_id);
    }

    for (const token of tokens) {
      conditions.push(
        `CONCAT_WS(' ', u.brand, u.model, COALESCE(u.processor, ''), COALESCE(u.ram_gb, ''), COALESCE(u.storage_gb, ''), u.serial_number, COALESCE(b.box_code, '')) LIKE ?`
      );
      params.push(`%${token}%`);
    }

    const rows = await query(
      `SELECT
         u.*,
         b.box_code,
         DATE_FORMAT(b.box_date, '%Y-%m-%d') AS box_date,
         s.name AS supplier_name,
         tu.full_name AS tested_by_name
       FROM t_laptop_units u
       LEFT JOIN t_inward_boxes b ON b.id = u.box_id
       LEFT JOIN t_suppliers s ON s.id = u.supplier_id
       LEFT JOIN t_users tu ON tu.id = u.tested_by_user_id
       WHERE ${conditions.join(' AND ')}
       ORDER BY u.updated_at DESC, u.id DESC
       LIMIT 300`,
      params
    );

    res.json({
      laptops: rows.map((row) => sanitize_laptop_for_role(row, req.user.role)),
    });
  } catch (err) {
    next(err);
  }
});

router.patch('/bulk_status', async (req, res, next) => {
  const connection = await pool.getConnection();
  try {
    const org_id = req.user.organization_id;
    const raw_ids = Array.isArray(req.body?.ids) ? req.body.ids : [];
    const ids = [...new Set(raw_ids.map((id) => Number(id)).filter((id) => Number.isInteger(id) && id > 0))];
    const to_status = normalize_code(req.body?.status);
    const note = normalize_text(req.body?.note);

    if (ids.length === 0) {
      return res.status(400).json({ message: 'at least one laptop id is required' });
    }
    if (!to_status || !LAPTOP_STATUSES.includes(to_status)) {
      return res.status(400).json({ message: 'valid status is required' });
    }

    await connection.beginTransaction();

    const placeholders = ids.map(() => '?').join(', ');
    const [existing_rows] = await connection.execute(
      `SELECT id, serial_number, status FROM t_laptop_units
       WHERE organization_id = ? AND is_deleted = 0 AND id IN (${placeholders})`,
      [org_id, ...ids]
    );

    if (existing_rows.length === 0) {
      await connection.rollback();
      return res.status(404).json({ message: 'no matching laptops found' });
    }

    const found_ids = existing_rows.map((r) => r.id);
    const update_placeholders = found_ids.map(() => '?').join(', ');
    await connection.execute(
      `UPDATE t_laptop_units
       SET status = ?, tested_by_user_id = ?
       WHERE organization_id = ? AND id IN (${update_placeholders})`,
      [to_status, req.user.id, org_id, ...found_ids]
    );

    for (const row of existing_rows) {
      await connection.execute(
        `INSERT INTO t_laptop_status_logs
           (organization_id, laptop_unit_id, from_status, to_status, note, changed_by_user_id)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [org_id, row.id, row.status, to_status, note || 'bulk_update', req.user.id]
      );

      await log_activity(connection, {
        organization_id: org_id,
        entity_type: 'laptop',
        entity_id: row.id,
        entity_label: row.serial_number,
        action: 'status_change',
        changes: { status: { old: row.status, new: to_status } },
        note: note || 'bulk_update',
        performed_by_user_id: req.user.id,
      });
    }

    await connection.commit();
    res.json({ updated_count: found_ids.length, status: to_status });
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
    const unit_id = Number(req.params.id);

    const rows = await query(
      `SELECT
         u.*,
         b.box_code,
         DATE_FORMAT(b.box_date, '%Y-%m-%d') AS box_date,
         s.name AS supplier_name,
         tu.full_name AS tested_by_name,
         cu.full_name AS created_by_name
       FROM t_laptop_units u
       LEFT JOIN t_inward_boxes b ON b.id = u.box_id
       LEFT JOIN t_suppliers s ON s.id = u.supplier_id
       LEFT JOIN t_users tu ON tu.id = u.tested_by_user_id
       LEFT JOIN t_users cu ON cu.id = u.created_by_user_id
       WHERE u.id = ? AND u.organization_id = ?
       LIMIT 1`,
      [unit_id, org_id]
    );

    if (rows.length === 0) {
      return res.status(404).json({ message: 'laptop unit not found' });
    }

    const logs = await query(
      `SELECT
         l.*,
         u.full_name AS changed_by_name
       FROM t_laptop_status_logs l
       LEFT JOIN t_users u ON u.id = l.changed_by_user_id
       WHERE l.laptop_unit_id = ? AND l.organization_id = ?
       ORDER BY l.created_at DESC, l.id DESC`,
      [unit_id, org_id]
    );

    const activity_rows = await query(
      `SELECT
         a.*,
         u.full_name AS performed_by_name
       FROM t_activity_logs a
       LEFT JOIN t_users u ON u.id = a.performed_by_user_id
       WHERE a.organization_id = ? AND a.entity_type = 'laptop' AND a.entity_id = ?
       ORDER BY a.created_at DESC, a.id DESC
       LIMIT 50`,
      [org_id, unit_id]
    );

    res.json({
      laptop: sanitize_laptop_for_role(rows[0], req.user.role),
      logs,
      activity_logs: activity_rows.map((row) => sanitize_activity_row(row, req.user.role)),
    });
  } catch (err) {
    next(err);
  }
});

router.post('/', async (req, res, next) => {
  const connection = await pool.getConnection();
  try {
    const org_id = req.user.organization_id;
    const serial_number = normalize_code(req.body?.serial_number);
    const brand = normalize_text(req.body?.brand);
    const model = normalize_text(req.body?.model);
    const processor = normalize_text(req.body?.processor);
    const ram_gb = normalize_text(req.body?.ram_gb);
    const storage_type = normalize_code(req.body?.storage_type) || 'nvme';
    const storage_gb = normalize_text(req.body?.storage_gb);
    const screen_size = normalize_text(req.body?.screen_size);
    const condition_grade = normalize_code(req.body?.condition_grade) || 'a';
    const status = normalize_code(req.body?.status) || 'received';
    const issue_notes = normalize_text(req.body?.issue_notes);
    const repair_notes = normalize_text(req.body?.repair_notes);
    const box_id = req.body?.box_id ? Number(req.body.box_id) : null;
    const supplier_id = req.body?.supplier_id ? Number(req.body.supplier_id) : null;
    const purchase_cost =
      req.user.role === 'owner' && req.body?.purchase_cost !== undefined && req.body?.purchase_cost !== ''
        ? Number(req.body.purchase_cost)
        : null;

    if (!serial_number || !brand || !model) {
      return res.status(400).json({ message: 'serial_number, brand, and model are required' });
    }
    if (!STORAGE_TYPES.includes(storage_type)) {
      return res.status(400).json({ message: 'invalid storage_type' });
    }
    if (!CONDITION_GRADES.includes(condition_grade)) {
      return res.status(400).json({ message: 'invalid condition_grade' });
    }
    if (!LAPTOP_STATUSES.includes(status)) {
      return res.status(400).json({ message: 'invalid status' });
    }

    await connection.beginTransaction();

    const [dup_rows] = await connection.execute(
      `SELECT id FROM t_laptop_units WHERE organization_id = ? AND serial_number = ? LIMIT 1`,
      [org_id, serial_number]
    );
    if (dup_rows.length > 0) {
      await connection.rollback();
      return res.status(409).json({ message: 'serial_number already exists in your organization' });
    }

    const [result] = await connection.execute(
      `INSERT INTO t_laptop_units
         (organization_id, box_id, supplier_id, serial_number, brand, model, processor, ram_gb,
          storage_type, storage_gb, screen_size, condition_grade, status, issue_notes, repair_notes,
          purchase_cost, tested_by_user_id, created_by_user_id, is_deleted)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)`,
      [
        org_id,
        box_id,
        supplier_id,
        serial_number,
        brand,
        model,
        processor,
        ram_gb,
        storage_type,
        storage_gb,
        screen_size,
        condition_grade,
        status,
        issue_notes,
        repair_notes,
        purchase_cost,
        status !== 'received' ? req.user.id : null,
        req.user.id,
      ]
    );

    await connection.execute(
      `INSERT INTO t_laptop_status_logs
         (organization_id, laptop_unit_id, from_status, to_status, note, changed_by_user_id)
       VALUES (?, ?, NULL, ?, 'manual_entry', ?)`,
      [org_id, result.insertId, status, req.user.id]
    );

    await log_activity(connection, {
      organization_id: org_id,
      entity_type: 'laptop',
      entity_id: result.insertId,
      entity_label: serial_number,
      action: 'create',
      changes: {
        brand: { old: null, new: brand },
        model: { old: null, new: model },
        status: { old: null, new: status },
        ...(purchase_cost !== null ? { purchase_cost: { old: null, new: purchase_cost } } : {}),
      },
      note: 'manual_entry',
      performed_by_user_id: req.user.id,
    });

    await connection.commit();

    const [created] = await connection.execute(`SELECT * FROM t_laptop_units WHERE id = ? LIMIT 1`, [
      result.insertId,
    ]);
    res.status(201).json({ laptop: sanitize_laptop_for_role(created[0], req.user.role) });
  } catch (err) {
    await connection.rollback();
    next(err);
  } finally {
    connection.release();
  }
});

router.patch('/:id', async (req, res, next) => {
  const connection = await pool.getConnection();
  try {
    const org_id = req.user.organization_id;
    const unit_id = Number(req.params.id);

    const [rows] = await connection.execute(
      `SELECT * FROM t_laptop_units WHERE id = ? AND organization_id = ? AND is_deleted = 0 LIMIT 1`,
      [unit_id, org_id]
    );
    if (rows.length === 0) {
      return res.status(404).json({ message: 'laptop unit not found' });
    }

    const current = rows[0];
    const brand = req.body?.brand !== undefined ? normalize_text(req.body.brand) : current.brand;
    const model = req.body?.model !== undefined ? normalize_text(req.body.model) : current.model;
    const processor =
      req.body?.processor !== undefined ? normalize_text(req.body.processor) : current.processor;
    const ram_gb = req.body?.ram_gb !== undefined ? normalize_text(req.body.ram_gb) : current.ram_gb;
    const storage_type =
      req.body?.storage_type !== undefined ? normalize_code(req.body.storage_type) : current.storage_type;
    const storage_gb =
      req.body?.storage_gb !== undefined ? normalize_text(req.body.storage_gb) : current.storage_gb;
    const screen_size =
      req.body?.screen_size !== undefined ? normalize_text(req.body.screen_size) : current.screen_size;
    const condition_grade =
      req.body?.condition_grade !== undefined
        ? normalize_code(req.body.condition_grade)
        : current.condition_grade;
    const issue_notes =
      req.body?.issue_notes !== undefined ? normalize_text(req.body.issue_notes) : current.issue_notes;
    const repair_notes =
      req.body?.repair_notes !== undefined ? normalize_text(req.body.repair_notes) : current.repair_notes;
    const purchase_cost =
      req.user.role === 'owner' && req.body?.purchase_cost !== undefined
        ? req.body.purchase_cost === '' || req.body.purchase_cost === null
          ? null
          : Number(req.body.purchase_cost)
        : current.purchase_cost;

    if (!brand || !model) {
      return res.status(400).json({ message: 'brand and model cannot be empty' });
    }
    if (!STORAGE_TYPES.includes(storage_type)) {
      return res.status(400).json({ message: 'invalid storage_type' });
    }
    if (!CONDITION_GRADES.includes(condition_grade)) {
      return res.status(400).json({ message: 'invalid condition_grade' });
    }

    const next_fields = {
      brand,
      model,
      processor,
      ram_gb,
      storage_type,
      storage_gb,
      screen_size,
      condition_grade,
      issue_notes,
      repair_notes,
      ...(req.user.role === 'owner' ? { purchase_cost } : {}),
    };

    const changes = diff_changes(current, next_fields, Object.keys(next_fields));

    await connection.beginTransaction();

    await connection.execute(
      `UPDATE t_laptop_units
       SET brand = ?, model = ?, processor = ?, ram_gb = ?, storage_type = ?,
           storage_gb = ?, screen_size = ?, condition_grade = ?,
           issue_notes = ?, repair_notes = ?, purchase_cost = ?
       WHERE id = ? AND organization_id = ?`,
      [
        brand,
        model,
        processor,
        ram_gb,
        storage_type,
        storage_gb,
        screen_size,
        condition_grade,
        issue_notes,
        repair_notes,
        purchase_cost,
        unit_id,
        org_id,
      ]
    );

    if (changes) {
      await log_activity(connection, {
        organization_id: org_id,
        entity_type: 'laptop',
        entity_id: unit_id,
        entity_label: current.serial_number,
        action: 'update',
        changes,
        performed_by_user_id: req.user.id,
      });
    }

    await connection.commit();

    const updated = await query(`SELECT * FROM t_laptop_units WHERE id = ? LIMIT 1`, [unit_id]);
    res.json({ laptop: sanitize_laptop_for_role(updated[0], req.user.role) });
  } catch (err) {
    await connection.rollback();
    next(err);
  } finally {
    connection.release();
  }
});

router.patch('/:id/status', async (req, res, next) => {
  const connection = await pool.getConnection();
  try {
    const org_id = req.user.organization_id;
    const unit_id = Number(req.params.id);
    const to_status = normalize_code(req.body?.status);
    const note = normalize_text(req.body?.note);
    const issue_notes =
      req.body?.issue_notes !== undefined ? normalize_text(req.body.issue_notes) : undefined;
    const repair_notes =
      req.body?.repair_notes !== undefined ? normalize_text(req.body.repair_notes) : undefined;

    if (!to_status || !LAPTOP_STATUSES.includes(to_status)) {
      return res.status(400).json({ message: 'valid status is required' });
    }

    await connection.beginTransaction();

    const [rows] = await connection.execute(
      `SELECT * FROM t_laptop_units WHERE id = ? AND organization_id = ? AND is_deleted = 0 LIMIT 1`,
      [unit_id, org_id]
    );
    if (rows.length === 0) {
      await connection.rollback();
      return res.status(404).json({ message: 'laptop unit not found' });
    }

    const current = rows[0];
    const next_issue_notes = issue_notes !== undefined ? issue_notes : current.issue_notes;
    const next_repair_notes = repair_notes !== undefined ? repair_notes : current.repair_notes;

    await connection.execute(
      `UPDATE t_laptop_units
       SET status = ?, issue_notes = ?, repair_notes = ?, tested_by_user_id = ?
       WHERE id = ? AND organization_id = ?`,
      [to_status, next_issue_notes, next_repair_notes, req.user.id, unit_id, org_id]
    );

    await connection.execute(
      `INSERT INTO t_laptop_status_logs
         (organization_id, laptop_unit_id, from_status, to_status, note, changed_by_user_id)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [org_id, unit_id, current.status, to_status, note, req.user.id]
    );

    await log_activity(connection, {
      organization_id: org_id,
      entity_type: 'laptop',
      entity_id: unit_id,
      entity_label: current.serial_number,
      action: 'status_change',
      changes: { status: { old: current.status, new: to_status } },
      note,
      performed_by_user_id: req.user.id,
    });

    await connection.commit();

    const [updated] = await connection.execute(`SELECT * FROM t_laptop_units WHERE id = ? LIMIT 1`, [
      unit_id,
    ]);
    res.json({ laptop: sanitize_laptop_for_role(updated[0], req.user.role) });
  } catch (err) {
    await connection.rollback();
    next(err);
  } finally {
    connection.release();
  }
});

router.delete('/:id', async (req, res, next) => {
  const connection = await pool.getConnection();
  try {
    const org_id = req.user.organization_id;
    const unit_id = Number(req.params.id);

    const [rows] = await connection.execute(
      `SELECT * FROM t_laptop_units WHERE id = ? AND organization_id = ? AND is_deleted = 0 LIMIT 1`,
      [unit_id, org_id]
    );
    if (rows.length === 0) {
      return res.status(404).json({ message: 'laptop unit not found' });
    }

    const current = rows[0];
    await connection.beginTransaction();

    await connection.execute(
      `UPDATE t_laptop_units
       SET is_deleted = 1, deleted_at = CURRENT_TIMESTAMP, deleted_by_user_id = ?
       WHERE id = ? AND organization_id = ?`,
      [req.user.id, unit_id, org_id]
    );

    await sync_box_received_count(connection, org_id, current.box_id);

    await log_activity(connection, {
      organization_id: org_id,
      entity_type: 'laptop',
      entity_id: unit_id,
      entity_label: current.serial_number,
      action: 'soft_delete',
      note: normalize_text(req.body?.note),
      performed_by_user_id: req.user.id,
    });

    await connection.commit();
    res.json({ deleted: true, id: unit_id });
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
    const unit_id = Number(req.params.id);

    const [rows] = await connection.execute(
      `SELECT * FROM t_laptop_units WHERE id = ? AND organization_id = ? AND is_deleted = 1 LIMIT 1`,
      [unit_id, org_id]
    );
    if (rows.length === 0) {
      return res.status(404).json({ message: 'deleted laptop unit not found' });
    }

    const current = rows[0];
    await connection.beginTransaction();

    await connection.execute(
      `UPDATE t_laptop_units
       SET is_deleted = 0, deleted_at = NULL, deleted_by_user_id = NULL
       WHERE id = ? AND organization_id = ?`,
      [unit_id, org_id]
    );

    await sync_box_received_count(connection, org_id, current.box_id);

    await log_activity(connection, {
      organization_id: org_id,
      entity_type: 'laptop',
      entity_id: unit_id,
      entity_label: current.serial_number,
      action: 'restore',
      performed_by_user_id: req.user.id,
    });

    await connection.commit();
    const restored = await query(`SELECT * FROM t_laptop_units WHERE id = ? LIMIT 1`, [unit_id]);
    res.json({ laptop: sanitize_laptop_for_role(restored[0], req.user.role) });
  } catch (err) {
    await connection.rollback();
    next(err);
  } finally {
    connection.release();
  }
});

export default router;
