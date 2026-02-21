const express = require('express');
const router = express.Router();
const { auth, optionalAuth } = require('../middleware/auth');
const { requireAdmin } = require('../middleware/roles');
const { validate } = require('../middleware/validate');
const ctrl = require('../controllers/complaintController');

router.post('/', auth, ctrl.createValidation, validate, ctrl.create);
router.get('/my', auth, ctrl.myComplaints);
router.get('/', optionalAuth, ctrl.list);
router.get('/:id', optionalAuth, ctrl.getOne);
router.post('/:id/upvote', auth, ctrl.upvote);
router.post('/:id/comment', auth, ctrl.comment);
router.patch('/:id/status', auth, requireAdmin, ctrl.updateStatus);
router.post('/:id/validate', auth, ctrl.validate);

module.exports = router;
