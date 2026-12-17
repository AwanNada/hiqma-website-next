const express = require('express');
const router = express.Router();
const authMiddleware = require('../middleware/authMiddleware');
const { requireRole } = require('../middleware/roleMiddleware');
const absensiController = require('../controllers/absensiController');

const EDUCATION_ROLES = ['super_admin', 'dpk', 'pmb', 'divisi'];

router.use(authMiddleware, requireRole(...EDUCATION_ROLES));

router.get('/pertemuan', absensiController.listPertemuan);
router.post('/pertemuan', absensiController.createPertemuan);
router.get('/pertemuan/:id', absensiController.getPertemuanDetail);
router.put('/pertemuan/:id/kehadiran', absensiController.saveKehadiran);
router.delete('/pertemuan/:id', absensiController.deletePertemuan);

router.get('/rekap', absensiController.getRekap);
router.get('/rekap/export', absensiController.exportRekapCsv);

module.exports = router;
