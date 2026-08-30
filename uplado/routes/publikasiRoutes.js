const express = require('express');
const router = express.Router();
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const authMiddleware = require('../middleware/authMiddleware');
const publikasiController = require('../controllers/publikasiController');

// Ensure upload directory exists
const uploadDir = path.join(__dirname, '..', 'public', 'uploads');
try {
  if (!fs.existsSync(uploadDir)) {
    fs.mkdirSync(uploadDir, { recursive: true });
  }
} catch (err) {
  console.warn('Warning: Could not create upload directory (normal in serverless environments like Vercel):', err.message);
}

// Multer Storage Configuration
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1e9);
    cb(null, 'thumbnail-' + uniqueSuffix + path.extname(file.originalname));
  }
});

// File filter (only allow images)
const fileFilter = (req, file, cb) => {
  const filetypes = /jpeg|jpg|png|gif|webp/;
  const mimetype = filetypes.test(file.mimetype);
  const extname = filetypes.test(path.extname(file.originalname).toLowerCase());

  if (mimetype && extname) {
    return cb(null, true);
  }
  cb(new Error('Only image files (jpg, jpeg, png, gif, webp) are allowed!'));
};

const upload = multer({
  storage: storage,
  limits: { fileSize: 5 * 1024 * 1024 }, // Max 5MB
  fileFilter: fileFilter
});

// Public Endpoints
router.get('/', publikasiController.getPublished);
router.get('/:id', publikasiController.getById);

// Protected Admin Endpoints
router.get('/admin', authMiddleware, publikasiController.getAll);
router.post('/admin', authMiddleware, upload.single('thumbnail'), publikasiController.create);
router.put('/admin/:id', authMiddleware, upload.single('thumbnail'), publikasiController.update);
router.delete('/admin/:id', authMiddleware, publikasiController.delete);

module.exports = router;
