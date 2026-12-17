const test = require('node:test');
const assert = require('node:assert/strict');
const { parseAnggotaCsv, sanitizeCsvCell, buildCsv } = require('../utils/csvUtils');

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

test('parseAnggotaCsv supports multi-division (lintas divisi), aliases, and PQ levels', () => {
  const csv = [
    '\uFEFFnama,nim,jurusan,angkatan,status,tingkat_pq,divisi',
    'Ahmad Fauzi,1124001,Teknik Informatika,2024,Aktif,2,Tilawah;Syarhil',
    'Siti Rahmah,1125002,PAI,2025,Cata,PQ 1,Tahfiz;Sholawat;Hadroh'
  ].join('\r\n');

  const result = parseAnggotaCsv(csv, sampleDivisions);
  assert.equal(result.errors.length, 0);
  assert.equal(result.validRows.length, 2);

  assert.deepEqual(result.validRows[0].divisi_ids, [1, 3]);
  assert.equal(result.validRows[0].tingkat_pq, 2);
  assert.equal(result.validRows[0].status, 'Aktif');

  assert.deepEqual(result.validRows[1].divisi_ids, [2, 4, 5]);
  assert.equal(result.validRows[1].tingkat_pq, 1);
  assert.equal(result.validRows[1].status, 'Cata');
});

test('parseAnggotaCsv reports invalid rows, unknown divisions, and duplicate NIMs', () => {
  const csv = [
    'nama,nim,jurusan,angkatan,status,tingkat_pq,divisi',
    'Valid User,1124001,SI,2024,Aktif,3,Tilawah',
    'Duplicate User,1124001,SI,2024,Aktif,3,Tilawah',
    'Bad PQ,1124002,SI,2024,Aktif,9,Tilawah',
    'Bad Div,1124003,SI,2024,Aktif,2,DivisiTidakAda'
  ].join('\n');

  const result = parseAnggotaCsv(csv, sampleDivisions);
  assert.equal(result.validRows.length, 1);
  assert.equal(result.errors.length, 3);
  assert.ok(result.errors[0].message.includes('NIM duplikat'));
  assert.ok(result.errors[1].message.includes('tingkat_pq'));
  assert.ok(result.errors[2].message.includes('divisi tidak dikenal'));
});

test('sanitizeCsvCell and buildCsv prevent Excel formula injection and include UTF-8 BOM', () => {
  assert.equal(sanitizeCsvCell('=SUM(A1:A2)'), "'=SUM(A1:A2)");
  assert.equal(sanitizeCsvCell('+6281234'), "'+6281234");
  assert.equal(sanitizeCsvCell('Halo, "HIQMA"'), '"Halo, ""HIQMA"""');

  const output = buildCsv(['Nama', 'Catatan'], [['=CMD()', 'Normal']]);
  assert.ok(output.startsWith('\uFEFF'));
  assert.ok(output.includes("'=CMD(),Normal"));
});
