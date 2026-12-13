import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { query } from '../../config/db.js';
import { env } from '../../config/env.js';
import { normalize_email } from '../../utils/sanitize.js';
import { authenticate } from '../../middleware/auth.js';

const router = Router();

router.post('/login', async (req, res, next) => {
  try {
    const email = normalize_email(req.body?.email);
    const password = String(req.body?.password ?? '');

    if (!email || !password) {
      return res.status(400).json({ message: 'email and password are required' });
    }

    const rows = await query(
      `SELECT
         u.id,
         u.organization_id,
         u.full_name,
         u.email,
         u.phone,
         u.password_hash,
         u.role,
         u.is_active,
         o.name AS org_name,
         o.slug AS org_slug,
         o.currency_code,
         o.currency_symbol,
         o.status AS org_status
       FROM t_users u
       LEFT JOIN t_organizations o ON o.id = u.organization_id
       WHERE u.email = ?
       LIMIT 1`,
      [email]
    );

    if (rows.length === 0) {
      return res.status(401).json({ message: 'invalid email or password' });
    }

    const user = rows[0];
    const password_ok = await bcrypt.compare(password, user.password_hash);
    if (!password_ok) {
      return res.status(401).json({ message: 'invalid email or password' });
    }

    if (!user.is_active) {
      return res.status(403).json({ message: 'your user account is disabled' });
    }

    if (user.role !== 'super_admin' && user.org_status !== 'active') {
      return res.status(403).json({ message: 'your organization is suspended' });
    }

    const token = jwt.sign(
      {
        user_id: user.id,
        organization_id: user.organization_id,
        role: user.role,
      },
      env.jwt.secret,
      { expiresIn: env.jwt.expires_in }
    );

    res.json({
      token,
      user: {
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
      },
    });
  } catch (err) {
    next(err);
  }
});

router.get('/me', authenticate, (req, res) => {
  res.json({ user: req.user });
});

export default router;
