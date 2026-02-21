const jwt = require('jsonwebtoken');
const CryptoJS = require('crypto-js');
const { body } = require('express-validator');
const User = require('../models/User');
const { awardPoints } = require('../utils/points');
const { validate } = require('../middleware/validate');

function signTokens(userId) {
    const token = jwt.sign({ userId }, process.env.JWT_SECRET, {
        expiresIn: process.env.JWT_EXPIRES_IN || '7d'
    });
    const refreshToken = jwt.sign({ userId }, process.env.JWT_REFRESH_SECRET, {
        expiresIn: process.env.JWT_REFRESH_EXPIRES_IN || '30d'
    });
    return { token, refreshToken };
}

// ─── Register ─────────────────────────────────────────────────────────────────
exports.registerValidation = [
    body('firstName').trim().notEmpty().withMessage('First name required'),
    body('lastName').trim().notEmpty().withMessage('Last name required'),
    body('email').isEmail().normalizeEmail().withMessage('Valid email required'),
    body('mobile').trim().notEmpty().withMessage('Mobile required'),
    body('password').isLength({ min: 6 }).withMessage('Password min 6 characters')
];

exports.register = async (req, res, next) => {
    try {
        const {
            firstName, lastName, email, mobile, password,
            addressLine1, addressLine2, city, district, state, taluka,
            gender, aadhar, preferAnonymousDefault, photoUrl
        } = req.body;

        const existing = await User.findOne({ email });
        if (existing) {
            return res.status(409).json({ code: 'CONFLICT', message: 'Email already registered' });
        }

        let aadharEncrypted = null;
        if (aadhar) {
            aadharEncrypted = CryptoJS.AES.encrypt(aadhar, process.env.AADHAR_ENCRYPTION_KEY || 'default-key').toString();
        }

        const user = await User.create({
            firstName, lastName, email, mobile,
            passwordHash: password,
            addressLine1, addressLine2, city, district, state, taluka,
            gender: gender || null,
            aadharEncrypted,
            preferAnonymousDefault: preferAnonymousDefault || false,
            photoUrl: photoUrl || null
        });

        await awardPoints(user._id, 'RAISE_COMPLAINT', { event: 'register' });

        const { token, refreshToken } = signTokens(user._id);
        res.status(201).json({ user: user.toPublic(), token, refreshToken });
    } catch (err) {
        next(err);
    }
};

// ─── Login ────────────────────────────────────────────────────────────────────
exports.loginValidation = [
    body('email').isEmail().normalizeEmail().withMessage('Valid email required'),
    body('password').notEmpty().withMessage('Password required')
];

exports.login = async (req, res, next) => {
    try {
        const { email, password } = req.body;
        const user = await User.findOne({ email });
        if (!user || !(await user.comparePassword(password))) {
            return res.status(401).json({ code: 'UNAUTHORIZED', message: 'Invalid credentials' });
        }
        user.lastSeen = new Date();
        await user.save();
        const { token, refreshToken } = signTokens(user._id);
        res.json({ user: user.toPublic(), token, refreshToken });
    } catch (err) {
        next(err);
    }
};

// ─── Refresh Token ─────────────────────────────────────────────────────────────
exports.refresh = async (req, res, next) => {
    try {
        const { refreshToken } = req.body;
        if (!refreshToken) return res.status(400).json({ code: 'BAD_REQUEST', message: 'Refresh token required' });
        const decoded = jwt.verify(refreshToken, process.env.JWT_REFRESH_SECRET);
        const { token, refreshToken: newRefresh } = signTokens(decoded.userId);
        res.json({ token, refreshToken: newRefresh });
    } catch (err) {
        return res.status(401).json({ code: 'UNAUTHORIZED', message: 'Invalid refresh token' });
    }
};

// ─── Get current user ─────────────────────────────────────────────────────────
exports.getMe = async (req, res) => {
    res.json({ user: req.user.toPublic ? req.user.toPublic() : req.user });
};
