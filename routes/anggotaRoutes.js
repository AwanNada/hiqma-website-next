const express = require('express');
const router = express.Router();
const authMiddleware = require('../middleware/authMiddleware');
const { requireRole } = require('../middleware/roleMiddleware');
const anggotaController = require('../controllers/anggotaController');

router.use(authMiddleware);

router.get('/divisi', requireRole('super_admin', 'dpk', 'pmb', 'divisi'), anggotaController.listDivisi);
router.get('/', requireRole('super_admin', 'dpk', 'pmb', 'divisi'), anggotaController.listAnggota);
router.post('/', requireRole('super_admin', 'dpk', 'pmb'), anggotaController.createAnggota);
router.put('/:id', requireRole('super_admin', 'dpk', 'pmb'), anggotaController.updateAnggota);
router.patch('/:id/status', requireRole('super_admin', 'dpk', 'pmb'), anggotaController.updateStatus);
router.post('/import-csv', requireRole('super_admin', 'dpk', 'pmb'), anggotaController.importCsv);

module.exports = router;
