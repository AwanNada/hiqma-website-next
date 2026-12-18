const express = require('express');
const router = express.Router();
const bookingController = require('../controllers/bookingController');
const authMiddleware = require('../middleware/authMiddleware');
const { requireRole } = require('../middleware/roleMiddleware');
const { createRateLimiter } = require('../middleware/rateLimitMiddleware');

const bookingLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 10,
  message: 'Terlalu banyak pengajuan booking dari perangkat ini. Silakan coba lagi nanti.'
});

const BOOKING_ADMIN_ROLES = ['super_admin', 'pmb', 'humas'];

// Public booking request endpoint
router.post('/', bookingLimiter, bookingController.createBooking);

// Admin booking management endpoints
router.get('/admin', authMiddleware, requireRole(...BOOKING_ADMIN_ROLES), bookingController.listBookings);
router.get('/admin/export', authMiddleware, requireRole(...BOOKING_ADMIN_ROLES), bookingController.exportBookingsCsv);
router.patch('/admin/:id', authMiddleware, requireRole(...BOOKING_ADMIN_ROLES), bookingController.updateBookingStatus);
router.delete('/admin/:id', authMiddleware, requireRole(...BOOKING_ADMIN_ROLES), bookingController.deleteBooking);

module.exports = router;