const { getJwtSecret } = require('../utils/jwtConfig');
const db = require('../config/db');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');

exports.login = async (req, res, next) => {
  const { email, password } = req.body;

  if (!email || !password) {
    return res.status(400).json({
      status: 'error',
      message: 'Please provide email and password'
    });
  }

  let connection;
  try {
    connection = await db.getConnection();
    const [rows] = await connection.query(
      `SELECT a.id_admin, a.nama, a.email, a.password, a.role, a.id_divisi, d.nama_divisi
       FROM Tabel_Admin a
       LEFT JOIN Tabel_Divisi d ON d.id_divisi = a.id_divisi
       WHERE a.email = ?`,
      [email]
    );

    if (rows.length === 0) {
      return res.status(401).json({
        status: 'error',
        message: 'Invalid email or password'
      });
    }

    const admin = rows[0];
    const isPasswordCorrect = await bcrypt.compare(password, admin.password);

    if (!isPasswordCorrect) {
      return res.status(401).json({
        status: 'error',
        message: 'Invalid email or password'
      });
    }

    const adminPayload = {
      id: admin.id_admin,
      nama: admin.nama,
      email: admin.email,
      role: admin.role || 'super_admin',
      id_divisi: admin.id_divisi || null,
      nama_divisi: admin.nama_divisi || null
    };

    const token = jwt.sign(
      adminPayload,
      getJwtSecret(),
      { expiresIn: process.env.JWT_EXPIRES_IN || '1d' }
    );

    res.status(200).json({
      status: 'success',
      message: 'Logged in successfully',
      token,
      admin: adminPayload
    });
  } catch (error) {
    next(error);
  } finally {
    if (connection) connection.release();
  }
};

exports.me = async (req, res, next) => {
  let connection;
  try {
    connection = await db.getConnection();
    const [rows] = await connection.query(
      `SELECT a.id_admin, a.nama, a.email, a.role, a.id_divisi, d.nama_divisi
       FROM Tabel_Admin a
       LEFT JOIN Tabel_Divisi d ON d.id_divisi = a.id_divisi
       WHERE a.id_admin = ?`,
      [req.admin.id]
    );

    if (rows.length === 0) {
      return res.status(401).json({
        status: 'error',
        message: 'Akun admin tidak ditemukan.'
      });
    }

    const admin = rows[0];
    res.status(200).json({
      status: 'success',
      data: {
        id: admin.id_admin,
        nama: admin.nama,
        email: admin.email,
        role: admin.role || 'super_admin',
        id_divisi: admin.id_divisi || null,
        nama_divisi: admin.nama_divisi || null
      }
    });
  } catch (error) {
    next(error);
  } finally {
    if (connection) connection.release();
  }
};
