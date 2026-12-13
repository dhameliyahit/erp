import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { pool, query } from '../../config/db.js';
import { authenticate } from '../../middleware/auth.js';
import { require_roles } from '../../middleware/role_guard.js';
import {
  normalize_code,
  normalize_email,
  normalize_phone,
  normalize_slug,
  normalize_text,
} from '../../utils/sanitize.js';

const router = Router();

router.use(authenticate, require_roles('super_admin'));

router.get('/overview', async (_req, res, next) => {
  try {
    const [org_stats] = await query(
      `SELECT
         COUNT(*) AS total_organizations,
         SUM(CASE WHEN status = 'active' THEN 1 ELSE 0 END) AS active_organizations,
         SUM(CASE WHEN status = 'suspended' THEN 1 ELSE 0 END) AS suspended_organizations
       FROM t_organizations`
    );

    const [user_stats] = await query(
      `SELECT
         SUM(CASE WHEN role = 'owner' THEN 1 ELSE 0 END) AS total_owners,
         SUM(CASE WHEN role = 'employee' THEN 1 ELSE 0 END) AS total_employees,
         SUM(CASE WHEN role IN ('owner', 'employee') AND is_active = 1 THEN 1 ELSE 0 END) AS active_org_users
       FROM t_users`
    );

    res.json({
      total_organizations: Number(org_stats.total_organizations || 0),
      active_organizations: Number(org_stats.active_organizations || 0),
      suspended_organizations: Number(org_stats.suspended_organizations || 0),
      total_owners: Number(user_stats.total_owners || 0),
      total_employees: Number(user_stats.total_employees || 0),
      active_org_users: Number(user_stats.active_org_users || 0),
    });
  } catch (err) {
    next(err);
  }
});

router.get('/organizations', async (req, res, next) => {
  try {
    const search = normalize_text(req.query.search);
    const status = normalize_code(req.query.status);

    const conditions = [];
    const params = [];

    if (search) {
      conditions.push('(o.name LIKE ? OR o.slug LIKE ? OR o.email LIKE ? OR o.phone LIKE ?)');
      const like_val = `%${search}%`;
      params.push(like_val, like_val, like_val, like_val);
    }

    if (status && ['active', 'suspended'].includes(status)) {
      conditions.push('o.status = ?');
      params.push(status);
    }

    const where_clause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

    const rows = await query(
      `SELECT
         o.*,
         COUNT(u.id) AS total_users,
         SUM(CASE WHEN u.role = 'owner' THEN 1 ELSE 0 END) AS owner_count,
         SUM(CASE WHEN u.role = 'employee' THEN 1 ELSE 0 END) AS employee_count
       FROM t_organizations o
       LEFT JOIN t_users u ON u.organization_id = o.id
       ${where_clause}
       GROUP BY o.id
       ORDER BY o.created_at DESC`,
      params
    );

    res.json({ organizations: rows });
  } catch (err) {
    next(err);
  }
});

router.post('/organizations', async (req, res, next) => {
  const connection = await pool.getConnection();
  try {
    const name = normalize_text(req.body?.name);
    const slug = normalize_slug(req.body?.slug || name);
    const phone = normalize_phone(req.body?.phone);
    const email = normalize_email(req.body?.email);
    const address = normalize_text(req.body?.address);
    const currency_code = normalize_code(req.body?.currency_code) || 'inr';
    const currency_symbol = String(req.body?.currency_symbol || '₹').trim() || '₹';
    const max_employees = Math.max(1, Number(req.body?.max_employees || 10));

    const owner_full_name = normalize_text(req.body?.owner_full_name);
    const owner_email = normalize_email(req.body?.owner_email);
    const owner_phone = normalize_phone(req.body?.owner_phone);
    const owner_password = String(req.body?.owner_password || '');

    if (!name || !slug) {
      return res.status(400).json({ message: 'organization name is required' });
    }

    await connection.beginTransaction();

    const [dup_orgs] = await connection.execute(
      `SELECT id FROM t_organizations WHERE slug = ? LIMIT 1`,
      [slug]
    );
    if (dup_orgs.length > 0) {
      await connection.rollback();
      return res.status(409).json({ message: 'organization slug already exists' });
    }

    const [org_result] = await connection.execute(
      `INSERT INTO t_organizations
         (name, slug, phone, email, address, currency_code, currency_symbol, max_employees, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'active')`,
      [name, slug, phone, email, address, currency_code, currency_symbol, max_employees]
    );

    const org_id = org_result.insertId;

    if (owner_email && owner_password) {
      if (!owner_full_name) {
        await connection.rollback();
        return res.status(400).json({ message: 'owner_full_name is required when creating initial owner' });
      }
      if (owner_password.length < 6) {
        await connection.rollback();
        return res.status(400).json({ message: 'owner_password must be at least 6 characters' });
      }

      const [dup_users] = await connection.execute(
        `SELECT id FROM t_users WHERE email = ? LIMIT 1`,
        [owner_email]
      );
      if (dup_users.length > 0) {
        await connection.rollback();
        return res.status(409).json({ message: 'owner email already exists' });
      }

      const password_hash = await bcrypt.hash(owner_password, 10);
      await connection.execute(
        `INSERT INTO t_users (organization_id, full_name, email, phone, password_hash, role, is_active)
         VALUES (?, ?, ?, ?, ?, 'owner', 1)`,
        [org_id, owner_full_name, owner_email, owner_phone, password_hash]
      );
    }

    await connection.commit();

    const [created_rows] = await connection.execute(
      `SELECT * FROM t_organizations WHERE id = ? LIMIT 1`,
      [org_id]
    );
    res.status(201).json({ organization: created_rows[0] });
  } catch (err) {
    await connection.rollback();
    next(err);
  } finally {
    connection.release();
  }
});

