(function () {
  let initialized = false;

  function applyPresetDays(days) {
    const today = new Date();
    const from = new Date(today.getTime() - days * 24 * 60 * 60 * 1000);
    document.getElementById('rekap-dari').value = window.AdminApp.formatIsoDate(from);
    document.getElementById('rekap-sampai').value = window.AdminApp.formatIsoDate(today);
    loadRekap();
  }

  function configureScope() {
    const user = window.AdminApp.state.user;
    const divs = window.AdminApp.state.divisions || [];
    const jenisEl = document.getElementById('rekap-jenis');
    const divisiEl = document.getElementById('rekap-divisi');

    if (divisiEl) {
      divisiEl.innerHTML =
        '<option value="">Semua Divisi</option>' +
        divs.map((d) => `<option value="${d.id_divisi}">${window.AdminApp.escapeHtml(d.nama_divisi)}</option>`).join('');
    }

    if (user?.role === 'dpk') {
      jenisEl.value = 'PQ';
      jenisEl.disabled = true;
    } else if (user?.role === 'pmb') {
      jenisEl.value = 'PD';
      jenisEl.disabled = true;
    } else if (user?.role === 'divisi') {
      jenisEl.value = 'PD';
      jenisEl.disabled = true;
      divisiEl.value = String(user.id_divisi || '');
      divisiEl.disabled = true;
    } else {
      jenisEl.disabled = false;
      divisiEl.disabled = false;
    }

    syncFilterControls();
  }

  function syncFilterControls() {
    const jenis = document.getElementById('rekap-jenis')?.value;
    document.getElementById('rekap-divisi-wrap')?.classList.toggle('hidden', jenis !== 'PD');
    document.getElementById('rekap-pq-wrap')?.classList.toggle('hidden', jenis !== 'PQ');
  }

  function buildQueryParams() {
    const params = new URLSearchParams();
    const jenis = document.getElementById('rekap-jenis')?.value || 'PD';
    const divisi = document.getElementById('rekap-divisi')?.value;
    const pq = document.getElementById('rekap-pq')?.value;
    const dari = document.getElementById('rekap-dari')?.value;
    const sampai = document.getElementById('rekap-sampai')?.value;

    params.set('jenis', jenis);
    if (jenis === 'PD' && divisi) params.set('id_divisi', divisi);
    if (jenis === 'PQ' && pq) params.set('tingkat_pq', pq);
    if (dari) params.set('dari', dari);
    if (sampai) params.set('sampai', sampai);
    return params;
  }

  async function loadRekap() {
    const tbody = document.getElementById('rekap-tbody');
    if (!tbody) return;
    tbody.innerHTML = '<tr><td colspan="9" class="p-8 text-center text-gray-400">Menghitung rekap evaluasi...</td></tr>';

    try {
      const params = buildQueryParams();
      const { data } = await window.AdminApp.apiFetch(`/api/absensi/rekap?${params.toString()}`);
      const summary = data.data.summary;

      document.getElementById('rekap-stat-pertemuan').textContent = summary.total_pertemuan;
      document.getElementById('rekap-stat-anggota').textContent = summary.total_anggota;
      document.getElementById('rekap-stat-persen').textContent = `${summary.rata_rata_kehadiran}%`;

      if (summary.items.length === 0) {
        tbody.innerHTML = '<tr><td colspan="9" class="p-8 text-center text-gray-400">Belum ada data rekap untuk filter dan periode ini.</td></tr>';
        return;
      }

      tbody.innerHTML = summary.items
        .map((item, idx) => {
          const pctCls =
            item.persentase_hadir >= 75
              ? 'bg-green-50 text-green-700'
              : item.persentase_hadir >= 50
                ? 'bg-amber-50 text-amber-700'
                : 'bg-red-50 text-red-600';

          return `
            <tr class="hover:bg-gray-50 border-b border-gray-50">
              <td class="p-3.5 text-gray-400">${idx + 1}</td>
              <td class="p-3.5 font-mono text-[11px] text-gray-500">${window.AdminApp.escapeHtml(item.nim)}</td>
              <td class="p-3.5 font-bold text-hiqma-navy text-xs">${window.AdminApp.escapeHtml(item.nama)}</td>
              <td class="p-3.5 text-xs text-gray-600">${item.angkatan}</td>
              <td class="p-3.5 text-center font-bold text-green-700">${item.hadir}</td>
              <td class="p-3.5 text-center text-blue-700">${item.izin}</td>
              <td class="p-3.5 text-center text-amber-700">${item.sakit}</td>
              <td class="p-3.5 text-center text-red-600">${item.alpha}</td>
              <td class="p-3.5 text-right">
                <span class="px-2.5 py-1 rounded-lg font-bold text-[11px] ${pctCls}">${item.persentase_hadir}%</span>
              </td>
            </tr>`;
        })
        .join('');
    } catch (err) {
      tbody.innerHTML = `<tr><td colspan="9" class="p-8 text-center text-red-500">${window.AdminApp.escapeHtml(err.message)}</td></tr>`;
    }
  }

  async function exportCsv() {
    const btn = document.getElementById('rekap-export-btn');
    if (btn) {
      btn.disabled = true;
      btn.textContent = 'Mengunduh...';
    }

    try {
      const params = buildQueryParams();
      const { blob, response } = await window.AdminApp.apiFetch(`/api/absensi/rekap/export?${params.toString()}`);
      const disp = response.headers.get('content-disposition') || '';
      const match = disp.match(/filename="([^"]+)"/);
      const filename = match ? match[1] : `rekap-absensi-${window.AdminApp.formatIsoDate(new Date())}.csv`;
      window.AdminApp.downloadBlob(blob, filename);
    } catch (err) {
      alert(err.message);
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.textContent = 'Export CSV (Excel)';
      }
    }
  }

  function init() {
    configureScope();
    if (!initialized) {
      initialized = true;
      const today = new Date();
      const threeMonthsAgo = new Date(today.getTime() - 90 * 24 * 60 * 60 * 1000);
      document.getElementById('rekap-dari').value = window.AdminApp.formatIsoDate(threeMonthsAgo);
      document.getElementById('rekap-sampai').value = window.AdminApp.formatIsoDate(today);

      document.getElementById('rekap-jenis')?.addEventListener('change', () => {
        syncFilterControls();
        loadRekap();
      });
      ['rekap-divisi', 'rekap-pq', 'rekap-dari', 'rekap-sampai'].forEach((id) => {
        document.getElementById(id)?.addEventListener('change', loadRekap);
      });
    }
    loadRekap();
  }

  window.AdminRekap = {
    init,
    loadRekap,
    applyPresetDays,
    exportCsv
  };
})();
