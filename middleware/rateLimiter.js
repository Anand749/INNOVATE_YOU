const rateLimit = require('express-rate-limit');

const isDev = process.env.NODE_ENV !== 'production';

// General API rate limiter
// Dev: 10,000 req / 15 min (effectively unlimited for testing)
// Production: 100 req / 15 min per IP
const generalLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: isDev ? 10000 : 100,
    standardHeaders: true,
    legacyHeaders: false,
    skip: () => isDev, // completely skip in dev mode
    message: { code: 'RATE_LIMITED', message: 'Too many requests. Please try again later.' }
});

// Auth limiter
// Dev: 500 attempts / 15 min
// Production: 20 / 15 min
const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: isDev ? 500 : 20,
    standardHeaders: true,
    legacyHeaders: false,
    skip: () => isDev, // completely skip in dev mode
    message: { code: 'RATE_LIMITED', message: 'Too many auth attempts. Please try again later.' }
});

module.exports = { generalLimiter, authLimiter };

