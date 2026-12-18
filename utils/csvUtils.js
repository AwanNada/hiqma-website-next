const VALID_STATUSES = ["Cata", "Aktif", "Alumni", "Nonaktif"];

function normalizeKey(value) {
  return String(value || "")
    .toLowerCase()
    .replace(/['’`]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

const DIVISION_ALIASES = {
  tilawah: "tilawah",
  tahfidz: "tahfidz",
  tahfiz: "tahfidz",
  "syarhil quran": "syarhil quran",
  syarhil: "syarhil quran",
  shalawat: "shalawat",
  sholawat: "shalawat",
  hadrah: "hadrah",
  hadroh: "hadrah",
  qasidah: "qasidah",
  qosidah: "qasidah",
  marawis: "marawis",
  kaligrafi: "kaligrafi",
};

const HEADER_ALIASES = {
  nama: ["nama", "nama_lengkap"],
  no_trik: ["no_trik", "nomor_trik", "trik"],
  nim: ["nim"],
  fakultas: ["fakultas"],
  jurusan: ["jurusan", "program_studi", "prodi", "jurusan_program_studi"],
  no_telepon: [
    "no_telepon",
    "no_wa",
    "no_whatsapp",
    "no_hp",
    "whatsapp",
    "telepon",
  ],
  angkatan: ["angkatan"],
  status: ["status"],
  tingkat_pq: ["tingkat_pq", "pq"],
  divisi: ["divisi", "divisi_peminatan"],
};

const IGNORE_ROW_NUM_HEADERS = new Set(["no", "nomor"]);

function normalizeDivisionName(raw) {
  const key = normalizeKey(raw);
  return DIVISION_ALIASES[key] || key;
}

function normalizeExcelNumberString(raw) {
  const str = String(raw ?? "").trim();
  if (!str) return "";
  if (/^[-+]?\d+(?:\.\d+)?e[+-]?\d+$/i.test(str)) {
    const num = Number(str);
    if (Number.isFinite(num)) {
      return num.toFixed(0);
    }
  }
  if (/^\d+\.0+$/.test(str)) {
    return str.replace(/\.0+$/, "");
  }
  return str;
}

function normalizePhoneNumber(raw) {
  const cleaned = normalizeExcelNumberString(raw).replace(/[\s\-().]/g, "");
  if (!cleaned) return null;
  if (/^8\d{8,12}$/.test(cleaned)) {
    return `0${cleaned}`;
  }
  if (/^\+62\d{8,13}$/.test(cleaned)) {
    return `0${cleaned.slice(3)}`;
  }
  if (/^62\d{9,13}$/.test(cleaned)) {
    return `0${cleaned.slice(2)}`;
  }
  return cleaned.slice(0, 20);
}

function extractAngkatanFromNoTrik(noTrik) {
  const match = String(noTrik || "")
    .trim()
    .match(/^HQ\.(\d{2})\./i);
  if (!match) return null;
  return 2000 + Number(match[1]);
}

function detectDelimiter(headerLine) {
  let commaCount = 0;
  let semiCount = 0;
  let inQuotes = false;

  for (let i = 0; i < headerLine.length; i += 1) {
    const ch = headerLine[i];
    if (ch === '"') {
      inQuotes = !inQuotes;
    } else if (!inQuotes) {
      if (ch === ",") commaCount += 1;
      if (ch === ";") semiCount += 1;
    }
  }

  return semiCount > commaCount ? ";" : ",";
}

function parseCsvMatrix(text) {
  const cleaned = String(text || "").replace(/^\uFEFF/, "");
  const firstNewline = cleaned.search(/\r?\n/);
  const firstLine =
    firstNewline === -1 ? cleaned : cleaned.slice(0, firstNewline);
  const delimiter = detectDelimiter(firstLine);

  const rows = [];
  let row = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < cleaned.length; i += 1) {
    const ch = cleaned[i];

    if (inQuotes) {
      if (ch === '"') {
        if (cleaned[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(field.trim());
      field = "";
    } else if (ch === "\r" || ch === "\n") {
      if (ch === "\r" && cleaned[i + 1] === "\n") {
        i += 1;
      }
      row.push(field.trim());
      field = "";
      if (row.some((cell) => cell !== "")) {
        rows.push(row);
      }
      row = [];
    } else {
      field += ch;
    }
  }

  if (field !== "" || row.length > 0) {
    row.push(field.trim());
    if (row.some((cell) => cell !== "")) {
      rows.push(row);
    }
  }

  return { delimiter, rows };
}

function parseTingkatPq(raw) {
  if (
    raw === undefined ||
    raw === null ||
    String(raw).trim() === "" ||
    String(raw).trim() === "-"
  ) {
    return { ok: true, value: null };
  }
  const match = String(raw)
    .trim()
    .match(/^(?:pq\s*)?([1-6])$/i);
  if (!match) {
    return { ok: false, value: null };
  }
  return { ok: true, value: Number(match[1]) };
}

function parseStatus(raw, fallbackStatus = "Aktif") {
  if (!raw || String(raw).trim() === "") {
    const validFallback = VALID_STATUSES.includes(fallbackStatus)
      ? fallbackStatus
      : "Aktif";
    return { ok: true, value: validFallback };
  }
  const lowered = String(raw).trim().toLowerCase();
  const found = VALID_STATUSES.find((s) => s.toLowerCase() === lowered);
  if (!found) {
    return { ok: false, value: null };
  }
  return { ok: true, value: found };
}

function buildHeaderMap(headerRow) {
  const canonicalByAlias = new Map();
  for (const [canonical, aliases] of Object.entries(HEADER_ALIASES)) {
    for (const alias of aliases) {
      canonicalByAlias.set(alias, canonical);
    }
  }

  const colIndex = {};
  const ignoredColumns = [];

  headerRow.forEach((rawLabel, idx) => {
    const label = String(rawLabel || "").trim();
    if (!label) return;
    const normalized = normalizeKey(label).replace(/\s+/g, "_");
    const canonical = canonicalByAlias.get(normalized);
    if (canonical) {
      if (colIndex[canonical] === undefined) {
        colIndex[canonical] = idx;
      }
    } else if (!IGNORE_ROW_NUM_HEADERS.has(normalized)) {
      ignoredColumns.push(label);
    }
  });

  return { colIndex, ignoredColumns };
}

function findHeaderRowIndex(rows) {
  const maxScan = Math.min(rows.length, 10);
  for (let i = 0; i < maxScan; i += 1) {
    const { colIndex } = buildHeaderMap(rows[i]);
    if (
      colIndex.nama !== undefined &&
      (colIndex.nim !== undefined ||
        colIndex.no_trik !== undefined ||
        colIndex.divisi !== undefined)
    ) {
      return i;
    }
  }
  return 0;
}

function parseAnggotaMatrix(rows, activeDivisions, options = {}) {
  const { delimiter = ",", rowNumbers = null, defaults = {} } = options;

  if (!Array.isArray(rows) || rows.length < 2) {
    return {
      totalRows: 0,
      validRows: [],
      errors: [
        {
          line: 1,
          message: "File harus memiliki baris header dan minimal 1 baris data.",
        },
      ],
      ignoredColumns: [],
    };
  }

  const headerIdx = findHeaderRowIndex(rows);
  const { colIndex, ignoredColumns } = buildHeaderMap(rows[headerIdx]);
  const headerLineNumber = rowNumbers ? rowNumbers[headerIdx] : headerIdx + 1;

  const missingCols = ["nama", "nim"].filter((c) => colIndex[c] === undefined);
  if (missingCols.length > 0) {
    return {
      totalRows: Math.max(0, rows.length - headerIdx - 1),
      validRows: [],
      errors: [
        {
          line: headerLineNumber,
          message: `Kolom wajib tidak ditemukan di header: ${missingCols.join(", ")}.`,
        },
      ],
      ignoredColumns,
    };
  }

  const defaultAngkatan = defaults.angkatan ? Number(defaults.angkatan) : null;
  const defaultStatus = VALID_STATUSES.includes(defaults.status)
    ? defaults.status
    : "Aktif";
  const defaultPqParsed = parseTingkatPq(defaults.tingkat_pq);
  const defaultPq = defaultPqParsed.ok ? defaultPqParsed.value : null;

  const divLookup = new Map();
  for (const div of activeDivisions || []) {
    divLookup.set(normalizeDivisionName(div.nama_divisi), {
      id_divisi: Number(div.id_divisi),
      nama_divisi: div.nama_divisi,
    });
  }

  const validRows = [];
  const errors = [];
  const seenNims = new Set();
  const seenTriks = new Set();

  for (let i = headerIdx + 1; i < rows.length; i += 1) {
    const lineNum = rowNumbers ? rowNumbers[i] : i + 1;
    const cols = rows[i];
    const get = (name) =>
      colIndex[name] !== undefined
        ? String(cols[colIndex[name]] || "").trim()
        : "";

    const nama = get("nama");
    const noTrik = get("no_trik") || null;
    const nim = normalizeExcelNumberString(get("nim"));
    const fakultas = get("fakultas") || null;
    const jurusan = get("jurusan") || null;
    const noTelepon = normalizePhoneNumber(get("no_telepon"));
    const angkatanRaw = normalizeExcelNumberString(get("angkatan"));
    const statusRaw = get("status");
    const pqRaw = get("tingkat_pq");
    const divisiRaw = get("divisi");

    const rowErrors = [];
    if (!nama) rowErrors.push("nama kosong");
    if (!nim) rowErrors.push("nim kosong");

    let angkatan = angkatanRaw ? Number(angkatanRaw) : null;
    if (!angkatan && noTrik) {
      angkatan = extractAngkatanFromNoTrik(noTrik);
    }
    if (!angkatan && defaultAngkatan) {
      angkatan = defaultAngkatan;
    }
    if (
      !angkatan ||
      !Number.isInteger(angkatan) ||
      angkatan < 1988 ||
      angkatan > 2100
    ) {
      rowErrors.push(`angkatan tidak valid (${angkatanRaw || "kosong"})`);
    }

    const statusParsed = parseStatus(statusRaw, defaultStatus);
    if (!statusParsed.ok) {
      rowErrors.push(`status tidak valid (${statusRaw})`);
    }

    const pqParsed = pqRaw
      ? parseTingkatPq(pqRaw)
      : { ok: true, value: defaultPq };
    if (!pqParsed.ok) {
      rowErrors.push(`tingkat_pq harus 1-6 atau kosong (${pqRaw})`);
    }

    const divisiIds = [];
    const divisiNames = [];
    if (divisiRaw) {
      const splitPattern = delimiter === ";" ? /[|,]+/ : /[;|]+/;
      const tokens = divisiRaw
        .split(splitPattern)
        .map((t) => t.trim())
        .filter(Boolean);

      for (const token of tokens) {
        const matched = divLookup.get(normalizeDivisionName(token));
        if (!matched) {
          rowErrors.push(`divisi tidak dikenal (${token})`);
        } else if (!divisiIds.includes(matched.id_divisi)) {
          divisiIds.push(matched.id_divisi);
          divisiNames.push(matched.nama_divisi);
        }
      }
    }

    if (nim) {
      const nimKey = nim.toLowerCase();
      if (seenNims.has(nimKey)) {
        rowErrors.push(`NIM duplikat di dalam file (${nim})`);
      } else {
        seenNims.add(nimKey);
      }
    }

    if (noTrik) {
      const trikKey = noTrik.toLowerCase();
      if (seenTriks.has(trikKey)) {
        rowErrors.push(`No. TRIK duplikat di dalam file (${noTrik})`);
      } else {
        seenTriks.add(trikKey);
      }
    }

    if (rowErrors.length > 0) {
      errors.push({
        line: lineNum,
        nim: nim || "-",
        nama: nama || "-",
        message: rowErrors.join("; "),
      });
    } else {
      validRows.push({
        line: lineNum,
        nama,
        no_trik: noTrik,
        nim,
        fakultas,
        jurusan,
        no_telepon: noTelepon,
        angkatan,
        status: statusParsed.value,
        tingkat_pq: pqParsed.value,
        divisi_ids: divisiIds,
        divisi_names: divisiNames,
        has_divisi_column: colIndex.divisi !== undefined,
      });
    }
  }

  return {
    totalRows: Math.max(0, rows.length - headerIdx - 1),
    validRows,
    errors,
    ignoredColumns,
  };
}

function parseAnggotaCsv(csvText, activeDivisions, options = {}) {
  const { delimiter, rows } = parseCsvMatrix(csvText);
  return parseAnggotaMatrix(rows, activeDivisions, { ...options, delimiter });
}

function sanitizeCsvCell(value) {
  let str = value === null || value === undefined ? "" : String(value);
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function buildCsv(headers, rows) {
  const lines = [headers.map(sanitizeCsvCell).join(",")];
  for (const row of rows) {
    lines.push(row.map(sanitizeCsvCell).join(","));
  }
  return `\uFEFF${lines.join("\r\n")}\r\n`;
}

module.exports = {
  VALID_STATUSES,
  normalizeDivisionName,
  normalizeExcelNumberString,
  normalizePhoneNumber,
  extractAngkatanFromNoTrik,
  parseCsvMatrix,
  parseAnggotaMatrix,
  parseAnggotaCsv,
  sanitizeCsvCell,
  buildCsv,
};
