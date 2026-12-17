const db = require('../config/db');
const { canAccessEducationScope } = require('../middleware/roleMiddleware');
const { VALID_ATTENDANCE_STATUSES, computeRekapSummary, buildRekapCsv } = require('../utils/rekapUtils');

function formatIsoDate(date) {
  return date.toISOString().slice(0, 10);
}

function isValidDateString(str) {
  return typeof str === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(str);
}

function resolveDefaultDateRange(dari, sampai) {
  const today = new Date();
  const ninetyDaysAgo = new Date(today.getTime() - 90 * 24 * 60 * 60 * 1000);
  return {
    dari: isValidDateString(dari) ? dari : formatIsoDate(ninetyDaysAgo),
    sampai: isValidDateString(sampai) ? sampai : formatIsoDate(today)
  };
}

exports.listPertemuan = async (req, res, next) => {
  let { jenis, id_divisi, tingkat_pq, dari, sampai } = req.query;

  // Terapkan batasan otomatis sesuai role
  if (req.admin.role === 'dpk') {
    jenis = 'PQ';
    id_divisi = null;
  } else if (req.admin.role === 'pmb') {
    jenis = 'PD';
    tingkat_pq = null;
  } else if (req.admin.role === 'divisi') {
    jenis = 'PD';
    id_divisi = req.admin.id_divisi;
    tingkat_pq = null;
  }

  let connection;
  try {
    connection = await db.getConnection();
    const conditions = [];
    const params = [];

    if (jenis === 'PD' || jenis === 'PQ') {
      conditions.push('p.jenis = ?');
      params.push(jenis);
    }
    if (id_divisi && !Number.isNaN(Number(id_divisi))) {
      conditions.push('p.id_divisi = ?');
      params.push(Number(id_divisi));
    }
    if (tingkat_pq && !Number.isNaN(Number(tingkat_pq))) {
      conditions.push('p.tingkat_pq = ?');
      params.push(Number(tingkat_pq));
    }
    if (isValidDateString(dari)) {
      conditions.push('p.tanggal >= ?');
      params.push(dari);
    }
    if (isValidDateString(sampai)) {
      conditions.push('p.tanggal <= ?');
      params.push(sampai);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    const [rows] = await connection.query(
      `SELECT p.id_pertemuan, p.jenis, p.id_divisi, d.nama_divisi, p.tingkat_pq,
              DATE_FORMAT(p.tanggal, '%Y-%m-%d') AS tanggal,
              p.materi, p.pengajar, p.catatan, p.created_by, adm.nama AS created_by_nama,
              SUM(CASE WHEN ab.status = 'Hadir' THEN 1 ELSE 0 END) AS total_hadir,
              SUM(CASE WHEN ab.status = 'Izin' THEN 1 ELSE 0 END) AS total_izin,
              SUM(CASE WHEN ab.status = 'Sakit' THEN 1 ELSE 0 END) AS total_sakit,
              SUM(CASE WHEN ab.status = 'Alpha' THEN 1 ELSE 0 END) AS total_alpha,
              COUNT(ab.id_absensi) AS total_tercatat
       FROM Tabel_Pertemuan p
       LEFT JOIN Tabel_Divisi d ON d.id_divisi = p.id_divisi
       LEFT JOIN Tabel_Admin adm ON adm.id_admin = p.created_by
       LEFT JOIN Tabel_Absensi ab ON ab.id_pertemuan = p.id_pertemuan
       ${whereClause}
       GROUP BY p.id_pertemuan, p.jenis, p.id_divisi, d.nama_divisi, p.tingkat_pq,
                p.tanggal, p.materi, p.pengajar, p.catatan, p.created_by, adm.nama
       ORDER BY p.tanggal DESC, p.id_pertemuan DESC
       LIMIT 100`,
      params
    );

    res.json({ status: 'success', data: rows });
  } catch (error) {
    next(error);
  } finally {
    if (connection) connection.release();
  }
};

exports.createPertemuan = async (req, res, next) => {
  let { jenis, id_divisi, tingkat_pq, tanggal, materi, pengajar, catatan } = req.body;

  if (req.admin.role === 'divisi') {
    jenis = 'PD';
    id_divisi = req.admin.id_divisi;
  } else if (req.admin.role === 'dpk') {
    jenis = 'PQ';
  } else if (req.admin.role === 'pmb') {
    jenis = 'PD';
  }

  const parsedDivisiId = jenis === 'PD' ? Number(id_divisi) : null;
  const parsedPq = jenis === 'PQ' ? Number(tingkat_pq) : null;

  const access = canAccessEducationScope(req.admin, { jenis, id_divisi: parsedDivisiId });
  if (!access.ok) {
    return res.status(access.status).json({ status: 'error', message: access.message });
  }

  if (!isValidDateString(tanggal)) {
    return res.status(400).json({ status: 'error', message: 'Tanggal pertemuan wajib diisi (YYYY-MM-DD).' });
  }

  if (jenis === 'PD' && (!parsedDivisiId || Number.isNaN(parsedDivisiId))) {
    return res.status(400).json({ status: 'error', message: 'Divisi wajib dipilih untuk pertemuan PD.' });
  }

  if (jenis === 'PQ' && (!Number.isInteger(parsedPq) || parsedPq < 1 || parsedPq > 6)) {
    return res.status(400).json({ status: 'error', message: 'Tingkat PQ (1–6) wajib dipilih untuk pertemuan PQ.' });
  }

  let connection;
  try {
    connection = await db.getConnection();

    if (jenis === 'PD') {
      const [divRows] = await connection.query(
        'SELECT id_divisi FROM Tabel_Divisi WHERE id_divisi = ? AND aktif = TRUE',
        [parsedDivisiId]
      );
      if (divRows.length === 0) {
        return res.status(400).json({ status: 'error', message: 'Divisi tidak ditemukan atau tidak aktif.' });
      }
    }

    const [result] = await connection.query(
      `INSERT INTO Tabel_Pertemuan (jenis, id_divisi, tingkat_pq, tanggal, materi, pengajar, catatan, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        jenis,
        parsedDivisiId,
        parsedPq,
        tanggal,
        materi ? String(materi).trim() : null,
        pengajar ? String(pengajar).trim() : null,
        catatan ? String(catatan).trim() : null,
        req.admin.id
      ]
    );

    res.status(201).json({
      status: 'success',
      message: 'Pertemuan berhasil dibuat.',
      data: { id_pertemuan: result.insertId }
    });
  } catch (error) {
    next(error);
  } finally {
    if (connection) connection.release();
  }
};

exports.getPertemuanDetail = async (req, res, next) => {
  const pertemuanId = Number(req.params.id);
  if (!pertemuanId || Number.isNaN(pertemuanId)) {
    return res.status(400).json({ status: 'error', message: 'ID pertemuan tidak valid.' });
  }

  let connection;
  try {
    connection = await db.getConnection();
    const [pRows] = await connection.query(
      `SELECT p.id_pertemuan, p.jenis, p.id_divisi, d.nama_divisi, p.tingkat_pq,
              DATE_FORMAT(p.tanggal, '%Y-%m-%d') AS tanggal,
              p.materi, p.pengajar, p.catatan
       FROM Tabel_Pertemuan p
       LEFT JOIN Tabel_Divisi d ON d.id_divisi = p.id_divisi
       WHERE p.id_pertemuan = ?`,
      [pertemuanId]
    );

    if (pRows.length === 0) {
      return res.status(404).json({ status: 'error', message: 'Pertemuan tidak ditemukan.' });
    }

    const pertemuan = pRows[0];
    const access = canAccessEducationScope(req.admin, {
      jenis: pertemuan.jenis,
      id_divisi: pertemuan.id_divisi
    });
    if (!access.ok) {
      return res.status(access.status).json({ status: 'error', message: access.message });
    }

    let pesertaRows;
    if (pertemuan.jenis === 'PD') {
      [pesertaRows] = await connection.query(
        `SELECT a.id_anggota, a.nama, a.nim, a.angkatan, a.status AS status_anggota,
                ab.status AS status_hadir, ab.keterangan,
                CASE WHEN ad.id_anggota IS NOT NULL THEN 0 ELSE 1 END AS is_lintas_divisi
         FROM Tabel_Anggota a
         LEFT JOIN Tabel_Anggota_Divisi ad
           ON ad.id_anggota = a.id_anggota AND ad.id_divisi = ?
         LEFT JOIN Tabel_Absensi ab
           ON ab.id_anggota = a.id_anggota AND ab.id_pertemuan = ?
         WHERE (ad.id_anggota IS NOT NULL AND a.status IN ('Cata', 'Aktif'))
            OR ab.id_absensi IS NOT NULL
         ORDER BY is_lintas_divisi ASC, a.nama ASC`,
        [pertemuan.id_divisi, pertemuanId]
      );
    } else {
      [pesertaRows] = await connection.query(
        `SELECT a.id_anggota, a.nama, a.nim, a.angkatan, a.status AS status_anggota,
                ab.status AS status_hadir, ab.keterangan,
                CASE WHEN a.tingkat_pq = ? THEN 0 ELSE 1 END AS is_lintas_divisi
         FROM Tabel_Anggota a
         LEFT JOIN Tabel_Absensi ab
           ON ab.id_anggota = a.id_anggota AND ab.id_pertemuan = ?
         WHERE (a.tingkat_pq = ? AND a.status IN ('Cata', 'Aktif'))
            OR ab.id_absensi IS NOT NULL
         ORDER BY is_lintas_divisi ASC, a.nama ASC`,
        [pertemuan.tingkat_pq, pertemuanId, pertemuan.tingkat_pq]
      );
    }

    res.json({
      status: 'success',
      data: {
        pertemuan,
        peserta: pesertaRows
      }
    });
  } catch (error) {
    next(error);
  } finally {
    if (connection) connection.release();
  }
};

exports.saveKehadiran = async (req, res, next) => {
  const pertemuanId = Number(req.params.id);
  const { items } = req.body;

  if (!pertemuanId || Number.isNaN(pertemuanId)) {
    return res.status(400).json({ status: 'error', message: 'ID pertemuan tidak valid.' });
  }
  if (!Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ status: 'error', message: 'Daftar kehadiran tidak boleh kosong.' });
  }

  for (const item of items) {
    if (!item.id_anggota || Number.isNaN(Number(item.id_anggota))) {
      return res.status(400).json({ status: 'error', message: 'Terdapat ID anggota yang tidak valid.' });
    }
    if (!VALID_ATTENDANCE_STATUSES.includes(item.status)) {
      return res.status(400).json({
        status: 'error',
        message: `Status kehadiran tidak valid (${item.status}). Gunakan: ${VALID_ATTENDANCE_STATUSES.join(', ')}.`
      });
    }
  }

  let connection;
  try {
    connection = await db.getConnection();
    const [pRows] = await connection.query(
      'SELECT id_pertemuan, jenis, id_divisi FROM Tabel_Pertemuan WHERE id_pertemuan = ?',
      [pertemuanId]
    );
    if (pRows.length === 0) {
      return res.status(404).json({ status: 'error', message: 'Pertemuan tidak ditemukan.' });
    }

    const access = canAccessEducationScope(req.admin, {
      jenis: pRows[0].jenis,
      id_divisi: pRows[0].id_divisi
    });
    if (!access.ok) {
      return res.status(access.status).json({ status: 'error', message: access.message });
    }

    await connection.beginTransaction();

    for (const item of items) {
      await connection.query(
        `INSERT INTO Tabel_Absensi (id_pertemuan, id_anggota, status, keterangan)
         VALUES (?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE status = VALUES(status), keterangan = VALUES(keterangan)`,
        [
          pertemuanId,
          Number(item.id_anggota),
          item.status,
          item.keterangan ? String(item.keterangan).trim().slice(0, 255) : null
        ]
      );
    }

    await connection.commit();
    res.json({
      status: 'success',
      message: `Kehadiran untuk ${items.length} anggota berhasil disimpan.`
    });
  } catch (error) {
    if (connection) {
      try {
        await connection.rollback();
      } catch {
        // Ignore rollback failure
      }
    }
    next(error);
  } finally {
    if (connection) connection.release();
  }
};

exports.deletePertemuan = async (req, res, next) => {
  const pertemuanId = Number(req.params.id);
  if (!pertemuanId || Number.isNaN(pertemuanId)) {
    return res.status(400).json({ status: 'error', message: 'ID pertemuan tidak valid.' });
  }

  let connection;
  try {
    connection = await db.getConnection();
    const [pRows] = await connection.query(
      'SELECT id_pertemuan, jenis, id_divisi FROM Tabel_Pertemuan WHERE id_pertemuan = ?',
      [pertemuanId]
    );
    if (pRows.length === 0) {
      return res.status(404).json({ status: 'error', message: 'Pertemuan tidak ditemukan.' });
    }

    const access = canAccessEducationScope(req.admin, {
      jenis: pRows[0].jenis,
      id_divisi: pRows[0].id_divisi
    });
    if (!access.ok) {
      return res.status(access.status).json({ status: 'error', message: access.message });
    }

    await connection.query('DELETE FROM Tabel_Pertemuan WHERE id_pertemuan = ?', [pertemuanId]);
    res.json({ status: 'success', message: 'Pertemuan beserta catatan absensinya berhasil dihapus.' });
  } catch (error) {
    next(error);
  } finally {
    if (connection) connection.release();
  }
};

async function computeRekapData(req) {
  let { jenis, id_divisi, tingkat_pq } = req.query;
  const { dari, sampai } = resolveDefaultDateRange(req.query.dari, req.query.sampai);

  if (req.admin.role === 'dpk') {
    jenis = 'PQ';
    id_divisi = null;
  } else if (req.admin.role === 'pmb') {
    jenis = 'PD';
    tingkat_pq = null;
  } else if (req.admin.role === 'divisi') {
    jenis = 'PD';
    id_divisi = req.admin.id_divisi;
    tingkat_pq = null;
  } else if (!jenis) {
    jenis = 'PD';
  }

  const parsedDivisiId = jenis === 'PD' && id_divisi ? Number(id_divisi) : null;
  const parsedPq = jenis === 'PQ' && tingkat_pq ? Number(tingkat_pq) : null;

  const access = canAccessEducationScope(req.admin, { jenis, id_divisi: parsedDivisiId });
  if (!access.ok) {
    const err = new Error(access.message);
    err.status = access.status;
    throw err;
  }

  let connection;
  try {
    connection = await db.getConnection();

    const pConds = ['p.jenis = ?', 'p.tanggal BETWEEN ? AND ?'];
    const pParams = [jenis, dari, sampai];

    if (jenis === 'PD' && parsedDivisiId) {
      pConds.push('p.id_divisi = ?');
      pParams.push(parsedDivisiId);
    }
    if (jenis === 'PQ' && parsedPq) {
      pConds.push('p.tingkat_pq = ?');
      pParams.push(parsedPq);
    }

    const pWhere = pConds.join(' AND ');

    const [[countRow]] = await connection.query(
      `SELECT COUNT(*) AS total_pertemuan FROM Tabel_Pertemuan p WHERE ${pWhere}`,
      pParams
    );
    const totalPertemuan = Number(countRow.total_pertemuan) || 0;

    // Kumpulkan anggota yang berada di scope (roster aktif atau memiliki catatan absensi di periode ini)
    let rosterCondition = '1=0';
    const rosterParams = [];

    if (jenis === 'PD') {
      if (parsedDivisiId) {
        rosterCondition =
          "EXISTS (SELECT 1 FROM Tabel_Anggota_Divisi ad WHERE ad.id_anggota = a.id_anggota AND ad.id_divisi = ?) AND a.status IN ('Cata', 'Aktif')";
        rosterParams.push(parsedDivisiId);
      } else {
        rosterCondition =
          "EXISTS (SELECT 1 FROM Tabel_Anggota_Divisi ad WHERE ad.id_anggota = a.id_anggota) AND a.status IN ('Cata', 'Aktif')";
      }
    } else if (jenis === 'PQ') {
      if (parsedPq) {
        rosterCondition = "a.tingkat_pq = ? AND a.status IN ('Cata', 'Aktif')";
        rosterParams.push(parsedPq);
      } else {
        rosterCondition = "a.tingkat_pq IS NOT NULL AND a.status IN ('Cata', 'Aktif')";
      }
    }

    const [aggRows] = await connection.query(
      `SELECT a.id_anggota, a.nama, a.nim, a.angkatan, a.status AS status_anggota,
              COALESCE(SUM(CASE WHEN ab.status = 'Hadir' THEN 1 ELSE 0 END), 0) AS hadir,
              COALESCE(SUM(CASE WHEN ab.status = 'Izin' THEN 1 ELSE 0 END), 0) AS izin,
              COALESCE(SUM(CASE WHEN ab.status = 'Sakit' THEN 1 ELSE 0 END), 0) AS sakit,
              COALESCE(SUM(CASE WHEN ab.status = 'Alpha' THEN 1 ELSE 0 END), 0) AS alpha
       FROM Tabel_Anggota a
       LEFT JOIN (
         SELECT ab_in.id_anggota, ab_in.status
         FROM Tabel_Absensi ab_in
         INNER JOIN Tabel_Pertemuan p ON p.id_pertemuan = ab_in.id_pertemuan
         WHERE ${pWhere}
       ) ab ON ab.id_anggota = a.id_anggota
       WHERE (${rosterCondition}) OR ab.id_anggota IS NOT NULL
       GROUP BY a.id_anggota, a.nama, a.nim, a.angkatan, a.status
       ORDER BY hadir DESC, a.nama ASC`,
      [...pParams, ...rosterParams]
    );

    const summary = computeRekapSummary(totalPertemuan, aggRows);
    return {
      filter: {
        jenis,
        id_divisi: parsedDivisiId,
        tingkat_pq: parsedPq,
        dari,
        sampai
      },
      summary
    };
  } finally {
    if (connection) connection.release();
  }
}

exports.getRekap = async (req, res, next) => {
  try {
    const result = await computeRekapData(req);
    res.json({ status: 'success', data: result });
  } catch (error) {
    next(error);
  }
};

exports.exportRekapCsv = async (req, res, next) => {
  try {
    const { filter, summary } = await computeRekapData(req);
    const csvContent = buildRekapCsv(summary);
    const scopeTag =
      filter.jenis === 'PD'
        ? `PD${filter.id_divisi ? `-divisi-${filter.id_divisi}` : '-semua'}`
        : `PQ${filter.tingkat_pq ? `-${filter.tingkat_pq}` : '-semua'}`;
    const filename = `rekap-absensi-${scopeTag}-${filter.dari}_sd_${filter.sampai}.csv`;

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(csvContent);
  } catch (error) {
    next(error);
  }
};
