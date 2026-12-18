const express = require("express");
const path = require("path");
const multer = require("multer");
const router = express.Router();
const authMiddleware = require("../middleware/authMiddleware");
const { requireRole } = require("../middleware/roleMiddleware");
const anggotaController = require("../controllers/anggotaController");

const importUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 4 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname || "").toLowerCase();
    if (ext === ".xlsx" || ext === ".csv") {
      return cb(null, true);
    }
    return cb(
      new Error("Hanya file Excel (.xlsx) atau CSV (.csv) yang diperbolehkan."),
    );
  },
});

router.use(authMiddleware);

router.get(
  "/divisi",
  requireRole("super_admin", "dpk", "pmb", "divisi"),
  anggotaController.listDivisi,
);
router.get(
  "/",
  requireRole("super_admin", "dpk", "pmb", "divisi"),
  anggotaController.listAnggota,
);
router.post(
  "/",
  requireRole("super_admin", "dpk", "pmb"),
  anggotaController.createAnggota,
);
router.put(
  "/:id",
  requireRole("super_admin", "dpk", "pmb"),
  anggotaController.updateAnggota,
);
router.patch(
  "/:id/status",
  requireRole("super_admin", "dpk", "pmb"),
  anggotaController.updateStatus,
);
router.post(
  "/import-csv",
  requireRole("super_admin", "dpk", "pmb"),
  anggotaController.importCsv,
);
router.post(
  "/import-file",
  requireRole("super_admin", "dpk", "pmb"),
  importUpload.single("file"),
  anggotaController.importFile,
);

module.exports = router;
