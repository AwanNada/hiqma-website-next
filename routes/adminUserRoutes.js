const express = require('express');
const router = express.Router();
const authMiddleware = require('../middleware/authMiddleware');
const { requireRole } = require('../middleware/roleMiddleware');
const adminUserController = require('../controllers/adminUserController');

router.use(authMiddleware, requireRole('super_admin'));

router.get('/', adminUserController.listUsers);
router.post('/', adminUserController.createUser);
router.patch('/:id/password', adminUserController.resetPassword);
router.delete('/:id', adminUserController.deleteUser);

module.exports = router;
