const db = require('../config/db');
const {
  ALLOWED_BOOKING_STATUS,
  validateBookingPayload,
  validateBookingStatusUpdate
} = require('../utils/securityUtils');
const { buildCsv } = require('../utils/csvUtils');

// Map frontend service string values to database id_layanan (1 to 9)
const talentMapping = {
  'Tilawah': 1,
  'Shalawat': 2,
  'Syarhil': 3,
  'Hadrah': 4,
  'Marawis': 5,
  'Qasidah': 6,
  'Tahfiz': 7,
  'Kaligrafi': 8,
  'MC': 9
};

exports.createBooking = async (req, res, next) => {
  const validation = validateBookingPayload(req.body);
if (!validation.ok) {
  return res.status(400).json({
    status: 'error',
    message: validation.message
  });
}

const {
  nama_pemohon,
  instansi,
  kontak,
  email,
  nama_acara,
  tanggal_acara,
  lokasi,
  catatan,
  layanan_lainnya,
  layanan
} = validation.data;

  let connection;
  try {
    connection = await db.getConnection();
    // Start Transaction
    await connection.beginTransaction();

    // 1. Generate Unique Booking Number
    // Format: HQM-YYYYMMDD-[4 Digit Random]
    const todayStr = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const randSuffix = Math.floor(1000 + Math.random() * 9000); // 4-digit number
    const no_booking = `HQM-${todayStr}-${randSuffix}`;

    // 2. Format custom note with "Lainnya" text if provided
    let finalCatatan = catatan || '';
    if (layanan_lainnya) {
  finalCatatan = `[Layanan Kustom / Lainnya: ${layanan_lainnya}]\n${finalCatatan}`;
}

    // 3. Insert into Tabel_Booking
    const [bookingResult] = await connection.query(
      `INSERT INTO Tabel_Booking (no_booking, nama_pemohon, kontak, email, instansi, nama_acara, tanggal_acara, lokasi, catatan, status) 
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'Menunggu')`,
      [no_booking, nama_pemohon, kontak, email || null, instansi || null, nama_acara, tanggal_acara, lokasi, finalCatatan]
    );

    const bookingId = bookingResult.insertId;

    // 4. Map and Insert into Tabel_BookingLayanan (Junction Table)
    for (const item of layanan) {
      // Map frontend value (e.g. 'Tilawah') to DB id_layanan
      const mappedId = talentMapping[item];
      if (mappedId) {
        await connection.query(
          'INSERT INTO Tabel_BookingLayanan (id_booking, id_layanan) VALUES (?, ?)',
          [bookingId, mappedId]
        );
      }
    }

    // Commit Transaction
    await connection.commit();

    res.status(201).json({
      status: 'success',
      message: 'Booking berhasil disimpan di database.',
      data: {
        no_booking
      }
    });

  } catch (error) {
    if (connection) {
      await connection.rollback();
    }
    next(error);
  } finally {
    if (connection) {
      connection.release();
    }
  }
};

function isIsoDate(value) {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);
}

