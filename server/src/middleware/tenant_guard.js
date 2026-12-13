export function require_tenant(req, res, next) {
  if (!req.user || !req.user.organization_id) {
    return res.status(403).json({ message: 'organization scope is required' });
  }
  next();
}
