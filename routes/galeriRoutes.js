const express = require('express');
const router = express.Router();
const multer = require('multer');
const authMiddleware = require('../middleware/authMiddleware');
const { requireRole } = require('../middleware/roleMiddleware');
const galeriController = require('../controllers/galeriController');

const fileFilter = (req, file, cb) => {
  const filetypes = /jpeg|jpg|png|gif|webp/;
  const mimetype = filetypes.test(file.mimetype);
  const extname = filetypes.test(
    require('path').extname(file.originalname).toLowerCase()
  );

  if (mimetype && extname) {
    return cb(null, true);
  }

  cb(new Error('Only image files (jpg, jpeg, png, gif, webp) are allowed!'));
};

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 4 * 1024 * 1024 },
  fileFilter
});

router.get('/', galeriController.getGaleri);
router.post('/admin', authMiddleware, requireRole('super_admin', 'humas'), upload.single('file'), galeriController.createGaleri);
router.delete('/admin/:id', authMiddleware, requireRole('super_admin', 'humas'), galeriController.deleteGaleri);

module.exports = router;