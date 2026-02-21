/**
 * Role-based access control middleware.
 * Usage: requireRole('admin'), requireRole('admin','officer')
 */
const requireRole = (...roles) => (req, res, next) => {
    // Check citizen-level roles first
    if (roles.includes(req.user?.role)) return next();

    // Check admin-level roles via req.admin
    if (req.admin && roles.includes(req.admin.role)) return next();

    // Super-admin bypass
    if (req.user?.role === 'super-admin') return next();

    return res.status(403).json({ code: 'FORBIDDEN', message: 'Insufficient permissions' });
};

const requireAdmin = requireRole('admin', 'officer');
const requireSuperAdmin = (req, res, next) => {
    if (req.user?.role === 'super-admin') return next();
    return res.status(403).json({ code: 'FORBIDDEN', message: 'Super-admin access required' });
};

module.exports = { requireRole, requireAdmin, requireSuperAdmin };
