const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const ejs = require('ejs');
const {
  validateBookingStatusUpdate,
  validatePrestasiInput,
  validateBerandaPrestasiMode
} = require('../utils/securityUtils');
const { INITIAL_PRESTASI } = require('../utils/prestasiSeedData');
const { parseAnggotaMatrix } = require('../utils/csvUtils');
const { isZipBuffer, parseXlsxBuffer } = require('../utils/xlsxUtils');
const { requireRole } = require('../middleware/roleMiddleware');

const sampleDivisions = [
  { id_divisi: 1, nama_divisi: 'Tilawah' },
  { id_divisi: 2, nama_divisi: 'Tahfidz' },
  { id_divisi: 3, nama_divisi: "Syarhil Qur'an" },
  { id_divisi: 4, nama_divisi: 'Shalawat' },
  { id_divisi: 5, nama_divisi: 'Hadrah' },
  { id_divisi: 6, nama_divisi: 'Qasidah' },
  { id_divisi: 7, nama_divisi: 'Marawis' },
  { id_divisi: 8, nama_divisi: 'Kaligrafi' }
];

test('booking status, prestasi, and beranda mode validators enforce rules', () => {
  assert.equal(validateBookingStatusUpdate({ status: 'Diproses', catatan_admin: 'OK' }).ok, true);
  assert.equal(validateBookingStatusUpdate({ status: 'StatusAsing' }).ok, false);

  const validP = validatePrestasiInput({
    juara: 'Juara 1',
    kategori: 'MTQ Putra',
    event: 'MTQMN 2026',
    tahun: 2026,
    tingkat: 'Nasional',
    nama_peraih: 'Ahmad Fauzi',
    is_featured: 'true'
  });
  assert.equal(validP.ok, true);
  assert.equal(validP.data.is_featured, true);
  assert.equal(validatePrestasiInput({ juara: 'Juara 1', kategori: 'MTQ', event: 'X', tahun: 1900, tingkat: 'Nasional' }).ok, false);
  assert.equal(validatePrestasiInput({ juara: 'Juara 1', kategori: 'MTQ', event: 'X', tahun: 2026, tingkat: 'Antariksa' }).ok, false);

  assert.equal(validateBerandaPrestasiMode('unggulan').ok, true);
  assert.equal(validateBerandaPrestasiMode('terbaru').ok, true);
  assert.equal(validateBerandaPrestasiMode('acak').ok, false);
});

test('INITIAL_PRESTASI seed data has 79 valid entries and 3 featured highlights', () => {
  assert.equal(INITIAL_PRESTASI.length, 79);
  let featuredCount = 0;
  for (const item of INITIAL_PRESTASI) {
    const res = validatePrestasiInput(item);
    assert.equal(res.ok, true, `Seed invalid: ${item.event}`);
    if (item.is_featured) featuredCount += 1;
  }
  assert.equal(featuredCount, 3);
});

test('parseAnggotaMatrix parses HIQMA Excel layout (header row 3, scientific NIM, WA, Opsi A ignored columns)', () => {
  const rows = [
    ['', '', 'NO', 'FOTO', 'NAMA', 'NO TRIK', 'DIVISI', 'NO WA', 'FAKULTAS', 'PROGRAM STUDI', 'NIM', 'INSTAGRAM'],
    ['', '', '1', 'https://drive.google.com/a', 'Ade Lia', 'HQ.26.39.001', "Syarhil Qur'an", '8.8291911346E10', 'FDIKOM', 'Manajemen Dakwah', '1.26132003E9', '@ade'],
    ['', '', '2', 'https://drive.google.com/b', 'Budi', 'HQ.26.39.002', 'Tahfiz', '081234567890', 'Ushuluddin', 'IAT', '1.26132003E9', '@budi']
  ];

  const parsed = parseAnggotaMatrix(rows, sampleDivisions, {
    rowNumbers: [3, 4, 5],
    defaults: { status: 'Aktif', tingkat_pq: 1 }
  });

  assert.equal(parsed.totalRows, 2);
  assert.equal(parsed.validRows.length, 1);
  assert.equal(parsed.errors.length, 1);
  assert.equal(parsed.errors[0].line, 5);
  assert.ok(parsed.errors[0].message.includes('NIM duplikat'));

  const first = parsed.validRows[0];
  assert.equal(first.nim, '1261320030');
  assert.equal(first.no_trik, 'HQ.26.39.001');
  assert.equal(first.angkatan, 2026);
  assert.equal(first.no_telepon, '088291911346');
  assert.equal(first.fakultas, 'FDIKOM');
  assert.equal(first.jurusan, 'Manajemen Dakwah');
  assert.equal(first.tingkat_pq, 1);
  assert.deepEqual(first.divisi_ids, [3]);
  assert.deepEqual(parsed.ignoredColumns, ['FOTO', 'INSTAGRAM']);
});

test('xlsxUtils rejects non-ZIP buffers cleanly', () => {
  assert.equal(isZipBuffer(Buffer.from('bukan zip')), false);
  assert.throws(() => parseXlsxBuffer(Buffer.from('bukan zip')), /bukan dokumen Excel/i);
});

test('booking and prestasi admin roles allow super_admin, pmb, humas and block dpk/divisi', () => {
  const mw = requireRole('super_admin', 'pmb', 'humas');
  const run = (role) => {
    let status = 200;
    let passed = false;
    mw({ admin: { role } }, { status: (s) => ({ json: () => { status = s; } }) }, () => { passed = true; });
    return { status, passed };
  };

  assert.equal(run('super_admin').passed, true);
  assert.equal(run('pmb').passed, true);
  assert.equal(run('humas').passed, true);
  assert.equal(run('dpk').status, 403);
  assert.equal(run('divisi').status, 403);
});

test('prestasi.ejs and index.ejs render dynamic achievement containers safely', async () => {
  const prestasiHtml = await ejs.renderFile(path.join(__dirname, '..', 'views', 'pages', 'prestasi.ejs'));
  assert.ok(prestasiHtml.includes('id="stat-internasional"'));
  assert.ok(prestasiHtml.includes('id="prestasi-public-search"'));
  assert.ok(prestasiHtml.includes('/api/prestasi'));
  assert.ok(prestasiHtml.includes('function escapeHtml('));

  const indexHtml = await ejs.renderFile(path.join(__dirname, '..', 'views', 'pages', 'index.ejs'));
  assert.ok(indexHtml.includes('id="featured-achievements-grid"'));
  assert.ok(indexHtml.includes('/api/prestasi/featured'));
});