async function fetchBookingsList(connection, query) {
  const { status, dari, sampai, q } = query || {};
  const conditions = [];
  const params = [];

  if (status && ALLOWED_BOOKING_STATUS.includes(status)) {
    conditions.push('b.status = ?');
    params.push(status);
  }
  if (isIsoDate(dari)) {
    conditions.push('b.tanggal_acara >= ?');
    params.push(dari);
  }
  if (isIsoDate(sampai)) {
    conditions.push('b.tanggal_acara <= ?');
    params.push(sampai);
  }
  if (q && String(q).trim() !== '') {
    const like = `%${String(q).trim()}%`;
    conditions.push('(b.no_booking LIKE ? OR b.nama_pemohon LIKE ? OR b.instansi LIKE ? OR b.nama_acara LIKE ?)');
    params.push(like, like, like, like);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const [rows] = await connection.query(
    `SELECT b.id_booking, b.no_booking, b.nama_pemohon, b.kontak, b.instansi, b.email,
            b.nama_acara, DATE_FORMAT(b.tanggal_acara, '%Y-%m-%d') AS tanggal_acara,
            b.lokasi, b.catatan, b.status, b.catatan_admin,
            DATE_FORMAT(b.tgl_pengajuan, '%Y-%m-%d %H:%i') AS tgl_pengajuan,
            GROUP_CONCAT(DISTINCT lt.nama_layanan ORDER BY lt.id_layanan SEPARATOR '||') AS layanan_raw
     FROM Tabel_Booking b
     LEFT JOIN Tabel_BookingLayanan bl ON bl.id_booking = b.id_booking
     LEFT JOIN Tabel_LayananTalent lt ON lt.id_layanan = bl.id_layanan
     ${whereClause}
     GROUP BY b.id_booking, b.no_booking, b.nama_pemohon, b.kontak, b.instansi, b.email,
              b.nama_acara, b.tanggal_acara, b.lokasi, b.catatan, b.status, b.catatan_admin, b.tgl_pengajuan
     ORDER BY b.tgl_pengajuan DESC, b.id_booking DESC
     LIMIT 300`,
    params
  );

  return rows.map((row) => ({
    id_booking: row.id_booking,
    no_booking: row.no_booking,
    nama_pemohon: row.nama_pemohon,
    kontak: row.kontak,
    instansi: row.instansi,
    email: row.email,
    nama_acara: row.nama_acara,
    tanggal_acara: row.tanggal_acara,
    lokasi: row.lokasi,
    catatan: row.catatan,
    status: row.status,
    catatan_admin: row.catatan_admin,
    tgl_pengajuan: row.tgl_pengajuan,
    layanan: row.layanan_raw ? row.layanan_raw.split('||') : []
  }));
}

exports.listBookings = async (req, res, next) => {
  let connection;
  try {
    connection = await db.getConnection();
    const bookings = await fetchBookingsList(connection, req.query);
    const [statRows] = await connection.query(
      'SELECT status, COUNT(*) AS jumlah FROM Tabel_Booking GROUP BY status'
    );

    const summary = {
      total: 0,
      Menunggu: 0,
      Diproses: 0,
      Diterima: 0,
      Ditolak: 0,
      Selesai: 0
    };
    for (const r of statRows) {
      const count = Number(r.jumlah) || 0;
      summary.total += count;
      if (Object.prototype.hasOwnProperty.call(summary, r.status)) {
        summary[r.status] = count;
      }
    }

    res.json({ status: 'success', data: bookings, summary });
  } catch (error) {
    next(error);
  } finally {
    if (connection) connection.release();
  }
};

exports.exportBookingsCsv = async (req, res, next) => {
  let connection;
  try {
    connection = await db.getConnection();
    const bookings = await fetchBookingsList(connection, req.query);
    const headers = [
      'No Booking',
      'Tanggal Pengajuan',
      'Nama Pemohon',
      'Instansi',
      'Kontak WA',
      'Email',
      'Nama Acara',
      'Tanggal Acara',
      'Lokasi',
      'Layanan Talent',
      'Status',
      'Catatan Pemohon',
      'Catatan Admin'
    ];
    const csvRows = bookings.map((b) => [
      b.no_booking,
      b.tgl_pengajuan,
      b.nama_pemohon,
      b.instansi || '-',
      b.kontak,
      b.email || '-',
      b.nama_acara,
      b.tanggal_acara,
      b.lokasi,
      b.layanan.join('; ') || '-',
      b.status,
      b.catatan || '-',
      b.catatan_admin || '-'
    ]);

    const csvContent = buildCsv(headers, csvRows);
    const today = new Date().toISOString().slice(0, 10);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="rekap-booking-hiqma-${today}.csv"`);
    res.send(csvContent);
  } catch (error) {
    next(error);
  } finally {
    if (connection) connection.release();
  }
};

exports.updateBookingStatus = async (req, res, next) => {
  const bookingId = Number(req.params.id);
  if (!bookingId || Number.isNaN(bookingId)) {
    return res.status(400).json({ status: 'error', message: 'ID booking tidak valid.' });
  }

  const validation = validateBookingStatusUpdate(req.body);
  if (!validation.ok) {
    return res.status(400).json({ status: 'error', message: validation.message });
  }

  const { status, catatan_admin } = validation.data;
  let connection;
  try {
    connection = await db.getConnection();
    const [result] = await connection.query(
      'UPDATE Tabel_Booking SET status = ?, catatan_admin = ? WHERE id_booking = ?',
      [status, catatan_admin, bookingId]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ status: 'error', message: 'Data booking tidak ditemukan.' });
    }

    res.json({ status: 'success', message: 'Status booking berhasil diperbarui.' });
  } catch (error) {
    next(error);
  } finally {
    if (connection) connection.release();
  }
};

exports.deleteBooking = async (req, res, next) => {
  const bookingId = Number(req.params.id);
  if (!bookingId || Number.isNaN(bookingId)) {
    return res.status(400).json({ status: 'error', message: 'ID booking tidak valid.' });
  }

  let connection;
  try {
    connection = await db.getConnection();
    const [result] = await connection.query('DELETE FROM Tabel_Booking WHERE id_booking = ?', [bookingId]);
    if (result.affectedRows === 0) {
      return res.status(404).json({ status: 'error', message: 'Data booking tidak ditemukan.' });
    }
    res.json({ status: 'success', message: 'Data booking berhasil dihapus.' });
  } catch (error) {
    next(error);
  } finally {
    if (connection) connection.release();
  }
};