router.patch('/organizations/:id', async (req, res, next) => {
  try {
    const org_id = Number(req.params.id);
    const existing = await query(`SELECT * FROM t_organizations WHERE id = ? LIMIT 1`, [org_id]);
    if (existing.length === 0) {
      return res.status(404).json({ message: 'organization not found' });
    }

    const current = existing[0];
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
    const max_employees =
      req.body?.max_employees !== undefined
        ? Math.max(1, Number(req.body.max_employees))
        : current.max_employees;
    const status = req.body?.status !== undefined ? normalize_code(req.body.status) : current.status;

    if (!name) {
      return res.status(400).json({ message: 'organization name cannot be empty' });
    }
    if (!['active', 'suspended'].includes(status)) {
      return res.status(400).json({ message: 'invalid status' });
    }

    await query(
      `UPDATE t_organizations
       SET name = ?, phone = ?, email = ?, address = ?,
           currency_code = ?, currency_symbol = ?,
           max_employees = ?, status = ?
       WHERE id = ?`,
      [name, phone, email, address, currency_code, currency_symbol, max_employees, status, org_id]
    );

    const updated = await query(`SELECT * FROM t_organizations WHERE id = ? LIMIT 1`, [org_id]);
    res.json({ organization: updated[0] });
  } catch (err) {
    next(err);
  }
});

router.get('/organizations/:org_id/users', async (req, res, next) => {
  try {
    const org_id = Number(req.params.org_id);
    const orgs = await query(`SELECT id, name, slug, max_employees, status FROM t_organizations WHERE id = ? LIMIT 1`, [
      org_id,
    ]);
    if (orgs.length === 0) {
      return res.status(404).json({ message: 'organization not found' });
    }

    const users = await query(
      `SELECT id, organization_id, full_name, email, phone, role, is_active, created_at, updated_at
       FROM t_users
       WHERE organization_id = ?
       ORDER BY FIELD(role, 'owner', 'employee'), created_at DESC`,
      [org_id]
    );

    res.json({ organization: orgs[0], users });
  } catch (err) {
    next(err);
  }
});

router.post('/organizations/:org_id/users', async (req, res, next) => {
  try {
    const org_id = Number(req.params.org_id);
    const orgs = await query(`SELECT id, max_employees FROM t_organizations WHERE id = ? LIMIT 1`, [org_id]);
    if (orgs.length === 0) {
      return res.status(404).json({ message: 'organization not found' });
    }

    const full_name = normalize_text(req.body?.full_name);
    const email = normalize_email(req.body?.email);
    const phone = normalize_phone(req.body?.phone);
    const role = normalize_code(req.body?.role);
    const password = String(req.body?.password || '');

    if (!full_name || !email || !password) {
      return res.status(400).json({ message: 'full_name, email, and password are required' });
    }
    if (password.length < 6) {
      return res.status(400).json({ message: 'password must be at least 6 characters' });
    }
    if (!['owner', 'employee'].includes(role)) {
      return res.status(400).json({ message: 'role must be owner or employee' });
    }

    if (role === 'employee') {
      const [emp_count_row] = await query(
        `SELECT COUNT(*) AS cnt FROM t_users WHERE organization_id = ? AND role = 'employee'`,
        [org_id]
      );
      if (Number(emp_count_row.cnt) >= Number(orgs[0].max_employees)) {
        return res.status(400).json({ message: 'max_employees limit reached for this organization' });
      }
    }

    const existing_email = await query(`SELECT id FROM t_users WHERE email = ? LIMIT 1`, [email]);
    if (existing_email.length > 0) {
      return res.status(409).json({ message: 'email already exists' });
    }

    const password_hash = await bcrypt.hash(password, 10);
    const result = await query(
      `INSERT INTO t_users (organization_id, full_name, email, phone, password_hash, role, is_active)
       VALUES (?, ?, ?, ?, ?, ?, 1)`,
      [org_id, full_name, email, phone, password_hash, role]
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

router.patch('/organizations/:org_id/users/:user_id', async (req, res, next) => {
  try {
    const org_id = Number(req.params.org_id);
    const user_id = Number(req.params.user_id);

    const rows = await query(
      `SELECT * FROM t_users WHERE id = ? AND organization_id = ? LIMIT 1`,
      [user_id, org_id]
    );
    if (rows.length === 0) {
      return res.status(404).json({ message: 'user not found in organization' });
    }

    const current = rows[0];
    const full_name = req.body?.full_name !== undefined ? normalize_text(req.body.full_name) : current.full_name;
    const phone = req.body?.phone !== undefined ? normalize_phone(req.body.phone) : current.phone;
    const role = req.body?.role !== undefined ? normalize_code(req.body.role) : current.role;
    const is_active =
      req.body?.is_active !== undefined ? (req.body.is_active ? 1 : 0) : current.is_active;

    if (!full_name) {
      return res.status(400).json({ message: 'full_name cannot be empty' });
    }
    if (!['owner', 'employee'].includes(role)) {
      return res.status(400).json({ message: 'role must be owner or employee' });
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
       SET full_name = ?, phone = ?, role = ?, is_active = ?, password_hash = ?
       WHERE id = ? AND organization_id = ?`,
      [full_name, phone, role, is_active, password_hash, user_id, org_id]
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
