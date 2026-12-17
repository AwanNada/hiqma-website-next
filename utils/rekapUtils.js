const { buildCsv } = require('./csvUtils');

const VALID_ATTENDANCE_STATUSES = ['Hadir', 'Izin', 'Sakit', 'Alpha'];

function computeRekapSummary(totalPertemuan, rawRows) {
  const safeTotal = Math.max(0, Number(totalPertemuan) || 0);

  const items = (rawRows || []).map((row) => {
    const hadir = Number(row.hadir) || 0;
    const izin = Number(row.izin) || 0;
    const sakit = Number(row.sakit) || 0;
    const alpha = Number(row.alpha) || 0;
    const totalTercatat = hadir + izin + sakit + alpha;
    const belumDiisi = Math.max(0, safeTotal - totalTercatat);
    const persentaseHadir = safeTotal > 0 ? Math.round((hadir / safeTotal) * 1000) / 10 : 0;

    return {
      id_anggota: row.id_anggota,
      nama: row.nama,
      nim: row.nim,
      angkatan: row.angkatan,
      status_anggota: row.status_anggota || row.status || 'Aktif',
      hadir,
      izin,
      sakit,
      alpha,
      belum_diisi: belumDiisi,
      persentase_hadir: persentaseHadir
    };
  });

  const rataRataKehadiran =
    items.length > 0 && safeTotal > 0
      ? Math.round((items.reduce((sum, item) => sum + item.persentase_hadir, 0) / items.length) * 10) / 10
      : 0;

  return {
    total_pertemuan: safeTotal,
    total_anggota: items.length,
    rata_rata_kehadiran: rataRataKehadiran,
    items
  };
}

function buildRekapCsv(summary) {
  const headers = [
    'No',
    'NIM',
    'Nama',
    'Angkatan',
    'Status Anggota',
    'Total Pertemuan',
    'Hadir',
    'Izin',
    'Sakit',
    'Alpha',
    'Belum Diisi',
    'Persentase Hadir (%)'
  ];

  const rows = (summary.items || []).map((item, idx) => [
    idx + 1,
    item.nim,
    item.nama,
    item.angkatan,
    item.status_anggota,
    summary.total_pertemuan,
    item.hadir,
    item.izin,
    item.sakit,
    item.alpha,
    item.belum_diisi,
    item.persentase_hadir
  ]);

  return buildCsv(headers, rows);
}

module.exports = {
  VALID_ATTENDANCE_STATUSES,
  computeRekapSummary,
  buildRekapCsv
};
