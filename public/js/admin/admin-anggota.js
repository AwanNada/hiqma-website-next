(function () {
  let initialized = false;
  let anggotaList = [];
  let pendingFile = null;
  let selectedSheetName = '';

  function canEditAnggota() {
    const role = window.AdminApp.state.user?.role;
    return ['super_admin', 'dpk', 'pmb'].includes(role);
  }

  function populateDivisionControls() {
    const divs = window.AdminApp.state.divisions || [];
    const filterSelect = document.getElementById('anggota-filter-divisi');
    const checkboxContainer = document.getElementById('anggota-divisi-checkboxes');
    const user = window.AdminApp.state.user;

    if (filterSelect) {
      if (user?.role === 'divisi') {
        filterSelect.innerHTML = `<option value="${user.id_divisi}">${window.AdminApp.escapeHtml(user.nama_divisi || 'Divisi Anda')}</option>`;
        filterSelect.disabled = true;
      } else {
        filterSelect.disabled = false;
        filterSelect.innerHTML =
          '<option value="">Semua Divisi</option>' +
          divs.map((d) => `<option value="${d.id_divisi}">${window.AdminApp.escapeHtml(d.nama_divisi)}</option>`).join('');
      }
    }

    if (checkboxContainer) {
      checkboxContainer.innerHTML = divs
        .map(
          (d) => `
          <label class="flex items-center gap-2 p-2 rounded-xl border border-gray-200 hover:border-hiqma-navy/40 cursor-pointer text-xs bg-gray-50">
            <input type="checkbox" name="anggota-divisi" value="${d.id_divisi}" class="rounded text-hiqma-navy focus:ring-hiqma-navy">
            <span class="font-medium text-gray-700">${window.AdminApp.escapeHtml(d.nama_divisi)}</span>
          </label>`
        )
        .join('');
    }
  }

  function renderStatusBadge(status) {
    const map = {
      Cata: 'bg-amber-50 text-amber-700',
      Aktif: 'bg-green-50 text-green-700',
      Alumni: 'bg-blue-50 text-blue-700',
      Nonaktif: 'bg-gray-100 text-gray-500'
    };
    const cls = map[status] || 'bg-gray-100 text-gray-600';
    return `<span class="px-2 py-1 rounded-md font-semibold text-[10px] ${cls}">${window.AdminApp.escapeHtml(status)}</span>`;
  }

  async function loadAnggota() {
    const tbody = document.getElementById('anggota-tbody');
    if (!tbody) return;
    tbody.innerHTML = '<tr><td colspan="7" class="p-8 text-center text-gray-400">Memuat data anggota...</td></tr>';

    const params = new URLSearchParams();
    const q = document.getElementById('anggota-search')?.value.trim();
    const divisi = document.getElementById('anggota-filter-divisi')?.value;
    const pq = document.getElementById('anggota-filter-pq')?.value;
    const status = document.getElementById('anggota-filter-status')?.value;

    if (q) params.set('q', q);
    if (divisi) params.set('divisi', divisi);
    if (pq) params.set('tingkat_pq', pq);
    if (status) params.set('status', status);

    try {
      const { data } = await window.AdminApp.apiFetch(`/api/anggota?${params.toString()}`);
      anggotaList = data.data || [];
      renderAnggotaTable();
    } catch (err) {
      tbody.innerHTML = `<tr><td colspan="7" class="p-8 text-center text-red-500">${window.AdminApp.escapeHtml(err.message)}</td></tr>`;
    }
  }

  function renderAnggotaTable() {
    const tbody = document.getElementById('anggota-tbody');
    const countEl = document.getElementById('anggota-count-label');
    if (countEl) countEl.textContent = `${anggotaList.length} anggota`;

    if (anggotaList.length === 0) {
      tbody.innerHTML = '<tr><td colspan="7" class="p-8 text-center text-gray-400">Belum ada data anggota yang cocok dengan filter.</td></tr>';
      return;
    }

    const esc = window.AdminApp.escapeHtml;
    const editable = canEditAnggota();
    tbody.innerHTML = anggotaList
      .map((a) => {
        const divBadges =
          a.divisi_names.length > 0
            ? a.divisi_names
                .map((n) => `<span class="inline-block px-2 py-0.5 rounded-md bg-hiqma-navy/5 text-hiqma-navy font-semibold text-[10px] mr-1 mb-1">${esc(n)}</span>`)
                .join('')
            : '<span class="text-gray-400 text-[10px]">-</span>';

        const pqBadge = a.tingkat_pq
          ? `<span class="px-2 py-0.5 rounded-md bg-hiqma-gold/20 text-hiqma-navy font-bold text-[10px]">PQ ${a.tingkat_pq}</span>`
          : '<span class="text-gray-400 text-[10px]">-</span>';

        const actionBtns = editable
          ? `<button type="button" onclick="window.AdminAnggota.openEdit(${a.id_anggota})" class="px-2.5 py-1 rounded-lg bg-gray-100 hover:bg-hiqma-navy hover:text-white text-gray-700 text-[11px] font-semibold transition-colors">Edit</button>`
          : '<span class="text-[10px] text-gray-400">Lihat saja</span>';

        const prodiLine = [a.fakultas, a.jurusan].filter(Boolean).join(' • ') || '-';

        return `
          <tr class="hover:bg-gray-50 border-b border-gray-50">
            <td class="p-3.5 font-mono text-[11px] text-gray-600">
              <div>${esc(a.nim)}</div>
              ${a.no_trik ? `<div class="text-[10px] text-hiqma-navy font-semibold">${esc(a.no_trik)}</div>` : ''}
            </td>
            <td class="p-3.5">
              <div class="font-bold text-hiqma-navy text-xs">${esc(a.nama)}</div>
              <div class="text-[10px] text-gray-400">${esc(prodiLine)}</div>
              ${a.no_telepon ? `<div class="text-[10px] text-gray-400 font-mono">WA: ${esc(a.no_telepon)}</div>` : ''}
            </td>
            <td class="p-3.5 text-xs text-gray-600">${a.angkatan}</td>
            <td class="p-3.5">${divBadges}</td>
            <td class="p-3.5">${pqBadge}</td>
            <td class="p-3.5">${renderStatusBadge(a.status)}</td>
            <td class="p-3.5 text-right">${actionBtns}</td>
          </tr>`;
      })
      .join('');
  }

  function openModal(anggota = null) {
    const modal = document.getElementById('anggota-modal');
    const form = document.getElementById('anggota-form');
    if (!modal || !form) return;

    form.reset();
    document.getElementById('anggota-edit-id').value = anggota ? anggota.id_anggota : '';
    document.getElementById('anggota-modal-title').textContent = anggota ? 'Edit Data Anggota' : 'Tambah Anggota Baru';

    if (anggota) {
      document.getElementById('anggota-nama').value = anggota.nama || '';
      document.getElementById('anggota-nim').value = anggota.nim || '';
      document.getElementById('anggota-no-trik').value = anggota.no_trik || '';
      document.getElementById('anggota-no-wa').value = anggota.no_telepon || '';
      document.getElementById('anggota-fakultas').value = anggota.fakultas || '';
      document.getElementById('anggota-jurusan').value = anggota.jurusan || '';
      document.getElementById('anggota-angkatan').value = anggota.angkatan || '';
      document.getElementById('anggota-status').value = anggota.status || 'Aktif';
      document.getElementById('anggota-pq').value = anggota.tingkat_pq || '';
      document.querySelectorAll('input[name="anggota-divisi"]').forEach((cb) => {
        cb.checked = (anggota.divisi_ids || []).includes(Number(cb.value));
      });
    } else {
      document.getElementById('anggota-angkatan').value = new Date().getFullYear();
      document.getElementById('anggota-status').value = 'Aktif';
    }

    modal.classList.remove('hidden');
  }

  function closeModal() {
    document.getElementById('anggota-modal')?.classList.add('hidden');
  }

  async function handleFormSubmit(event) {
    event.preventDefault();
    const submitBtn = document.getElementById('anggota-submit-btn');
    submitBtn.disabled = true;
    submitBtn.textContent = 'Menyimpan...';

    const editId = document.getElementById('anggota-edit-id').value;
    const divisiIds = Array.from(document.querySelectorAll('input[name="anggota-divisi"]:checked')).map((cb) =>
      Number(cb.value)
    );

    const payload = {
      nama: document.getElementById('anggota-nama').value.trim(),
      nim: document.getElementById('anggota-nim').value.trim(),
      no_trik: document.getElementById('anggota-no-trik').value.trim() || null,
      no_telepon: document.getElementById('anggota-no-wa').value.trim() || null,
      fakultas: document.getElementById('anggota-fakultas').value.trim() || null,
      jurusan: document.getElementById('anggota-jurusan').value.trim() || null,
      angkatan: Number(document.getElementById('anggota-angkatan').value),
      status: document.getElementById('anggota-status').value,
      tingkat_pq: document.getElementById('anggota-pq').value ? Number(document.getElementById('anggota-pq').value) : null,
      divisi_ids: divisiIds
    };

    try {
      const url = editId ? `/api/anggota/${editId}` : '/api/anggota';
      const method = editId ? 'PUT' : 'POST';
      await window.AdminApp.apiFetch(url, { method, body: JSON.stringify(payload) });
      closeModal();
      loadAnggota();
    } catch (err) {
      alert(err.message);
    } finally {
      submitBtn.disabled = false;
      submitBtn.textContent = 'Simpan Anggota';
    }
  }

  function downloadTemplate() {
    const sample =
      '\uFEFFnama,no_trik,nim,fakultas,program_studi,no_wa,angkatan,status,tingkat_pq,divisi\r\n' +
      'Ahmad Fauzi,HQ.26.39.001,1261320001,Sains dan Teknologi,Teknik Informatika,081234567890,2026,Aktif,2,Tilawah;Syarhil Qur\'an\r\n' +
      'Siti Rahmah,HQ.26.39.002,1261320002,Ilmu Tarbiyah dan Keguruan,Pendidikan Agama Islam,081234567891,2026,Cata,1,Shalawat\r\n';
    window.AdminApp.downloadTextFile('template-anggota-hiqma.csv', sample);
  }

  function openCsvModal() {
    pendingFile = null;
    selectedSheetName = '';
    const input = document.getElementById('csv-file-input');
    if (input) input.value = '';
    const sheetWrap = document.getElementById('csv-sheet-wrap');
    if (sheetWrap) sheetWrap.classList.add('hidden');
    const previewBox = document.getElementById('csv-preview-box');
    if (previewBox) {
      previewBox.innerHTML = '<p class="text-xs text-gray-400">Pilih file <strong>.xlsx</strong> atau <strong>.csv</strong> untuk melihat pratinjau & validasi sebelum disimpan.</p>';
    }
    const commitBtn = document.getElementById('csv-commit-btn');
    if (commitBtn) commitBtn.disabled = true;
    document.getElementById('csv-import-modal')?.classList.remove('hidden');
  }

  function closeCsvModal() {
    document.getElementById('csv-import-modal')?.classList.add('hidden');
  }

  function buildImportFormData(dryRun) {
    const formData = new FormData();
    formData.append('file', pendingFile);
    formData.append('dryRun', String(dryRun));
    if (selectedSheetName) {
      formData.append('sheetName', selectedSheetName);
    }
    const defAngkatan = document.getElementById('csv-default-angkatan')?.value.trim();
    const defStatus = document.getElementById('csv-default-status')?.value;
    const defPq = document.getElementById('csv-default-pq')?.value;
    if (defAngkatan) formData.append('defaultAngkatan', defAngkatan);
    if (defStatus) formData.append('defaultStatus', defStatus);
    if (defPq) formData.append('defaultTingkatPq', defPq);
    return formData;
  }

  async function runPreviewImport() {
    const previewBox = document.getElementById('csv-preview-box');
    const commitBtn = document.getElementById('csv-commit-btn');
    const sheetWrap = document.getElementById('csv-sheet-wrap');
    const sheetSelect = document.getElementById('csv-sheet-select');
    if (!pendingFile || !previewBox || !commitBtn) return;

    previewBox.innerHTML = '<p class="text-xs text-gray-400">Memvalidasi file...</p>';
    commitBtn.disabled = true;

    try {
      const { data } = await window.AdminApp.apiFetch('/api/anggota/import-file', {
        method: 'POST',
        body: buildImportFormData(true)
      });
      const res = data.data;
      const esc = window.AdminApp.escapeHtml;

      if (res.fileType === 'xlsx' && Array.isArray(res.sheetNames) && res.sheetNames.length > 0 && sheetWrap && sheetSelect) {
        selectedSheetName = res.selectedSheet || res.sheetNames[0];
        sheetSelect.innerHTML = res.sheetNames
          .map((name) => `<option value="${esc(name)}" ${name === selectedSheetName ? 'selected' : ''}>${esc(name)}</option>`)
          .join('');
        sheetWrap.classList.remove('hidden');
      } else if (sheetWrap) {
        sheetWrap.classList.add('hidden');
      }

      const ignoredHtml =
        Array.isArray(res.ignoredColumns) && res.ignoredColumns.length > 0
          ? `<div class="mt-2.5 p-2.5 rounded-xl bg-blue-50 border border-blue-100 text-blue-800 text-[11px]">
              <strong>Kolom arsip diabaikan (Opsi A):</strong> ${esc(res.ignoredColumns.join(', '))}
            </div>`
          : '';

      const errHtml =
        res.errors.length > 0
          ? `<div class="mt-3 p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs space-y-1 max-h-36 overflow-y-auto">
              <div class="font-bold">${res.errors.length} baris bermasalah (akan dilewati):</div>
              ${res.errors.map((e) => `<div>Baris ${e.line} (${esc(e.nama)}): ${esc(e.message)}</div>`).join('')}
            </div>`
          : '';

      const tableRows = res.preview
        .slice(0, 10)
        .map(
          (r) => `<tr class="border-t border-gray-100">
            <td class="py-1.5 pr-2 font-mono">
              <div>${esc(r.nim)}</div>
              ${r.no_trik ? `<div class="text-[10px] text-hiqma-navy">${esc(r.no_trik)}</div>` : ''}
            </td>
            <td class="py-1.5 pr-2 font-semibold">${esc(r.nama)}</td>
            <td class="py-1.5 pr-2">${r.angkatan}</td>
            <td class="py-1.5 pr-2">${r.tingkat_pq ? `PQ ${r.tingkat_pq}` : '-'}</td>
            <td class="py-1.5">${esc(r.divisi_names.join(', ') || '-')}</td>
          </tr>`
        )
        .join('');

      previewBox.innerHTML = `
        <div class="flex flex-wrap gap-2 text-xs">
          ${res.selectedSheet ? `<span class="px-3 py-1 rounded-lg bg-hiqma-navy/10 text-hiqma-navy font-bold">Sheet: ${esc(res.selectedSheet)}</span>` : ''}
          <span class="px-3 py-1 rounded-lg bg-green-50 text-green-700 font-bold">Valid: ${res.validCount}</span>
          <span class="px-3 py-1 rounded-lg bg-red-50 text-red-700 font-bold">Error: ${res.errorCount}</span>
          <span class="px-3 py-1 rounded-lg bg-gray-100 text-gray-600">Total baris: ${res.totalRows}</span>
        </div>
        ${ignoredHtml}
        ${errHtml}
        ${
          res.validCount > 0
            ? `<div class="mt-3 overflow-x-auto"><table class="w-full text-[11px] text-left">
                <thead><tr class="text-gray-400"><th>NIM / TRIK</th><th>Nama</th><th>Angkatan</th><th>PQ</th><th>Divisi</th></tr></thead>
                <tbody>${tableRows}</tbody>
              </table></div>`
            : ''
        }`;

      commitBtn.disabled = res.validCount === 0;
    } catch (err) {
      previewBox.innerHTML = `<p class="text-xs text-red-600">${window.AdminApp.escapeHtml(err.message)}</p>`;
    }
  }

  async function handleCsvFileChange(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    pendingFile = file;
    selectedSheetName = '';
    await runPreviewImport();
  }

  async function commitCsvImport() {
    if (!pendingFile) return;
    const commitBtn = document.getElementById('csv-commit-btn');
    commitBtn.disabled = true;
    commitBtn.textContent = 'Mengimpor...';

    try {
      const { data } = await window.AdminApp.apiFetch('/api/anggota/import-file', {
        method: 'POST',
        body: buildImportFormData(false)
      });
      alert(data.message);
      closeCsvModal();
      loadAnggota();
    } catch (err) {
      alert(err.message);
    } finally {
      commitBtn.disabled = false;
      commitBtn.textContent = 'Impor ke Database';
    }
  }

  function init() {
    populateDivisionControls();
    const editControls = document.getElementById('anggota-edit-actions');
    if (editControls) {
      editControls.classList.toggle('hidden', !canEditAnggota());
    }

    if (!initialized) {
      initialized = true;
      document.getElementById('anggota-form')?.addEventListener('submit', handleFormSubmit);
      document.getElementById('csv-file-input')?.addEventListener('change', handleCsvFileChange);
      document.getElementById('csv-sheet-select')?.addEventListener('change', (e) => {
        selectedSheetName = e.target.value;
        runPreviewImport();
      });
      ['csv-default-angkatan', 'csv-default-status', 'csv-default-pq'].forEach((id) => {
        document.getElementById(id)?.addEventListener('change', () => {
          if (pendingFile) runPreviewImport();
        });
      });
      document.getElementById('anggota-search')?.addEventListener('input', () => {
        clearTimeout(window.__anggotaSearchTimer);
        window.__anggotaSearchTimer = setTimeout(loadAnggota, 250);
      });
      ['anggota-filter-divisi', 'anggota-filter-pq', 'anggota-filter-status'].forEach((id) => {
        document.getElementById(id)?.addEventListener('change', loadAnggota);
      });
    }

    loadAnggota();
  }

  window.AdminAnggota = {
    init,
    loadAnggota,
    openAdd: () => openModal(null),
    openEdit: (id) => {
      const found = anggotaList.find((a) => a.id_anggota === id);
      if (found) openModal(found);
    },
    closeModal,
    downloadTemplate,
    openCsvModal,
    closeCsvModal,
    commitCsvImport
  };
})();