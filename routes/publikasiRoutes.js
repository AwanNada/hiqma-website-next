const express = require('express');
const router = express.Router();
const multer = require('multer');
const authMiddleware = require('../middleware/authMiddleware');
const publikasiController = require('../controllers/publikasiController');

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

router.get('/', publikasiController.getPublished);

router.get('/admin', authMiddleware, publikasiController.getAll);
router.post('/admin', authMiddleware, upload.single('thumbnail'), publikasiController.create);
router.put('/admin/:id', authMiddleware, upload.single('thumbnail'), publikasiController.update);
router.delete('/admin/:id', authMiddleware, publikasiController.delete);

router.get('/:id', publikasiController.getById);

module.exports = router;
