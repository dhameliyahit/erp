import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { query } from '../config/db.js';

export async function authenticate(req, res, next) {
  try {
    const auth_header = req.headers.authorization || '';
    const token = auth_header.startsWith('Bearer ') ? auth_header.slice(7).trim() : '';

    if (!token) {
      return res.status(401).json({ message: 'authentication token is required' });
    }

    const payload = jwt.verify(token, env.jwt.secret);
    const rows = await query(
      `SELECT
         u.id,
         u.organization_id,
         u.full_name,
         u.email,
         u.phone,
         u.role,
         u.is_active,
         o.name AS org_name,
         o.slug AS org_slug,
         o.currency_code,
         o.currency_symbol,
         o.status AS org_status
       FROM t_users u
       LEFT JOIN t_organizations o ON o.id = u.organization_id
       WHERE u.id = ?
       LIMIT 1`,
      [payload.user_id]
    );

    if (rows.length === 0) {
      return res.status(401).json({ message: 'user account not found' });
    }

    const user = rows[0];
    if (!user.is_active) {
      return res.status(403).json({ message: 'your user account is disabled' });
    }

    if (user.role !== 'super_admin' && user.org_status !== 'active') {
      return res.status(403).json({ message: 'organization is suspended' });
    }

    req.user = {
      id: user.id,
      organization_id: user.organization_id,
      full_name: user.full_name,
      email: user.email,
      phone: user.phone,
      role: user.role,
      organization: user.organization_id
        ? {
            id: user.organization_id,
            name: user.org_name,
            slug: user.org_slug,
            currency_code: user.currency_code,
            currency_symbol: user.currency_symbol,
            status: user.org_status,
          }
        : null,
    };

    next();
  } catch (err) {
    if (err.name === 'JsonWebTokenError' || err.name === 'TokenExpiredError') {
      return res.status(401).json({ message: 'invalid or expired token' });
    }
    next(err);
  }
}
