const VALID_STATUSES = ['Cata', 'Aktif', 'Alumni', 'Nonaktif'];

function normalizeKey(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/['’`]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

const DIVISION_ALIASES = {
  tilawah: 'tilawah',
  tahfidz: 'tahfidz',
  tahfiz: 'tahfidz',
  'syarhil quran': 'syarhil quran',
  syarhil: 'syarhil quran',
  shalawat: 'shalawat',
  sholawat: 'shalawat',
  hadrah: 'hadrah',
  hadroh: 'hadrah',
  qasidah: 'qasidah',
  qosidah: 'qasidah',
  marawis: 'marawis',
  kaligrafi: 'kaligrafi'
};

function normalizeDivisionName(raw) {
  const key = normalizeKey(raw);
  return DIVISION_ALIASES[key] || key;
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
      if (ch === ',') commaCount += 1;
      if (ch === ';') semiCount += 1;
    }
  }

  return semiCount > commaCount ? ';' : ',';
}

function parseCsvMatrix(text) {
  const cleaned = String(text || '').replace(/^\uFEFF/, '');
  const firstNewline = cleaned.search(/\r?\n/);
  const firstLine = firstNewline === -1 ? cleaned : cleaned.slice(0, firstNewline);
  const delimiter = detectDelimiter(firstLine);

  const rows = [];
  let row = [];
  let field = '';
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
      field = '';
    } else if (ch === '\r' || ch === '\n') {
      if (ch === '\r' && cleaned[i + 1] === '\n') {
        i += 1;
      }
      row.push(field.trim());
      field = '';
      if (row.some((cell) => cell !== '')) {
        rows.push(row);
      }
      row = [];
    } else {
      field += ch;
    }
  }

  if (field !== '' || row.length > 0) {
    row.push(field.trim());
    if (row.some((cell) => cell !== '')) {
      rows.push(row);
    }
  }

  return { delimiter, rows };
}

function parseTingkatPq(raw) {
  if (raw === undefined || raw === null || String(raw).trim() === '' || String(raw).trim() === '-') {
    return { ok: true, value: null };
  }
  const match = String(raw).trim().match(/^(?:pq\s*)?([1-6])$/i);
  if (!match) {
    return { ok: false, value: null };
  }
  return { ok: true, value: Number(match[1]) };
}

function parseStatus(raw) {
  if (!raw || String(raw).trim() === '') {
    return { ok: true, value: 'Aktif' };
  }
  const lowered = String(raw).trim().toLowerCase();
  const found = VALID_STATUSES.find((s) => s.toLowerCase() === lowered);
  if (!found) {
    return { ok: false, value: null };
  }
  return { ok: true, value: found };
}

function parseAnggotaCsv(csvText, activeDivisions) {
  const { delimiter, rows } = parseCsvMatrix(csvText);
  if (rows.length < 2) {
    return {
      totalRows: 0,
      validRows: [],
      errors: [{ line: 1, message: 'CSV harus memiliki baris header dan minimal 1 baris data.' }]
    };
  }

  const headers = rows[0].map((h) => normalizeKey(h).replace(/\s+/g, '_'));
  const colIndex = {};
  headers.forEach((h, idx) => {
    colIndex[h] = idx;
  });

  const requiredCols = ['nama', 'nim', 'angkatan'];
  const missingCols = requiredCols.filter((c) => colIndex[c] === undefined);
  if (missingCols.length > 0) {
    return {
      totalRows: rows.length - 1,
      validRows: [],
      errors: [{ line: 1, message: `Kolom wajib tidak ditemukan di header CSV: ${missingCols.join(', ')}.` }]
    };
  }

  const divLookup = new Map();
  for (const div of activeDivisions || []) {
    divLookup.set(normalizeDivisionName(div.nama_divisi), {
      id_divisi: Number(div.id_divisi),
      nama_divisi: div.nama_divisi
    });
  }

  const validRows = [];
  const errors = [];
  const seenNims = new Set();

  for (let i = 1; i < rows.length; i += 1) {
    const lineNum = i + 1;
    const cols = rows[i];
    const get = (name) => (colIndex[name] !== undefined ? (cols[colIndex[name]] || '').trim() : '');

    const nama = get('nama');
    const nim = get('nim');
    const jurusan = get('jurusan') || null;
    const angkatanRaw = get('angkatan');
    const statusRaw = get('status');
    const pqRaw = get('tingkat_pq') || get('pq');
    const divisiRaw = get('divisi');

    const rowErrors = [];
    if (!nama) rowErrors.push('nama kosong');
    if (!nim) rowErrors.push('nim kosong');

    const angkatan = Number(angkatanRaw);
    if (!angkatanRaw || !Number.isInteger(angkatan) || angkatan < 1988 || angkatan > 2100) {
      rowErrors.push(`angkatan tidak valid (${angkatanRaw || 'kosong'})`);
    }

    const statusParsed = parseStatus(statusRaw);
    if (!statusParsed.ok) {
      rowErrors.push(`status tidak valid (${statusRaw})`);
    }

    const pqParsed = parseTingkatPq(pqRaw);
    if (!pqParsed.ok) {
      rowErrors.push(`tingkat_pq harus 1-6 atau kosong (${pqRaw})`);
    }

    const divisiIds = [];
    const divisiNames = [];
    if (divisiRaw) {
      const splitPattern = delimiter === ';' ? /[|,]+/ : /[;|]+/;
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
        rowErrors.push(`NIM duplikat di dalam file CSV (${nim})`);
      } else {
        seenNims.add(nimKey);
      }
    }

    if (rowErrors.length > 0) {
      errors.push({ line: lineNum, nim: nim || '-', nama: nama || '-', message: rowErrors.join('; ') });
    } else {
      validRows.push({
        line: lineNum,
        nama,
        nim,
        jurusan,
        angkatan,
        status: statusParsed.value,
        tingkat_pq: pqParsed.value,
        divisi_ids: divisiIds,
        divisi_names: divisiNames,
        has_divisi_column: colIndex.divisi !== undefined
      });
    }
  }

  return {
    totalRows: rows.length - 1,
    validRows,
    errors
  };
}

function sanitizeCsvCell(value) {
  let str = value === null || value === undefined ? '' : String(value);
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function buildCsv(headers, rows) {
  const lines = [headers.map(sanitizeCsvCell).join(',')];
  for (const row of rows) {
    lines.push(row.map(sanitizeCsvCell).join(','));
  }
  return `\uFEFF${lines.join('\r\n')}\r\n`;
}

module.exports = {
  VALID_STATUSES,
  normalizeDivisionName,
  parseCsvMatrix,
  parseAnggotaCsv,
  sanitizeCsvCell,
  buildCsv
};
