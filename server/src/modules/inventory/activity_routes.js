import { Router } from 'express';
import { query } from '../../config/db.js';
import { authenticate } from '../../middleware/auth.js';
import { require_roles } from '../../middleware/role_guard.js';
import { require_tenant } from '../../middleware/tenant_guard.js';
import { sanitize_activity_row } from '../../utils/audit_log.js';
import { normalize_code, normalize_text } from '../../utils/sanitize.js';

const router = Router();

router.use(authenticate, require_tenant, require_roles('owner', 'employee'));

router.get('/', async (req, res, next) => {
  try {
    const org_id = req.user.organization_id;
    const entity_type = normalize_code(req.query.entity_type);
    const entity_id = req.query.entity_id ? Number(req.query.entity_id) : null;
    const action = normalize_code(req.query.action);
    const search = normalize_text(req.query.search);
    const limit = Math.min(250, Math.max(10, Number(req.query.limit || 100)));

    const conditions = ['a.organization_id = ?'];
    const params = [org_id];

    if (entity_type) {
      conditions.push('a.entity_type = ?');
      params.push(entity_type);
    }
    if (entity_id) {
      conditions.push('a.entity_id = ?');
      params.push(entity_id);
    }
    if (action) {
      conditions.push('a.action = ?');
      params.push(action);
    }
    if (search) {
      conditions.push('(a.entity_label LIKE ? OR a.note LIKE ? OR u.full_name LIKE ?)');
      const like_val = `%${search}%`;
      params.push(like_val, like_val, like_val);
    }

    const rows = await query(
      `SELECT
         a.*,
         u.full_name AS performed_by_name,
         u.role AS performed_by_role
       FROM t_activity_logs a
       LEFT JOIN t_users u ON u.id = a.performed_by_user_id
       WHERE ${conditions.join(' AND ')}
       ORDER BY a.created_at DESC, a.id DESC
       LIMIT ${limit}`,
      params
    );

    res.json({
      logs: rows.map((row) => sanitize_activity_row(row, req.user.role)),
    });
  } catch (err) {
    next(err);
  }
});

export default router;
