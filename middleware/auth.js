const jwt = require('jsonwebtoken');
const User = require('../models/User');
const Administrator = require('../models/Administrator');

const auth = async (req, res, next) => {
    try {
        const header = req.headers.authorization;
        if (!header || !header.startsWith('Bearer ')) {
            return res.status(401).json({ code: 'UNAUTHORIZED', message: 'No token provided' });
        }
        const token = header.split(' ')[1];
        const decoded = jwt.verify(token, process.env.JWT_SECRET);

        const user = await User.findById(decoded.userId).select('-passwordHash -aadharEncrypted');
        if (!user) return res.status(401).json({ code: 'UNAUTHORIZED', message: 'User not found' });

        req.user = user;

        // Attach admin record if exists
        const admin = await Administrator.findOne({ userId: user._id });
        if (admin) req.admin = admin;

        next();
    } catch (err) {
        return res.status(401).json({ code: 'UNAUTHORIZED', message: 'Invalid or expired token' });
    }
};

// Optional auth (for public routes that still benefit from user context)
const optionalAuth = async (req, res, next) => {
    try {
        const header = req.headers.authorization;
        if (!header || !header.startsWith('Bearer ')) return next();
        const token = header.split(' ')[1];
        const decoded = jwt.verify(token, process.env.JWT_SECRET);
        const user = await User.findById(decoded.userId).select('-passwordHash -aadharEncrypted');
        if (user) {
            req.user = user;
            const admin = await Administrator.findOne({ userId: user._id });
            if (admin) req.admin = admin;
        }
    } catch (_) { /* ignore */ }
    next();
};

module.exports = { auth, optionalAuth };
