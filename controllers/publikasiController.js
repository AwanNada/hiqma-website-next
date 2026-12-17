const db = require('../config/db');

const { uploadPublicImage, deletePublicImage } = require('../utils/blobStorage');
const { validatePublikasiInput, validateImageBuffer } = require('../utils/securityUtils');



// 1. Get published publications (for public website)
exports.getPublished = async (req, res, next) => {
  let connection;
  try {
    connection = await db.getConnection();
    const [rows] = await connection.query(
      'SELECT id_publikasi, judul, isi, tgl_terbit, kategori, thumbnail, created_at FROM Tabel_Publikasi WHERE status = ? ORDER BY tgl_terbit DESC',
      ['Published']
    );
    res.status(200).json({
      status: 'success',
      data: rows
    });
  } catch (error) {
    next(error);
  } finally {
    if (connection) connection.release();
  }
};

// 1.5. Get a single publication by ID (for public detail page)
exports.getById = async (req, res, next) => {
  const { id } = req.params;
  let connection;
  try {
    connection = await db.getConnection();
    const [rows] = await connection.query(
      'SELECT id_publikasi, judul, isi, tgl_terbit, kategori, thumbnail, created_at FROM Tabel_Publikasi WHERE id_publikasi = ? AND status = ?',
      [id, 'Published']
    );

    if (rows.length === 0) {
      return res.status(404).json({
        status: 'error',
        message: 'Artikel tidak ditemukan atau belum diterbitkan'
      });
    }

    res.status(200).json({
      status: 'success',
      data: rows[0]
    });
  } catch (error) {
    next(error);
  } finally {
    if (connection) connection.release();
  }
};

// 2. Get all publications (for admin dashboard)
exports.getAll = async (req, res, next) => {
  let connection;
  try {
    connection = await db.getConnection();
    const [rows] = await connection.query(
      'SELECT id_publikasi, judul, isi, tgl_terbit, kategori, thumbnail, status, created_at FROM Tabel_Publikasi ORDER BY created_at DESC'
    );
    res.status(200).json({
      status: 'success',
      data: rows
    });
  } catch (error) {
    next(error);
  } finally {
    if (connection) connection.release();
  }
};

exports.create = async (req, res, next) => {
  const validation = validatePublikasiInput(req.body);
if (!validation.ok) {
  return res.status(400).json({
    status: 'error',
    message: validation.message
  });
}
if (req.file && !validateImageBuffer(req.file.buffer)) {
  return res.status(400).json({
    status: 'error',
    message: 'File thumbnail bukan gambar asli yang valid.'
  });
}
const { judul, isi, kategori, status } = validation.data;

  let connection;
  let thumbnail = null;
  let saved = false;

  try {
    if (req.file) {
      thumbnail = await uploadPublicImage(req.file, 'publications');
    }

    connection = await db.getConnection();
    const [result] = await connection.query(
      'INSERT INTO Tabel_Publikasi (judul, isi, kategori, thumbnail, status) VALUES (?, ?, ?, ?, ?)',
      [judul, isi, kategori, thumbnail, status || 'Draft']
    );
    saved = true;

    return res.status(201).json({
      status: 'success',
      message: 'Publikasi berhasil dibuat',
      data: {
        id_publikasi: result.insertId,
        judul,
        kategori,
        thumbnail,
        status: status || 'Draft'
      }
    });
  } catch (error) {
    if (thumbnail && !saved) {
      await deletePublicImage(thumbnail).catch((cleanupError) => {
        console.error('Gagal membersihkan thumbnail Blob:', cleanupError);
      });
    }
    return next(error);
  } finally {
    if (connection) connection.release();
  }
};

exports.update = async (req, res, next) => {
  const { id } = req.params;
  const validation = validatePublikasiInput(req.body);
if (!validation.ok) {
  return res.status(400).json({
    status: 'error',
    message: validation.message
  });
}
if (req.file && !validateImageBuffer(req.file.buffer)) {
  return res.status(400).json({
    status: 'error',
    message: 'File thumbnail bukan gambar asli yang valid.'
  });
}
const { judul, isi, kategori, status } = validation.data;

  let connection;
  let newThumbnail = null;
  let saved = false;

  try {
    connection = await db.getConnection();

    const [rows] = await connection.query(
      'SELECT thumbnail FROM Tabel_Publikasi WHERE id_publikasi = ?',
      [id]
    );

    if (rows.length === 0) {
      return res.status(404).json({
        status: 'error',
        message: 'Publikasi tidak ditemukan'
      });
    }

    const oldThumbnail = rows[0].thumbnail;
    const thumbnail = req.file
      ? await uploadPublicImage(req.file, 'publications')
      : oldThumbnail;

    if (req.file) newThumbnail = thumbnail;

    await connection.query(
      'UPDATE Tabel_Publikasi SET judul = ?, isi = ?, kategori = ?, thumbnail = ?, status = ? WHERE id_publikasi = ?',
      [judul, isi, kategori, thumbnail, status, id]
    );
    saved = true;

    let warning;
    if (newThumbnail && oldThumbnail) {
      try {
        await deletePublicImage(oldThumbnail);
      } catch (error) {
        console.error('Gagal menghapus thumbnail Blob lama:', error);
        warning = 'Publikasi tersimpan, tetapi gambar lama gagal dihapus.';
      }
    }

    return res.status(200).json({
      status: 'success',
      message: 'Publikasi berhasil diperbarui',
      ...(warning && { warning }),
      data: { id_publikasi: id, judul, kategori, thumbnail, status }
    });
  } catch (error) {
    if (newThumbnail && !saved) {
      await deletePublicImage(newThumbnail).catch((cleanupError) => {
        console.error('Gagal membersihkan thumbnail Blob baru:', cleanupError);
      });
    }
    return next(error);
  } finally {
    if (connection) connection.release();
  }
};

exports.delete = async (req, res, next) => {
  const { id } = req.params;
  let connection;

  try {
    connection = await db.getConnection();

    const [rows] = await connection.query(
      'SELECT thumbnail FROM Tabel_Publikasi WHERE id_publikasi = ?',
      [id]
    );

    if (rows.length === 0) {
      return res.status(404).json({
        status: 'error',
        message: 'Publikasi tidak ditemukan'
      });
    }

    await connection.query(
      'DELETE FROM Tabel_Publikasi WHERE id_publikasi = ?',
      [id]
    );

    let warning;
    if (rows[0].thumbnail) {
      try {
        await deletePublicImage(rows[0].thumbnail);
      } catch (error) {
        console.error('Gagal menghapus thumbnail Blob:', error);
        warning = 'Publikasi dihapus, tetapi gambarnya gagal dihapus dari Blob.';
      }
    }

    return res.status(200).json({
      status: 'success',
      message: 'Publikasi berhasil dihapus',
      ...(warning && { warning })
    });
  } catch (error) {
    return next(error);
  } finally {
    if (connection) connection.release();
  }
};
