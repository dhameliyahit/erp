import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { query } from '../../config/db.js';
import { authenticate } from '../../middleware/auth.js';
import { require_roles } from '../../middleware/role_guard.js';
import { require_tenant } from '../../middleware/tenant_guard.js';
import {
  normalize_code,
  normalize_email,
  normalize_phone,
  normalize_text,
} from '../../utils/sanitize.js';

const router = Router();

router.use(authenticate, require_tenant);

router.get('/settings', require_roles('owner', 'employee'), async (req, res, next) => {
  try {
    const rows = await query(
      `SELECT id, name, slug, phone, email, address, currency_code, currency_symbol, max_employees, status
       FROM t_organizations
       WHERE id = ?
       LIMIT 1`,
      [req.user.organization_id]
    );
    if (rows.length === 0) {
      return res.status(404).json({ message: 'organization not found' });
    }
    res.json({ organization: rows[0] });
  } catch (err) {
    next(err);
  }
});

router.patch('/settings', require_roles('owner'), async (req, res, next) => {
  try {
    const org_id = req.user.organization_id;
    const rows = await query(`SELECT * FROM t_organizations WHERE id = ? LIMIT 1`, [org_id]);
    if (rows.length === 0) {
      return res.status(404).json({ message: 'organization not found' });
    }

    const current = rows[0];
    const name = req.body?.name !== undefined ? normalize_text(req.body.name) : current.name;
    const phone = req.body?.phone !== undefined ? normalize_phone(req.body.phone) : current.phone;
    const email = req.body?.email !== undefined ? normalize_email(req.body.email) : current.email;
    const address = req.body?.address !== undefined ? normalize_text(req.body.address) : current.address;
    const currency_code =
      req.body?.currency_code !== undefined ? normalize_code(req.body.currency_code) : current.currency_code;
    const currency_symbol =
      req.body?.currency_symbol !== undefined
        ? String(req.body.currency_symbol).trim() || current.currency_symbol
        : current.currency_symbol;

    if (!name) {
      return res.status(400).json({ message: 'organization name cannot be empty' });
    }

    await query(
      `UPDATE t_organizations
       SET name = ?, phone = ?, email = ?, address = ?,
           currency_code = ?, currency_symbol = ?
       WHERE id = ?`,
      [name, phone, email, address, currency_code, currency_symbol, org_id]
    );

    const updated = await query(
      `SELECT id, name, slug, phone, email, address, currency_code, currency_symbol, max_employees, status
       FROM t_organizations WHERE id = ? LIMIT 1`,
      [org_id]
    );
    res.json({ organization: updated[0] });
  } catch (err) {
    next(err);
  }
});

router.get('/users', require_roles('owner'), async (req, res, next) => {
  try {
    const users = await query(
      `SELECT id, organization_id, full_name, email, phone, role, is_active, created_at, updated_at
       FROM t_users
       WHERE organization_id = ?
       ORDER BY FIELD(role, 'owner', 'employee'), created_at DESC`,
      [req.user.organization_id]
    );
    res.json({ users });
  } catch (err) {
    next(err);
  }
});

router.get('/users/:user_id', require_roles('owner'), async (req, res, next) => {
  try {
    const org_id = req.user.organization_id;
    const user_id = Number(req.params.user_id);

    const rows = await query(
      `SELECT id, organization_id, full_name, email, phone, role, is_active, created_at, updated_at
       FROM t_users
       WHERE id = ? AND organization_id = ?
       LIMIT 1`,
      [user_id, org_id]
    );

    if (rows.length === 0) {
      return res.status(404).json({ message: 'user not found' });
    }

    const [box_stats] = await query(
      `SELECT COUNT(*) AS checked_boxes_count
       FROM t_inward_boxes
       WHERE organization_id = ? AND checked_by_user_id = ?`,
      [org_id, user_id]
    );

    const [laptop_stats] = await query(
      `SELECT COUNT(*) AS tested_laptops_count
       FROM t_laptop_units
       WHERE organization_id = ? AND tested_by_user_id = ?`,
      [org_id, user_id]
    );

    const [log_stats] = await query(
      `SELECT COUNT(*) AS status_updates_count
       FROM t_laptop_status_logs
       WHERE organization_id = ? AND changed_by_user_id = ?`,
      [org_id, user_id]
    );

    res.json({
      user: rows[0],
      stats: {
        checked_boxes_count: Number(box_stats?.checked_boxes_count || 0),
        tested_laptops_count: Number(laptop_stats?.tested_laptops_count || 0),
        status_updates_count: Number(log_stats?.status_updates_count || 0),
      },
    });
  } catch (err) {
    next(err);
  }
});

