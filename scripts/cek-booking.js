const db = require('../config/db');

async function cekBooking() {
  console.log('=== MEMBACA DATA PEMESANAN (TABEL BOOKING) ===\n');
  let connection;
  try {
    connection = await db.getConnection();
    const [rows] = await connection.query(
      `SELECT no_booking, nama_pemohon, kontak, email, nama_acara, tanggal_acara, status 
       FROM Tabel_Booking 
       ORDER BY tgl_pengajuan DESC`
    );

    if (rows.length === 0) {
      console.log('Database terhubung, tetapi belum ada data booking yang masuk.');
    } else {
      console.table(rows);
    }
  } catch (error) {
    console.error('Gagal membaca database:', error.message);
  } finally {
    if (connection) connection.release();
    process.exit(0);
  }
}

cekBooking();
