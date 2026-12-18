const db = require('../config/db');
const { uploadPublicImage, deletePublicImage } = require('../utils/blobStorage');
const {
  ALLOWED_PRESTASI_TINGKAT,
  validateImageBuffer,
  validatePrestasiInput,
  validateBerandaPrestasiMode
} = require('../utils/securityUtils');

async function getBerandaMode(connection) {
  const [rows] = await connection.query(
    "SELECT nilai FROM Tabel_Pengaturan WHERE kunci = 'beranda_prestasi_mode'"
  );
  return rows[0]?.nilai === 'terbaru' ? 'terbaru' : 'unggulan';
}

function computePrestasiStats(rows) {
  const internasional = rows.filter((r) => r.tingkat === 'Internasional').length;
  const nasionalRegional = rows.length - internasional;
  const kategoriSet = new Set(rows.map((r) => String(r.kategori || '').toLowerCase().trim()).filter(Boolean));
  const tahunSet = new Set(rows.map((r) => Number(r.tahun)).filter((y) => !Number.isNaN(y)));

  return {
    total: rows.length,
    internasional,
    nasionalRegional,
    kategoriCount: kategoriSet.size,
    tahunCount: tahunSet.size
  };
}

// 1. Publik: ambil semua prestasi + statistik hero otomatis
exports.getPublicPrestasi = async (req, res, next) => {
  let connection;
  try {
    connection = await db.getConnection();
    const [rows] = await connection.query(
      `SELECT id_prestasi, juara, kategori, event, tahun, tingkat, nama_peraih, foto_url, is_featured
       FROM Tabel_Prestasi
       ORDER BY tahun DESC, (tingkat = 'Internasional') DESC, id_prestasi DESC`
    );

    res.json({
      status: 'success',
      data: rows,
      stats: computePrestasiStats(rows)
    });
  } catch (error) {
    next(error);
  } finally {
    if (connection) connection.release();
  }
};

// 2. Publik: ambil 3 prestasi untuk Beranda sesuai setting ('unggulan' / 'terbaru')
exports.getFeaturedPrestasi = async (req, res, next) => {
  let connection;
  try {
    connection = await db.getConnection();
    const mode = await getBerandaMode(connection);

    let items = [];
    if (mode === 'terbaru') {
      const [rows] = await connection.query(
        `SELECT id_prestasi, juara, kategori, event, tahun, tingkat, nama_peraih, foto_url, is_featured
         FROM Tabel_Prestasi
         ORDER BY tahun DESC, id_prestasi DESC
         LIMIT 3`
      );
      items = rows;
    } else {
      const [featuredRows] = await connection.query(
        `SELECT id_prestasi, juara, kategori, event, tahun, tingkat, nama_peraih, foto_url, is_featured
         FROM Tabel_Prestasi
         WHERE is_featured = TRUE
         ORDER BY tahun DESC, id_prestasi DESC
         LIMIT 3`
      );
      items = featuredRows;

      // Jika yang ditandai unggulan kurang dari 3, lengkapi otomatis dari prestasi terbaru
      if (items.length < 3) {
        const remaining = 3 - items.length;
        const [fallbackRows] = await connection.query(
          `SELECT id_prestasi, juara, kategori, event, tahun, tingkat, nama_peraih, foto_url, is_featured
           FROM Tabel_Prestasi
           WHERE is_featured = FALSE
           ORDER BY tahun DESC, id_prestasi DESC
           LIMIT ?`,
          [remaining]
        );
        items = items.concat(fallbackRows);
      }
    }

    res.json({
      status: 'success',
      mode,
      data: items
    });
  } catch (error) {
    next(error);
  } finally {
    if (connection) connection.release();
  }
};

