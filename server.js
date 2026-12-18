const express = require('express');
const cors = require('cors');
require('dotenv').config();

const path = require('path');
const db = require('./config/db');

// Route imports
const authRoutes = require('./routes/authRoutes');
const publikasiRoutes = require('./routes/publikasiRoutes');
const galeriRoutes = require('./routes/galeriRoutes');
const bookingRoutes = require('./routes/bookingRoutes');
const adminUserRoutes = require('./routes/adminUserRoutes');
const anggotaRoutes = require('./routes/anggotaRoutes');
const absensiRoutes = require('./routes/absensiRoutes');
const prestasiRoutes = require('./routes/prestasiRoutes');

const app = express();
const PORT = process.env.PORT || 5000;

app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

app.disable('x-powered-by');
app.set('trust proxy', 1);

// Security HTTP Headers
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  next();
});

// Global Middlewares
app.use(cors());
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));

// Friendly URL Routing for Frontend Views
app.get(['/', '/index.html'], (req, res) => res.render('pages/index'));
app.get(['/profil', '/profil.html'], (req, res) => res.render('pages/profil'));
app.get(['/publikasi', '/publikasi.html'], (req, res) => res.render('pages/publikasi'));
app.get(['/prestasi', '/prestasi.html'], (req, res) => res.render('pages/prestasi'));
app.get(['/publikasi/detail/:id', '/detail-publikasi.html'], (req, res) => res.render('pages/detail-publikasi'));
app.get(['/booking', '/booking.html'], (req, res) => res.render('pages/booking'));

// Serve static assets (css, js, images) from public folder
app.use(express.static(path.join(__dirname, 'public')));

// Friendly URL Routing for Admin Dashboard
app.get('/admin/login', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'admin', 'login.html'));
});

app.get('/admin/dashboard', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'admin', 'dashboard.html'));
});

// Test database connection at startup
(async () => {
  try {
    const connection = await db.getConnection();
    console.log('Successfully connected to the MySQL database (db_hiqma).');
    connection.release();
  } catch (error) {
    console.error('Critical Error: Could not connect to the database.');
    console.error(error.message);
  }
})();

// API Routes
app.use('/api/auth', authRoutes);
app.use('/api/publikasi', publikasiRoutes);
app.use('/api/galeri', galeriRoutes);
app.use('/api/booking', bookingRoutes);
app.use('/api/admin-users', adminUserRoutes);
app.use('/api/anggota', anggotaRoutes);
app.use('/api/absensi', absensiRoutes);
app.use('/api/prestasi', prestasiRoutes)

// Base API Route
app.get('/api', (req, res) => {
  res.json({
    status: 'success',
    message: 'Welcome to the official UKM HIQMA UIN Jakarta API Portal',
    version: '1.0.0'
  });
});

// Centralized error handler middleware
app.use((err, req, res, next) => {
  console.error(err.stack || err.message);
  const status = err.status || 500;
  const isProd = process.env.NODE_ENV === 'production' || Boolean(process.env.VERCEL);
  const message =
    status >= 500 && isProd
      ? 'Terjadi kesalahan pada server.'
      : err.message || 'Something went wrong on the server!';

  res.status(status).json({
    status: 'error',
    message
  });
});

// Run server if run directly (local development)
if (process.env.NODE_ENV !== 'production' || !process.env.VERCEL) {
  app.listen(PORT, () => {
    console.log(`Server is running in ${process.env.NODE_ENV || 'development'} mode on port ${PORT}`);
  });
}

// Export for Vercel Serverless
module.exports = app;