router.post('/users', require_roles('owner'), async (req, res, next) => {
  try {
    const org_id = req.user.organization_id;
    const full_name = normalize_text(req.body?.full_name);
    const email = normalize_email(req.body?.email);
    const phone = normalize_phone(req.body?.phone);
    const password = String(req.body?.password || '');

    if (!full_name || !email || !password) {
      return res.status(400).json({ message: 'full_name, email, and password are required' });
    }
    if (password.length < 6) {
      return res.status(400).json({ message: 'password must be at least 6 characters' });
    }

    const [org_row] = await query(`SELECT max_employees FROM t_organizations WHERE id = ? LIMIT 1`, [org_id]);
    const [emp_count] = await query(
      `SELECT COUNT(*) AS cnt FROM t_users WHERE organization_id = ? AND role = 'employee'`,
      [org_id]
    );
    if (Number(emp_count.cnt) >= Number(org_row.max_employees)) {
      return res.status(400).json({ message: 'max_employees limit reached for your organization' });
    }

    const dup_email = await query(`SELECT id FROM t_users WHERE email = ? LIMIT 1`, [email]);
    if (dup_email.length > 0) {
      return res.status(409).json({ message: 'email already exists' });
    }

    const password_hash = await bcrypt.hash(password, 10);
    const result = await query(
      `INSERT INTO t_users (organization_id, full_name, email, phone, password_hash, role, is_active)
       VALUES (?, ?, ?, ?, ?, 'employee', 1)`,
      [org_id, full_name, email, phone, password_hash]
    );

    const created = await query(
      `SELECT id, organization_id, full_name, email, phone, role, is_active, created_at
       FROM t_users WHERE id = ? LIMIT 1`,
      [result.insertId]
    );
    res.status(201).json({ user: created[0] });
  } catch (err) {
    next(err);
  }
});

router.patch('/users/:user_id', require_roles('owner'), async (req, res, next) => {
  try {
    const org_id = req.user.organization_id;
    const user_id = Number(req.params.user_id);

    const rows = await query(
      `SELECT * FROM t_users WHERE id = ? AND organization_id = ? LIMIT 1`,
      [user_id, org_id]
    );
    if (rows.length === 0) {
      return res.status(404).json({ message: 'user not found' });
    }

    const current = rows[0];
    if (current.role !== 'employee') {
      return res.status(403).json({ message: 'owners can only manage employee accounts' });
    }

    const full_name = req.body?.full_name !== undefined ? normalize_text(req.body.full_name) : current.full_name;
    const phone = req.body?.phone !== undefined ? normalize_phone(req.body.phone) : current.phone;
    const is_active =
      req.body?.is_active !== undefined ? (req.body.is_active ? 1 : 0) : current.is_active;

    if (!full_name) {
      return res.status(400).json({ message: 'full_name cannot be empty' });
    }

    let password_hash = current.password_hash;
    if (req.body?.password) {
      const next_password = String(req.body.password);
      if (next_password.length < 6) {
        return res.status(400).json({ message: 'password must be at least 6 characters' });
      }
      password_hash = await bcrypt.hash(next_password, 10);
    }

    await query(
      `UPDATE t_users
       SET full_name = ?, phone = ?, is_active = ?, password_hash = ?
       WHERE id = ? AND organization_id = ?`,
      [full_name, phone, is_active, password_hash, user_id, org_id]
    );

    const updated = await query(
      `SELECT id, organization_id, full_name, email, phone, role, is_active, created_at, updated_at
       FROM t_users WHERE id = ? LIMIT 1`,
      [user_id]
    );
    res.json({ user: updated[0] });
  } catch (err) {
    next(err);
  }
});

export default router;
