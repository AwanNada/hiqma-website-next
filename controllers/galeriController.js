const db = require('../config/db');
const { uploadPublicImage, deletePublicImage } = require('../utils/blobStorage');
const { validateGaleriInput, validateImageBuffer } = require('../utils/securityUtils');



// 1. Get all gallery items (for public website)
exports.getGaleri = async (req, res, next) => {
  let connection;
  try {
    connection = await db.getConnection();
    const [rows] = await connection.query(
      'SELECT id_galeri, nama_kegiatan, file_url, keterangan, tgl_kegiatan, tipe FROM Tabel_Galeri ORDER BY tgl_kegiatan DESC'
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

// 2. Create a gallery item (admin only)


// 3. Delete a gallery item (admin only)
exports.createGaleri = async (req, res, next) => {
  const validation = validateGaleriInput(req.body);
if (!validation.ok) {
  return res.status(400).json({
    status: 'error',
    message: validation.message
  });
}

const { nama_kegiatan, keterangan, tgl_kegiatan, tipe } = validation.data;
let file_url = validation.data.file_url;

if (tipe === 'Foto') {
  if (!req.file) {
    return res.status(400).json({
      status: 'error',
      message: 'File foto wajib diunggah untuk tipe Foto'
    });
  }
  if (!validateImageBuffer(req.file.buffer)) {
    return res.status(400).json({
      status: 'error',
      message: 'File yang diunggah bukan gambar asli yang valid.'
    });
  }
}

  let connection;
  let uploadedBlob = null;
  let saved = false;

  try {
    if (tipe === 'Foto') {
      uploadedBlob = await uploadPublicImage(req.file, 'gallery');
      file_url = uploadedBlob;
    }

    connection = await db.getConnection();
    const [result] = await connection.query(
      'INSERT INTO Tabel_Galeri (nama_kegiatan, file_url, keterangan, tgl_kegiatan, tipe) VALUES (?, ?, ?, ?, ?)',
      [nama_kegiatan, file_url, keterangan || null, tgl_kegiatan, tipe]
    );
    saved = true;

    return res.status(201).json({
      status: 'success',
      message: 'Dokumentasi galeri berhasil ditambahkan',
      data: {
        id_galeri: result.insertId,
        nama_kegiatan,
        file_url,
        tipe,
        tgl_kegiatan
      }
    });
  } catch (error) {
    if (uploadedBlob && !saved) {
      await deletePublicImage(uploadedBlob).catch((cleanupError) => {
        console.error('Gagal membersihkan gambar Blob:', cleanupError);
      });
    }
    return next(error);
  } finally {
    if (connection) connection.release();
  }
};

exports.deleteGaleri = async (req, res, next) => {
  const { id } = req.params;
  let connection;

  try {
    connection = await db.getConnection();

    const [rows] = await connection.query(
      'SELECT file_url, tipe FROM Tabel_Galeri WHERE id_galeri = ?',
      [id]
    );

    if (rows.length === 0) {
      return res.status(404).json({
        status: 'error',
        message: 'Dokumentasi tidak ditemukan'
      });
    }

    await connection.query(
      'DELETE FROM Tabel_Galeri WHERE id_galeri = ?',
      [id]
    );

    let warning;
    if (rows[0].tipe === 'Foto' && rows[0].file_url) {
      try {
        await deletePublicImage(rows[0].file_url);
      } catch (error) {
        console.error('Gagal menghapus gambar Blob:', error);
        warning = 'Data galeri dihapus, tetapi gambarnya gagal dihapus dari Blob.';
      }
    }

    return res.status(200).json({
      status: 'success',
      message: 'Dokumentasi galeri berhasil dihapus',
      ...(warning && { warning })
    });
  } catch (error) {
    return next(error);
  } finally {
    if (connection) connection.release();
  }
};