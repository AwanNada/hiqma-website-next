const test = require('node:test');
const assert = require('node:assert/strict');
const { computeRekapSummary, buildRekapCsv } = require('../utils/rekapUtils');

test('computeRekapSummary computes percentages cleanly and avoids NaN on zero sessions', () => {
  const zeroSummary = computeRekapSummary(0, [
    { id_anggota: 1, nama: 'Budi', nim: '1124001', angkatan: 2024, status_anggota: 'Aktif', hadir: 0, izin: 0, sakit: 0, alpha: 0 }
  ]);
  assert.equal(zeroSummary.total_pertemuan, 0);
  assert.equal(zeroSummary.rata_rata_kehadiran, 0);
  assert.equal(zeroSummary.items[0].persentase_hadir, 0);
  assert.equal(Number.isNaN(zeroSummary.items[0].persentase_hadir), false);

  const summary = computeRekapSummary(7, [
    { id_anggota: 1, nama: 'Aisyah', nim: '1124001', angkatan: 2024, status_anggota: 'Aktif', hadir: 6, izin: 1, sakit: 0, alpha: 0 },
    { id_anggota: 2, nama: 'Fajar', nim: '1124002', angkatan: 2024, status_anggota: 'Cata', hadir: 3, izin: 0, sakit: 1, alpha: 2 }
  ]);

  assert.equal(summary.total_pertemuan, 7);
  assert.equal(summary.total_anggota, 2);
  assert.equal(summary.items[0].persentase_hadir, 85.7);
  assert.equal(summary.items[0].belum_diisi, 0);
  assert.equal(summary.items[1].persentase_hadir, 42.9);
  assert.equal(summary.items[1].belum_diisi, 1);
  assert.equal(summary.rata_rata_kehadiran, 64.3);

  const csv = buildRekapCsv(summary);
  assert.ok(csv.includes('Persentase Hadir (%)'));
  assert.ok(csv.includes('Aisyah'));
  assert.ok(csv.includes('85.7'));
});
