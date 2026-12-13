export function require_roles(...allowed_roles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ message: 'unauthorized' });
    }
    if (!allowed_roles.includes(req.user.role)) {
      return res.status(403).json({ message: 'forbidden for your role' });
    }
    next();
  };
}
