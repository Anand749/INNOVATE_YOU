const express = require('express');
const router = express.Router();
const { authLimiter } = require('../middleware/rateLimiter');
const { auth } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const ctrl = require('../controllers/authController');

router.post('/register', authLimiter, ctrl.registerValidation, validate, ctrl.register);
router.post('/login', authLimiter, ctrl.loginValidation, validate, ctrl.login);
router.post('/refresh', ctrl.refresh);
router.get('/me', auth, ctrl.getMe);

module.exports = router;
