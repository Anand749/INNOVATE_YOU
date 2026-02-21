const express = require('express');
const router = express.Router();
const { auth } = require('../middleware/auth');
const { requireAdmin } = require('../middleware/roles');
const ctrl = require('../controllers/uploadController');

// Public: profile photo upload (no auth — used during registration before JWT exists)
router.post('/profile', ctrl.uploadMiddleware, ctrl.uploadProfile);

// Upload image file → Cloudinary (multipart form, field name: "photo")
router.post('/file', auth, ctrl.uploadMiddleware, ctrl.uploadFile);

// Upload base64 image → Cloudinary
router.post('/base64', auth, ctrl.uploadBase64);

// Delete image from Cloudinary (admin only)
router.delete('/image', auth, requireAdmin, ctrl.deleteImage);

module.exports = router;
