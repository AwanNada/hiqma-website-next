const db = require("../config/db");
const {
  VALID_STATUSES,
  parseAnggotaCsv,
  parseAnggotaMatrix,
} = require("../utils/csvUtils");
const { parseXlsxBuffer } = require("../utils/xlsxUtils");

function parseTingkatPqInput(raw) {
  if (raw === undefined || raw === null || raw === "" || raw === "-")
    return null;
  const num = Number(raw);
  if (!Number.isInteger(num) || num < 1 || num > 6) return NaN;
  return num;
}

exports.listDivisi = async (req, res, next) => {
  let connection;
  try {
    connection = await db.getConnection();
    const [rows] = await connection.query(
      "SELECT id_divisi, nama_divisi, deskripsi FROM Tabel_Divisi WHERE aktif = TRUE ORDER BY id_divisi ASC",
    );
    res.json({ status: "success", data: rows });
  } catch (error) {
    next(error);
  } finally {
    if (connection) connection.release();
  }
};

exports.listAnggota = async (req, res, next) => {
  const { divisi, tingkat_pq, status, q, scope } = req.query;
  const limit = Math.min(Math.max(Number(req.query.limit) || 200, 1), 500);
  const offset = Math.max(Number(req.query.offset) || 0, 0);

  let connection;
  try {
    connection = await db.getConnection();

    const conditions = [];
    const params = [];

    // Role divisi default melihat anggota divisinya sendiri, kecuali saat mencari lintas divisi (scope=all)
    const effectiveDivisi =
      req.admin.role === "divisi" && scope !== "all"
        ? req.admin.id_divisi
        : divisi
          ? Number(divisi)
          : null;

    if (effectiveDivisi && !Number.isNaN(effectiveDivisi)) {
      conditions.push(
        "EXISTS (SELECT 1 FROM Tabel_Anggota_Divisi adf WHERE adf.id_anggota = a.id_anggota AND adf.id_divisi = ?)",
      );
      params.push(effectiveDivisi);
    }

    if (tingkat_pq !== undefined && tingkat_pq !== "") {
      const pqNum = Number(tingkat_pq);
      if (!Number.isNaN(pqNum) && pqNum >= 1 && pqNum <= 6) {
        conditions.push("a.tingkat_pq = ?");
        params.push(pqNum);
      }
    }

    if (status && VALID_STATUSES.includes(status)) {
      conditions.push("(a.nama LIKE ? OR a.nim LIKE ? OR a.no_trik LIKE ?)");
      params.push(like, like, like);
    }

    if (q && String(q).trim() !== "") {
      const like = `%${String(q).trim()}%`;
      conditions.push("(a.nama LIKE ? OR a.nim LIKE ?)");
      params.push(like, like);
    }

    const whereClause =
      conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";

    const [rows] = await connection.query(
      `SELECT a.id_anggota, a.nama, a.nim, a.no_trik, a.fakultas, a.jurusan, a.angkatan, a.no_telepon, a.status, a.tingkat_pq,
           GROUP_CONCAT(DISTINCT d.id_divisi ORDER BY d.id_divisi SEPARATOR ',') AS divisi_ids_raw,
           GROUP_CONCAT(DISTINCT d.nama_divisi ORDER BY d.id_divisi SEPARATOR '||') AS divisi_names_raw
    FROM Tabel_Anggota a
    LEFT JOIN Tabel_Anggota_Divisi ad ON ad.id_anggota = a.id_anggota
    LEFT JOIN Tabel_Divisi d ON d.id_divisi = ad.id_divisi AND d.aktif = TRUE
    ${whereClause}
    GROUP BY a.id_anggota, a.nama, a.nim, a.no_trik, a.fakultas, a.jurusan, a.angkatan, a.no_telepon, a.status, a.tingkat_pq
    ORDER BY a.angkatan DESC, a.nama ASC
    LIMIT ? OFFSET ?`,
      [...params, limit, offset],
    );

    const formatted = rows.map((row) => ({
      id_anggota: row.id_anggota,
      nama: row.nama,
      nim: row.nim,
      no_trik: row.no_trik,
      fakultas: row.fakultas,
      jurusan: row.jurusan,
      angkatan: row.angkatan,
      no_telepon: row.no_telepon,
      status: row.status,
      tingkat_pq: row.tingkat_pq,
      divisi_ids: row.divisi_ids_raw
        ? row.divisi_ids_raw.split(",").map(Number)
        : [],
      divisi_names: row.divisi_names_raw
        ? row.divisi_names_raw.split("||")
        : [],
    }));

    res.json({ status: "success", data: formatted });
  } catch (error) {
    next(error);
  } finally {
    if (connection) connection.release();
  }
};

