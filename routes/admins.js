const express = require('express');
const router = express.Router();
const { auth } = require('../middleware/auth');
const { requireSuperAdmin, requireAdmin } = require('../middleware/roles');
const ctrl = require('../controllers/adminController');

// ── Department Management (Super-Admin only) ───────────────────────────────────
router.post('/departments', auth, requireSuperAdmin, ctrl.createDepartment);

// ── Admin Creation (Super-Admin only) ─────────────────────────────────────────
router.post('/', auth, requireSuperAdmin, ctrl.createAdmin);
router.get('/', auth, requireAdmin, ctrl.getAdmins);

// ── Officer Creation (Dept Admin OR Super-Admin) ───────────────────────────────
router.post('/officers', auth, requireAdmin, ctrl.createOfficer);
router.get('/departments/:departmentId/officers', auth, requireAdmin, ctrl.getDeptOfficers);

// ── Complaint Management ───────────────────────────────────────────────────────
router.get('/me/complaints', auth, requireAdmin, ctrl.myComplaints);
router.post('/:id/assign', auth, requireAdmin, ctrl.assign);

module.exports = router;