// 3. Admin: daftar prestasi + filter + mode beranda saat ini
exports.listAdminPrestasi = async (req, res, next) => {
  const { tingkat, tahun, q } = req.query;
  let connection;
  try {
    connection = await db.getConnection();
    const conditions = [];
    const params = [];

    if (tingkat && ALLOWED_PRESTASI_TINGKAT.includes(tingkat)) {
      conditions.push('tingkat = ?');
      params.push(tingkat);
    }
    if (tahun && !Number.isNaN(Number(tahun))) {
      conditions.push('tahun = ?');
      params.push(Number(tahun));
    }
    if (q && String(q).trim() !== '') {
      const like = `%${String(q).trim()}%`;
      conditions.push('(juara LIKE ? OR kategori LIKE ? OR event LIKE ? OR nama_peraih LIKE ?)');
      params.push(like, like, like, like);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const [rows] = await connection.query(
      `SELECT id_prestasi, juara, kategori, event, tahun, tingkat, nama_peraih, foto_url, is_featured, created_at
       FROM Tabel_Prestasi
       ${whereClause}
       ORDER BY tahun DESC, id_prestasi DESC`,
      params
    );

    const mode = await getBerandaMode(connection);
    const [[counts]] = await connection.query(
      'SELECT COUNT(*) AS total_all, SUM(CASE WHEN is_featured = TRUE THEN 1 ELSE 0 END) AS featured_count FROM Tabel_Prestasi'
    );

    res.json({
      status: 'success',
      beranda_mode: mode,
      total_all: Number(counts.total_all) || 0,
      featured_count: Number(counts.featured_count) || 0,
      data: rows
    });
  } catch (error) {
    next(error);
  } finally {
    if (connection) connection.release();
  }
};// 4. Admin: ubah mode highlight Beranda ('unggulan' atau 'terbaru')
exports.updateBerandaMode = async (req, res, next) => {
  const validation = validateBerandaPrestasiMode(req.body?.mode);
  if (!validation.ok) {
    return res.status(400).json({ status: 'error', message: validation.message });
  }

  let connection;
  try {
    connection = await db.getConnection();
    await connection.query(
      `INSERT INTO Tabel_Pengaturan (kunci, nilai) VALUES ('beranda_prestasi_mode', ?)
       ON DUPLICATE KEY UPDATE nilai = VALUES(nilai)`,
      [validation.data.mode]
    );
    res.json({
      status: 'success',
      message: `Mode tampilan Beranda diubah ke "${validation.data.mode}".`,
      data: { mode: validation.data.mode }
    });
  } catch (error) {
    next(error);
  } finally {
    if (connection) connection.release();
  }
};

// 5. Admin: tambah prestasi baru (dengan foto dokumentasi opsional)
exports.createPrestasi = async (req, res, next) => {
  const validation = validatePrestasiInput(req.body);
  if (!validation.ok) {
    return res.status(400).json({ status: 'error', message: validation.message });
  }

  if (req.file && !validateImageBuffer(req.file.buffer)) {
    return res.status(400).json({ status: 'error', message: 'File foto bukan gambar asli yang valid.' });
  }

  const { juara, kategori, event, tahun, tingkat, nama_peraih, is_featured } = validation.data;
  let connection;
  let uploadedUrl = null;
  let saved = false;

  try {
    if (req.file) {
      uploadedUrl = await uploadPublicImage(req.file, 'prestasi');
    }

    connection = await db.getConnection();
    const [result] = await connection.query(
      `INSERT INTO Tabel_Prestasi (juara, kategori, event, tahun, tingkat, nama_peraih, foto_url, is_featured, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [juara, kategori, event, tahun, tingkat, nama_peraih, uploadedUrl, is_featured ? 1 : 0, req.admin.id]
    );
    saved = true;

    res.status(201).json({
      status: 'success',
      message: 'Prestasi berhasil ditambahkan.',
      data: { id_prestasi: result.insertId }
    });
  } catch (error) {
    if (uploadedUrl && !saved) {
      await deletePublicImage(uploadedUrl).catch(() => {});
    }
    next(error);
  } finally {
    if (connection) connection.release();
  }
};

// 6. Admin: edit prestasi (ganti/hapus foto opsional)
exports.updatePrestasi = async (req, res, next) => {
  const prestasiId = Number(req.params.id);
  if (!prestasiId || Number.isNaN(prestasiId)) {
    return res.status(400).json({ status: 'error', message: 'ID prestasi tidak valid.' });
  }

  const validation = validatePrestasiInput(req.body);
  if (!validation.ok) {
    return res.status(400).json({ status: 'error', message: validation.message });
  }

  if (req.file && !validateImageBuffer(req.file.buffer)) {
    return res.status(400).json({ status: 'error', message: 'File foto bukan gambar asli yang valid.' });
  }

  const { juara, kategori, event, tahun, tingkat, nama_peraih, is_featured } = validation.data;
  const removeFoto = String(req.body?.remove_foto || '').toLowerCase() === 'true';

  let connection;
  let uploadedUrl = null;
  let saved = false;

  try {
    connection = await db.getConnection();
    const [existingRows] = await connection.query(
      'SELECT foto_url FROM Tabel_Prestasi WHERE id_prestasi = ?',
      [prestasiId]
    );
    if (existingRows.length === 0) {
      return res.status(404).json({ status: 'error', message: 'Data prestasi tidak ditemukan.' });
    }

    const oldFotoUrl = existingRows[0].foto_url;
    let nextFotoUrl = oldFotoUrl;

    if (req.file) {
      uploadedUrl = await uploadPublicImage(req.file, 'prestasi');
      nextFotoUrl = uploadedUrl;
    } else if (removeFoto) {
      nextFotoUrl = null;
    }

    await connection.query(
      `UPDATE Tabel_Prestasi
       SET juara = ?, kategori = ?, event = ?, tahun = ?, tingkat = ?, nama_peraih = ?, foto_url = ?, is_featured = ?
       WHERE id_prestasi = ?`,
      [juara, kategori, event, tahun, tingkat, nama_peraih, nextFotoUrl, is_featured ? 1 : 0, prestasiId]
    );
    saved = true;

    if (oldFotoUrl && oldFotoUrl !== nextFotoUrl) {
      await deletePublicImage(oldFotoUrl).catch(() => {});
    }

    res.json({ status: 'success', message: 'Data prestasi berhasil diperbarui.' });
  } catch (error) {
    if (uploadedUrl && !saved) {
      await deletePublicImage(uploadedUrl).catch(() => {});
    }
    next(error);
  } finally {
    if (connection) connection.release();
  }
};

// 7. Admin: toggle cepat bintang Unggulan Beranda
exports.toggleFeaturedPrestasi = async (req, res, next) => {
  const prestasiId = Number(req.params.id);
  if (!prestasiId || Number.isNaN(prestasiId)) {
    return res.status(400).json({ status: 'error', message: 'ID prestasi tidak valid.' });
  }

  let connection;
  try {
    connection = await db.getConnection();
    const [rows] = await connection.query(
      'SELECT is_featured FROM Tabel_Prestasi WHERE id_prestasi = ?',
      [prestasiId]
    );
    if (rows.length === 0) {
      return res.status(404).json({ status: 'error', message: 'Data prestasi tidak ditemukan.' });
    }

    const nextFeatured =
      req.body && typeof req.body.is_featured === 'boolean'
        ? req.body.is_featured
        : !Boolean(rows[0].is_featured);

    await connection.query(
      'UPDATE Tabel_Prestasi SET is_featured = ? WHERE id_prestasi = ?',
      [nextFeatured ? 1 : 0, prestasiId]
    );

    res.json({
      status: 'success',
      message: nextFeatured ? 'Ditandai sebagai Unggulan Beranda.' : 'Dihapus dari Unggulan Beranda.',
      data: { is_featured: nextFeatured }
    });
  } catch (error) {
    next(error);
  } finally {
    if (connection) connection.release();
  }
};

// 8. Admin: hapus prestasi + foto terkait di Vercel Blob
exports.deletePrestasi = async (req, res, next) => {
  const prestasiId = Number(req.params.id);
  if (!prestasiId || Number.isNaN(prestasiId)) {
    return res.status(400).json({ status: 'error', message: 'ID prestasi tidak valid.' });
  }

  let connection;
  try {
    connection = await db.getConnection();
    const [rows] = await connection.query(
      'SELECT foto_url FROM Tabel_Prestasi WHERE id_prestasi = ?',
      [prestasiId]
    );
    if (rows.length === 0) {
      return res.status(404).json({ status: 'error', message: 'Data prestasi tidak ditemukan.' });
    }

    const fotoUrl = rows[0].foto_url;
    await connection.query('DELETE FROM Tabel_Prestasi WHERE id_prestasi = ?', [prestasiId]);

    if (fotoUrl) {
      await deletePublicImage(fotoUrl).catch(() => {});
    }

    res.json({ status: 'success', message: 'Data prestasi berhasil dihapus.' });
  } catch (error) {
    next(error);
  } finally {
    if (connection) connection.release();
  }
};