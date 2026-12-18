const express = require('express');
const path = require('path');
const multer = require('multer');
const router = express.Router();
const authMiddleware = require('../middleware/authMiddleware');
const { requireRole } = require('../middleware/roleMiddleware');
const prestasiController = require('../controllers/prestasiController');

const fileFilter = (req, file, cb) => {
  const filetypes = /jpeg|jpg|png|gif|webp/;
  const mimetype = filetypes.test(file.mimetype);
  const extname = filetypes.test(path.extname(file.originalname || '').toLowerCase());
  if (mimetype && extname) {
    return cb(null, true);
  }
  return cb(new Error('Hanya file gambar (jpg, jpeg, png, gif, webp) yang diperbolehkan.'));
};

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 4 * 1024 * 1024 },
  fileFilter
});

const PRESTASI_ADMIN_ROLES = ['super_admin', 'humas', 'pmb'];

// Public endpoints
router.get('/', prestasiController.getPublicPrestasi);
router.get('/featured', prestasiController.getFeaturedPrestasi);

// Admin endpoints
router.get('/admin', authMiddleware, requireRole(...PRESTASI_ADMIN_ROLES), prestasiController.listAdminPrestasi);
router.patch('/admin/beranda-mode', authMiddleware, requireRole(...PRESTASI_ADMIN_ROLES), prestasiController.updateBerandaMode);
router.post('/admin', authMiddleware, requireRole(...PRESTASI_ADMIN_ROLES), upload.single('foto'), prestasiController.createPrestasi);
router.put('/admin/:id', authMiddleware, requireRole(...PRESTASI_ADMIN_ROLES), upload.single('foto'), prestasiController.updatePrestasi);
router.patch('/admin/:id/featured', authMiddleware, requireRole(...PRESTASI_ADMIN_ROLES), prestasiController.toggleFeaturedPrestasi);
router.delete('/admin/:id', authMiddleware, requireRole(...PRESTASI_ADMIN_ROLES), prestasiController.deletePrestasi);

module.exports = router;