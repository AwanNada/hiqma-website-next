const bcrypt = require('bcrypt');
const db = require('../config/db');
const { VALID_ROLES } = require('../middleware/roleMiddleware');

exports.listUsers = async (req, res, next) => {
  let connection;
  try {
    connection = await db.getConnection();
    const [rows] = await connection.query(
      `SELECT a.id_admin, a.nama, a.email, a.role, a.id_divisi, d.nama_divisi, a.created_at
       FROM Tabel_Admin a
       LEFT JOIN Tabel_Divisi d ON d.id_divisi = a.id_divisi
       ORDER BY FIELD(a.role, 'super_admin', 'humas', 'dpk', 'pmb', 'divisi'), a.nama ASC`
    );

    res.json({ status: 'success', data: rows });
  } catch (error) {
    next(error);
  } finally {
    if (connection) connection.release();
  }
};

exports.createUser = async (req, res, next) => {
  const { nama, email, password, role, id_divisi } = req.body;

  if (!nama || !email || !password || !role) {
    return res.status(400).json({
      status: 'error',
      message: 'Nama, email, password, dan role wajib diisi.'
    });
  }

  if (String(password).length < 6) {
    return res.status(400).json({
      status: 'error',
      message: 'Password minimal 6 karakter.'
    });
  }

  if (!VALID_ROLES.includes(role)) {
    return res.status(400).json({
      status: 'error',
      message: `Role tidak valid. Pilih salah satu: ${VALID_ROLES.join(', ')}.`
    });
  }

  const normalizedDivisiId = role === 'divisi' ? Number(id_divisi) : null;
  if (role === 'divisi' && (!normalizedDivisiId || Number.isNaN(normalizedDivisiId))) {
    return res.status(400).json({
      status: 'error',
      message: 'Role divisi wajib memilih divisi yang dikelola.'
    });
  }

  let connection;
  try {
    connection = await db.getConnection();

    if (normalizedDivisiId) {
      const [divRows] = await connection.query(
        'SELECT id_divisi FROM Tabel_Divisi WHERE id_divisi = ? AND aktif = TRUE',
        [normalizedDivisiId]
      );
      if (divRows.length === 0) {
        return res.status(400).json({
          status: 'error',
          message: 'Divisi yang dipilih tidak ditemukan atau tidak aktif.'
        });
      }
    }

    const hashedPassword = await bcrypt.hash(String(password), 10);
    const [result] = await connection.query(
      `INSERT INTO Tabel_Admin (nama, email, password, role, id_divisi)
       VALUES (?, ?, ?, ?, ?)`,
      [String(nama).trim(), String(email).trim().toLowerCase(), hashedPassword, role, normalizedDivisiId]
    );

    res.status(201).json({
      status: 'success',
      message: 'Akun pengurus berhasil dibuat.',
      data: {
        id_admin: result.insertId,
        nama: String(nama).trim(),
        email: String(email).trim().toLowerCase(),
        role,
        id_divisi: normalizedDivisiId
      }
    });
  } catch (error) {
    if (error && error.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({
        status: 'error',
        message: 'Email sudah terdaftar pada akun lain.'
      });
    }
    next(error);
  } finally {
    if (connection) connection.release();
  }
};

exports.resetPassword = async (req, res, next) => {
  const userId = Number(req.params.id);
  const { password } = req.body;

  if (!userId || Number.isNaN(userId)) {
    return res.status(400).json({ status: 'error', message: 'ID akun tidak valid.' });
  }
  if (!password || String(password).length < 6) {
    return res.status(400).json({ status: 'error', message: 'Password baru minimal 6 karakter.' });
  }

  let connection;
  try {
    connection = await db.getConnection();
    const hashedPassword = await bcrypt.hash(String(password), 10);
    const [result] = await connection.query(
      'UPDATE Tabel_Admin SET password = ? WHERE id_admin = ?',
      [hashedPassword, userId]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ status: 'error', message: 'Akun tidak ditemukan.' });
    }

    res.json({ status: 'success', message: 'Password akun berhasil diperbarui.' });
  } catch (error) {
    next(error);
  } finally {
    if (connection) connection.release();
  }
};

exports.deleteUser = async (req, res, next) => {
  const userId = Number(req.params.id);

  if (!userId || Number.isNaN(userId)) {
    return res.status(400).json({ status: 'error', message: 'ID akun tidak valid.' });
  }

  if (userId === Number(req.admin.id)) {
    return res.status(400).json({
      status: 'error',
      message: 'Anda tidak dapat menghapus akun yang sedang digunakan.'
    });
  }

  let connection;
  try {
    connection = await db.getConnection();
    const [result] = await connection.query('DELETE FROM Tabel_Admin WHERE id_admin = ?', [userId]);

    if (result.affectedRows === 0) {
      return res.status(404).json({ status: 'error', message: 'Akun tidak ditemukan.' });
    }

    res.json({ status: 'success', message: 'Akun pengurus berhasil dihapus.' });
  } catch (error) {
    next(error);
  } finally {
    if (connection) connection.release();
  }
};
