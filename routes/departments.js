const express = require('express');
const router = express.Router();
const { auth } = require('../middleware/auth');
const { requireSuperAdmin } = require('../middleware/roles');
const ctrl = require('../controllers/departmentController');

router.get('/', ctrl.list);
router.post('/', auth, requireSuperAdmin, ctrl.create);

module.exports = router;
