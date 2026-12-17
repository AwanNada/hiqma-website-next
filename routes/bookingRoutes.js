const express = require('express');
const router = express.Router();
const bookingController = require('../controllers/bookingController');
const { createRateLimiter } = require('../middleware/rateLimitMiddleware');

const bookingLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 10,
  message: 'Terlalu banyak pengajuan booking dari perangkat ini. Silakan coba lagi nanti.'
});

// Public booking request endpoint
router.post('/', bookingLimiter, bookingController.createBooking);

module.exports = router;