exports.createAnggota = async (req, res, next) => {
  const {
    nama,
    nim,
    jurusan,
    angkatan,
    no_telepon,
    no_trik,
    fakultas,
    status,
    tingkat_pq,
    divisi_ids,
  } = req.body;

  if (!nama || !nim || !angkatan) {
    return res.status(400).json({
      status: "error",
      message: "Nama, NIM, dan angkatan wajib diisi.",
    });
  }

  const parsedAngkatan = Number(angkatan);
  if (
    !Number.isInteger(parsedAngkatan) ||
    parsedAngkatan < 1988 ||
    parsedAngkatan > 2100
  ) {
    return res
      .status(400)
      .json({ status: "error", message: "Angkatan tidak valid." });
  }

  const parsedStatus =
    status && VALID_STATUSES.includes(status) ? status : "Aktif";
  const parsedPq = parseTingkatPqInput(tingkat_pq);
  if (Number.isNaN(parsedPq)) {
    return res.status(400).json({
      status: "error",
      message: "Tingkat PQ harus angka 1 sampai 6 atau kosong.",
    });
  }

  const normalizedDivisiIds = Array.isArray(divisi_ids)
    ? [
        ...new Set(
          divisi_ids.map(Number).filter((n) => Number.isInteger(n) && n > 0),
        ),
      ]
    : [];

  let connection;
  try {
    connection = await db.getConnection();
    await connection.beginTransaction();

    const [result] = await connection.query(
      `INSERT INTO Tabel_Anggota (nama, nim, no_trik, fakultas, jurusan, angkatan, no_telepon, status, tingkat_pq)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        String(nama).trim(),
        String(nim).trim(),
        no_trik ? String(no_trik).trim().slice(0, 30) : null,
        fakultas ? String(fakultas).trim().slice(0, 100) : null,
        jurusan ? String(jurusan).trim() : null,
        parsedAngkatan,
        no_telepon ? String(no_telepon).trim() : null,
        parsedStatus,
        parsedPq,
      ],
    );

    const anggotaId = result.insertId;
    for (const divId of normalizedDivisiIds) {
      await connection.query(
        "INSERT IGNORE INTO Tabel_Anggota_Divisi (id_anggota, id_divisi) VALUES (?, ?)",
        [anggotaId, divId],
      );
    }

    await connection.commit();
    res.status(201).json({
      status: "success",
      message: "Anggota berhasil ditambahkan.",
      data: { id_anggota: anggotaId },
    });
  } catch (error) {
    if (connection) await connection.rollback();
    if (error && error.code === "ER_DUP_ENTRY") {
      return res.status(409).json({
        status: "error",
        message: "NIM atau No. TRIK sudah terdaftar pada anggota lain.",
      });
    }
    next(error);
  } finally {
    if (connection) connection.release();
  }
};

exports.updateAnggota = async (req, res, next) => {
  const anggotaId = Number(req.params.id);
  const {
    nama,
    nim,
    jurusan,
    angkatan,
    no_telepon,
    no_trik,
    fakultas,
    status,
    tingkat_pq,
    divisi_ids,
  } = req.body;

  if (!anggotaId || Number.isNaN(anggotaId)) {
    return res
      .status(400)
      .json({ status: "error", message: "ID anggota tidak valid." });
  }
  if (!nama || !nim || !angkatan) {
    return res.status(400).json({
      status: "error",
      message: "Nama, NIM, dan angkatan wajib diisi.",
    });
  }

  const parsedAngkatan = Number(angkatan);
  if (
    !Number.isInteger(parsedAngkatan) ||
    parsedAngkatan < 1988 ||
    parsedAngkatan > 2100
  ) {
    return res
      .status(400)
      .json({ status: "error", message: "Angkatan tidak valid." });
  }

  const parsedStatus =
    status && VALID_STATUSES.includes(status) ? status : "Aktif";
  const parsedPq = parseTingkatPqInput(tingkat_pq);
  if (Number.isNaN(parsedPq)) {
    return res.status(400).json({
      status: "error",
      message: "Tingkat PQ harus angka 1 sampai 6 atau kosong.",
    });
  }

  let connection;
  try {
    connection = await db.getConnection();
    await connection.beginTransaction();

    const [result] = await connection.query(
      `UPDATE Tabel_Anggota
       SET nama = ?, nim = ?, no_trik = ?, fakultas = ?, jurusan = ?, angkatan = ?, no_telepon = ?, status = ?, tingkat_pq = ?
       WHERE id_anggota = ?`,
      [
        String(nama).trim(),
        String(nim).trim(),
        no_trik ? String(no_trik).trim().slice(0, 30) : null,
        fakultas ? String(fakultas).trim().slice(0, 100) : null,
        jurusan ? String(jurusan).trim() : null,
        parsedAngkatan,
        no_telepon ? String(no_telepon).trim() : null,
        parsedStatus,
        parsedPq,
        anggotaId,
      ],
    );

    if (result.affectedRows === 0) {
      await connection.rollback();
      return res
        .status(404)
        .json({ status: "error", message: "Anggota tidak ditemukan." });
    }

    if (Array.isArray(divisi_ids)) {
      const normalizedDivisiIds = [
        ...new Set(
          divisi_ids.map(Number).filter((n) => Number.isInteger(n) && n > 0),
        ),
      ];
      await connection.query(
        "DELETE FROM Tabel_Anggota_Divisi WHERE id_anggota = ?",
        [anggotaId],
      );
      for (const divId of normalizedDivisiIds) {
        await connection.query(
          "INSERT IGNORE INTO Tabel_Anggota_Divisi (id_anggota, id_divisi) VALUES (?, ?)",
          [anggotaId, divId],
        );
      }
    }

    await connection.commit();
    res.json({
      status: "success",
      message: "Data anggota berhasil diperbarui.",
    });
  } catch (error) {
    if (connection) await connection.rollback();
    if (error && error.code === "ER_DUP_ENTRY") {
      return res.status(409).json({
        status: "error",
        message: "NIM atau No. TRIK sudah digunakan anggota lain.",
      });
    }
    next(error);
  } finally {
    if (connection) connection.release();
  }
};

exports.updateStatus = async (req, res, next) => {
  const anggotaId = Number(req.params.id);
  const { status } = req.body;

  if (!anggotaId || Number.isNaN(anggotaId)) {
    return res
      .status(400)
      .json({ status: "error", message: "ID anggota tidak valid." });
  }
  if (!status || !VALID_STATUSES.includes(status)) {
    return res.status(400).json({
      status: "error",
      message: `Status tidak valid. Pilih salah satu: ${VALID_STATUSES.join(", ")}.`,
    });
  }

  let connection;
  try {
    connection = await db.getConnection();
    const [result] = await connection.query(
      "UPDATE Tabel_Anggota SET status = ? WHERE id_anggota = ?",
      [status, anggotaId],
    );
    if (result.affectedRows === 0) {
      return res
        .status(404)
        .json({ status: "error", message: "Anggota tidak ditemukan." });
    }
    res.json({ status: "success", message: "Status anggota diperbarui." });
  } catch (error) {
    next(error);
  } finally {
    if (connection) connection.release();
  }
};

async function processAnggotaImport({ parsed, dryRun, extraMeta, connection, res }) {
  if (parsed.totalRows > 1000) {
    return res.status(400).json({
      status: 'error',
      message: 'Maksimal 1.000 baris anggota per kali import.'
    });
  }

  if (dryRun) {
    return res.json({
      status: 'success',
      data: {
        dryRun: true,
        ...extraMeta,
        totalRows: parsed.totalRows,
        validCount: parsed.validRows.length,
        errorCount: parsed.errors.length,
        ignoredColumns: parsed.ignoredColumns || [],
        preview: parsed.validRows.slice(0, 50),
        errors: parsed.errors
      }
    });
  }

  if (parsed.validRows.length === 0) {
    return res.status(400).json({
      status: 'error',
      message: 'Tidak ada baris valid untuk diimpor.',
      data: { errors: parsed.errors }
    });
  }

  await connection.beginTransaction();

  let inserted = 0;
  let updated = 0;

  for (const row of parsed.validRows) {
    let existing = [];
    const [byNim] = await connection.query(
      'SELECT id_anggota FROM Tabel_Anggota WHERE nim = ?',
      [row.nim]
    );
    existing = byNim;

    if (existing.length === 0 && row.no_trik) {
      const [byTrik] = await connection.query(
        'SELECT id_anggota FROM Tabel_Anggota WHERE no_trik = ?',
        [row.no_trik]
      );
      existing = byTrik;
    }

    let anggotaId;
    if (existing.length > 0) {
      anggotaId = existing[0].id_anggota;
      await connection.query(
        `UPDATE Tabel_Anggota
         SET nama = ?, nim = ?, no_trik = COALESCE(?, no_trik), fakultas = COALESCE(?, fakultas),
             jurusan = COALESCE(?, jurusan), no_telepon = COALESCE(?, no_telepon),
             angkatan = ?, status = ?, tingkat_pq = ?
         WHERE id_anggota = ?`,
        [
          row.nama,
          row.nim,
          row.no_trik,
          row.fakultas,
          row.jurusan,
          row.no_telepon,
          row.angkatan,
          row.status,
          row.tingkat_pq,
          anggotaId
        ]
      );
      updated += 1;
    } else {
      const [ins] = await connection.query(
        `INSERT INTO Tabel_Anggota (nama, nim, no_trik, fakultas, jurusan, no_telepon, angkatan, status, tingkat_pq)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          row.nama,
          row.nim,
          row.no_trik,
          row.fakultas,
          row.jurusan,
          row.no_telepon,
          row.angkatan,
          row.status,
          row.tingkat_pq
        ]
      );
      anggotaId = ins.insertId;
      inserted += 1;
    }

    if (row.has_divisi_column) {
      await connection.query('DELETE FROM Tabel_Anggota_Divisi WHERE id_anggota = ?', [anggotaId]);
      for (const divId of row.divisi_ids) {
        await connection.query(
          'INSERT IGNORE INTO Tabel_Anggota_Divisi (id_anggota, id_divisi) VALUES (?, ?)',
          [anggotaId, divId]
        );
      }
    }
  }

  await connection.commit();
  return res.json({
    status: 'success',
    message: `Import selesai: ${inserted} anggota baru, ${updated} diperbarui.`,
    data: {
      dryRun: false,
      ...extraMeta,
      inserted,
      updated,
      skippedErrors: parsed.errors.length,
      ignoredColumns: parsed.ignoredColumns || [],
      errors: parsed.errors
    }
  });
}

exports.importCsv = async (req, res, next) => {
  const { csvText, dryRun = true, defaultAngkatan, defaultStatus, defaultTingkatPq } = req.body;

  if (!csvText || typeof csvText !== 'string') {
    return res.status(400).json({ status: 'error', message: 'Konten CSV tidak boleh kosong.' });
  }

  let connection;
  try {
    connection = await db.getConnection();
    const [activeDivisions] = await connection.query(
      'SELECT id_divisi, nama_divisi FROM Tabel_Divisi WHERE aktif = TRUE ORDER BY id_divisi ASC'
    );

    const parsed = parseAnggotaCsv(csvText, activeDivisions, {
      defaults: { angkatan: defaultAngkatan, status: defaultStatus, tingkat_pq: defaultTingkatPq }
    });

    await processAnggotaImport({
      parsed,
      dryRun: Boolean(dryRun),
      extraMeta: { fileType: 'csv' },
      connection,
      res
    });
  } catch (error) {
    if (connection) {
      try {
        await connection.rollback();
      } catch {
        // Ignore rollback error
      }
    }
    next(error);
  } finally {
    if (connection) connection.release();
  }
};

exports.importFile = async (req, res, next) => {
  if (!req.file || !req.file.buffer) {
    return res.status(400).json({ status: 'error', message: 'File Excel (.xlsx) atau CSV wajib dipilih.' });
  }

  const dryRun = String(req.body.dryRun ?? 'true') !== 'false';
  const sheetName = req.body.sheetName ? String(req.body.sheetName).trim() : null;
  const defaults = {
    angkatan: req.body.defaultAngkatan || null,
    status: req.body.defaultStatus || 'Aktif',
    tingkat_pq: req.body.defaultTingkatPq || null
  };

  let connection;
  try {
    connection = await db.getConnection();
    const [activeDivisions] = await connection.query(
      'SELECT id_divisi, nama_divisi FROM Tabel_Divisi WHERE aktif = TRUE ORDER BY id_divisi ASC'
    );

    const lowerName = String(req.file.originalname || '').toLowerCase();
    let parsed;
    let extraMeta = {};

    if (lowerName.endsWith('.xlsx')) {
      let wb;
      try {
        wb = parseXlsxBuffer(req.file.buffer, sheetName);
      } catch (xlsxErr) {
        return res.status(400).json({ status: 'error', message: xlsxErr.message });
      }
      parsed = parseAnggotaMatrix(wb.rows, activeDivisions, {
        rowNumbers: wb.rowNumbers,
        defaults
      });
      extraMeta = {
        fileType: 'xlsx',
        sheetNames: wb.sheetNames,
        selectedSheet: wb.selectedSheet
      };
    } else if (lowerName.endsWith('.csv')) {
      const csvText = req.file.buffer.toString('utf8');
      parsed = parseAnggotaCsv(csvText, activeDivisions, { defaults });
      extraMeta = { fileType: 'csv' };
    } else {
      return res.status(400).json({
        status: 'error',
        message: 'Format file tidak didukung. Gunakan .xlsx atau .csv.'
      });
    }

    await processAnggotaImport({ parsed, dryRun, extraMeta, connection, res });
  } catch (error) {
    if (connection) {
      try {
        await connection.rollback();
      } catch {
        // Ignore rollback error
      }
    }
    if (error && error.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({
        status: 'error',
        message: 'Terdapat konflik NIM atau No. TRIK dengan data yang sudah tersimpan.'
      });
    }
    next(error);
  } finally {
    if (connection) connection.release();
  }
};
