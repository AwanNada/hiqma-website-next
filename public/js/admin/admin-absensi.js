(function () {
  let initialized = false;
  let pertemuanList = [];
  let activePertemuan = null;
  let activePeserta = [];

  function configureRoleScope() {
    const user = window.AdminApp.state.user;
    const divs = window.AdminApp.state.divisions || [];
    const jenisFilter = document.getElementById('absensi-filter-jenis');
    const divisiFilter = document.getElementById('absensi-filter-divisi');
    const pqFilter = document.getElementById('absensi-filter-pq');

    const modalJenis = document.getElementById('pertemuan-jenis');
    const modalDivisi = document.getElementById('pertemuan-divisi');

    const divOptions = divs
      .map((d) => `<option value="${d.id_divisi}">${window.AdminApp.escapeHtml(d.nama_divisi)}</option>`)
      .join('');

    if (divisiFilter) {
      divisiFilter.innerHTML = '<option value="">Semua Divisi</option>' + divOptions;
    }
    if (modalDivisi) {
      modalDivisi.innerHTML = '<option value="">-- Pilih Divisi --</option>' + divOptions;
    }

    if (user?.role === 'dpk') {
      if (jenisFilter) {
        jenisFilter.value = 'PQ';
        jenisFilter.disabled = true;
      }
      if (modalJenis) {
        modalJenis.value = 'PQ';
        modalJenis.disabled = true;
      }
    } else if (user?.role === 'pmb') {
      if (jenisFilter) {
        jenisFilter.value = 'PD';
        jenisFilter.disabled = true;
      }
      if (modalJenis) {
        modalJenis.value = 'PD';
        modalJenis.disabled = true;
      }
    } else if (user?.role === 'divisi') {
      if (jenisFilter) {
        jenisFilter.value = 'PD';
        jenisFilter.disabled = true;
      }
      if (divisiFilter) {
        divisiFilter.value = String(user.id_divisi || '');
        divisiFilter.disabled = true;
      }
      if (modalJenis) {
        modalJenis.value = 'PD';
        modalJenis.disabled = true;
      }
      if (modalDivisi) {
        modalDivisi.value = String(user.id_divisi || '');
        modalDivisi.disabled = true;
      }
    } else {
      if (jenisFilter) jenisFilter.disabled = false;
      if (divisiFilter) divisiFilter.disabled = false;
      if (modalJenis) modalJenis.disabled = false;
      if (modalDivisi) modalDivisi.disabled = false;
    }

    syncFilterInputs();
    syncModalInputs();
    if (pqFilter) pqFilter.disabled = false;
  }

  function syncFilterInputs() {
    const jenis = document.getElementById('absensi-filter-jenis')?.value;
    document.getElementById('absensi-filter-divisi-wrap')?.classList.toggle('hidden', jenis === 'PQ');
    document.getElementById('absensi-filter-pq-wrap')?.classList.toggle('hidden', jenis === 'PD');
  }

  function syncModalInputs() {
    const jenis = document.getElementById('pertemuan-jenis')?.value;
    document.getElementById('pertemuan-divisi-wrap')?.classList.toggle('hidden', jenis !== 'PD');
    document.getElementById('pertemuan-pq-wrap')?.classList.toggle('hidden', jenis !== 'PQ');
  }

  async function loadPertemuan() {
    const listEl = document.getElementById('pertemuan-list');
    if (!listEl) return;
    listEl.innerHTML = '<div class="p-8 text-center text-xs text-gray-400">Memuat daftar pertemuan...</div>';

    const params = new URLSearchParams();
    const jenis = document.getElementById('absensi-filter-jenis')?.value;
    const divisi = document.getElementById('absensi-filter-divisi')?.value;
    const pq = document.getElementById('absensi-filter-pq')?.value;
    if (jenis) params.set('jenis', jenis);
    if (jenis !== 'PQ' && divisi) params.set('id_divisi', divisi);
    if (jenis !== 'PD' && pq) params.set('tingkat_pq', pq);

    try {
      const { data } = await window.AdminApp.apiFetch(`/api/absensi/pertemuan?${params.toString()}`);
      pertemuanList = data.data || [];
      renderPertemuanList();
    } catch (err) {
      listEl.innerHTML = `<div class="p-8 text-center text-xs text-red-500">${window.AdminApp.escapeHtml(err.message)}</div>`;
    }
  }

  function renderPertemuanList() {
    const listEl = document.getElementById('pertemuan-list');
    if (pertemuanList.length === 0) {
      listEl.innerHTML =
        '<div class="p-8 text-center text-xs text-gray-400">Belum ada pertemuan. Tekan tombol "Buat Pertemuan Baru" untuk mulai mengabsen.</div>';
      return;
    }

    listEl.innerHTML = pertemuanList
      .map((p) => {
        const labelScope =
          p.jenis === 'PD'
            ? `<span class="px-2 py-0.5 rounded-md bg-hiqma-navy text-white text-[10px] font-bold">PD · ${window.AdminApp.escapeHtml(p.nama_divisi || '-')}</span>`
            : `<span class="px-2 py-0.5 rounded-md bg-hiqma-gold text-hiqma-navy text-[10px] font-bold">PQ ${p.tingkat_pq}</span>`;

        return `
          <div class="p-4 sm:p-5 border-b border-gray-100 hover:bg-gray-50/70 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div class="space-y-1.5">
              <div class="flex flex-wrap items-center gap-2">
                ${labelScope}
                <span class="text-xs font-bold text-gray-700">${window.AdminApp.formatDateId(p.tanggal)}</span>
              </div>
              <div class="text-sm font-bold text-hiqma-navy">${window.AdminApp.escapeHtml(p.materi || 'Pertemuan Rutin')}</div>
              <div class="flex flex-wrap gap-3 text-[11px] text-gray-500">
                ${p.pengajar ? `<span>Pengajar: ${window.AdminApp.escapeHtml(p.pengajar)}</span>` : ''}
                <span class="text-green-700 font-semibold">H: ${p.total_hadir || 0}</span>
                <span class="text-blue-700 font-semibold">I: ${p.total_izin || 0}</span>
                <span class="text-amber-700 font-semibold">S: ${p.total_sakit || 0}</span>
                <span class="text-red-600 font-semibold">A: ${p.total_alpha || 0}</span>
              </div>
            </div>
            <div class="flex items-center gap-2">
              <button type="button" onclick="window.AdminAbsensi.openSheet(${p.id_pertemuan})" class="px-4 py-2 rounded-xl bg-hiqma-gold hover:bg-yellow-500 text-hiqma-navy font-bold text-xs shadow-sm transition-colors">
                Isi Absensi
              </button>
              <button type="button" onclick="window.AdminAbsensi.deletePertemuan(${p.id_pertemuan})" class="px-3 py-2 rounded-xl bg-red-50 hover:bg-red-500 hover:text-white text-red-600 text-xs font-semibold transition-colors">
                Hapus
              </button>
            </div>
          </div>`;
      })
      .join('');
  }

  function openCreateModal() {
    const form = document.getElementById('pertemuan-form');
    if (form) form.reset();
    const dateInput = document.getElementById('pertemuan-tanggal');
    if (dateInput) dateInput.value = window.AdminApp.formatIsoDate(new Date());
    configureRoleScope();
    document.getElementById('pertemuan-modal')?.classList.remove('hidden');
  }

  function closeCreateModal() {
    document.getElementById('pertemuan-modal')?.classList.add('hidden');
  }

  async function handleCreatePertemuan(event) {
    event.preventDefault();
    const btn = document.getElementById('pertemuan-submit-btn');
    btn.disabled = true;
    btn.textContent = 'Menyimpan...';

    const jenis = document.getElementById('pertemuan-jenis').value;
    const payload = {
      jenis,
      id_divisi: jenis === 'PD' ? Number(document.getElementById('pertemuan-divisi').value) : null,
      tingkat_pq: jenis === 'PQ' ? Number(document.getElementById('pertemuan-pq').value) : null,
      tanggal: document.getElementById('pertemuan-tanggal').value,
      materi: document.getElementById('pertemuan-materi').value.trim() || null,
      pengajar: document.getElementById('pertemuan-pengajar').value.trim() || null
    };

    try {
      const { data } = await window.AdminApp.apiFetch('/api/absensi/pertemuan', {
        method: 'POST',
        body: JSON.stringify(payload)
      });
      closeCreateModal();
      await loadPertemuan();
      if (data.data?.id_pertemuan) {
        openSheet(data.data.id_pertemuan);
      }
    } catch (err) {
      alert(err.message);
    } finally {
      btn.disabled = false;
      btn.textContent = 'Buat & Isi Absensi';
    }
  }

  async function openSheet(pertemuanId) {
    document.getElementById('absensi-list-view')?.classList.add('hidden');
    document.getElementById('absensi-sheet-view')?.classList.remove('hidden');

    const rowsEl = document.getElementById('absensi-sheet-rows');
    rowsEl.innerHTML = '<div class="p-8 text-center text-xs text-gray-400">Memuat daftar peserta...</div>';

    try {
      const { data } = await window.AdminApp.apiFetch(`/api/absensi/pertemuan/${pertemuanId}`);
      activePertemuan = data.data.pertemuan;
      activePeserta = (data.data.peserta || []).map((p) => ({
        ...p,
        status_hadir: p.status_hadir || 'Alpha',
        keterangan: p.keterangan || ''
      }));

      const title =
        activePertemuan.jenis === 'PD'
          ? `Absensi PD · ${activePertemuan.nama_divisi}`
          : `Absensi PQ ${activePertemuan.tingkat_pq}`;
      document.getElementById('sheet-title').textContent = title;
      document.getElementById('sheet-subtitle').textContent = `${window.AdminApp.formatDateId(activePertemuan.tanggal)}${
        activePertemuan.materi ? ` — ${activePertemuan.materi}` : ''
      }`;
      const searchEl = document.getElementById('sheet-search');
      if (searchEl) searchEl.value = '';

      renderSheetRows();
    } catch (err) {
      alert(err.message);
      closeSheet();
    }
  }

  function closeSheet() {
    activePertemuan = null;
    activePeserta = [];
    document.getElementById('absensi-sheet-view')?.classList.add('hidden');
    document.getElementById('absensi-list-view')?.classList.remove('hidden');
    loadPertemuan();
  }

  function updateSheetCounters() {
    const counts = { Hadir: 0, Izin: 0, Sakit: 0, Alpha: 0 };
    activePeserta.forEach((p) => {
      if (counts[p.status_hadir] !== undefined) counts[p.status_hadir] += 1;
    });
    document.getElementById('sheet-count-hadir').textContent = counts.Hadir;
    document.getElementById('sheet-count-izin').textContent = counts.Izin;
    document.getElementById('sheet-count-sakit').textContent = counts.Sakit;
    document.getElementById('sheet-count-alpha').textContent = counts.Alpha;
  }

  function renderSheetRows() {
    const rowsEl = document.getElementById('absensi-sheet-rows');
    const q = (document.getElementById('sheet-search')?.value || '').toLowerCase().trim();
    updateSheetCounters();

    const filtered = activePeserta.filter(
      (p) => !q || p.nama.toLowerCase().includes(q) || p.nim.toLowerCase().includes(q)
    );

    if (filtered.length === 0) {
      rowsEl.innerHTML =
        '<div class="p-8 text-center text-xs text-gray-400">Tidak ada peserta di daftar ini. Gunakan tombol "+ Tambah Anggota Lain" atau tambahkan anggota di tab Anggota.</div>';
      return;
    }

    const statuses = [
      { key: 'Hadir', short: 'H', active: 'bg-green-600 text-white border-green-600' },
      { key: 'Izin', short: 'I', active: 'bg-blue-600 text-white border-blue-600' },
      { key: 'Sakit', short: 'S', active: 'bg-amber-500 text-white border-amber-500' },
      { key: 'Alpha', short: 'A', active: 'bg-red-600 text-white border-red-600' }
    ];

    rowsEl.innerHTML = filtered
      .map((p) => {
        const buttons = statuses
          .map((s) => {
            const isSelected = p.status_hadir === s.key;
            const cls = isSelected
              ? s.active
              : 'bg-white text-gray-600 border-gray-200 hover:border-gray-400';
            return `<button type="button" onclick="window.AdminAbsensi.setStatus(${p.id_anggota}, '${s.key}')" class="h-9 min-w-[40px] px-2.5 rounded-xl border text-xs font-bold transition-colors ${cls}" title="${s.key}">${s.short}</button>`;
          })
          .join('');

        return `
          <div class="p-4 border-b border-gray-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div class="flex items-center gap-2">
                <span class="font-bold text-hiqma-navy text-xs sm:text-sm">${window.AdminApp.escapeHtml(p.nama)}</span>
                ${p.is_lintas_divisi ? '<span class="px-1.5 py-0.5 rounded bg-purple-50 text-purple-700 text-[9px] font-bold">Lintas</span>' : ''}
              </div>
              <div class="text-[11px] text-gray-400">${window.AdminApp.escapeHtml(p.nim)} · Angkatan ${p.angkatan}</div>
            </div>
            <div class="flex flex-wrap items-center gap-2">
              <div class="flex items-center gap-1.5">${buttons}</div>
              <input type="text" value="${window.AdminApp.escapeHtml(p.keterangan)}" onchange="window.AdminAbsensi.setNote(${p.id_anggota}, this.value)" placeholder="Catatan..." class="w-full sm:w-36 px-2.5 py-1.5 rounded-lg border border-gray-200 text-[11px] focus:outline-none focus:border-hiqma-navy">
            </div>
          </div>`;
      })
      .join('');
  }

  function setStatus(anggotaId, status) {
    const item = activePeserta.find((p) => p.id_anggota === anggotaId);
    if (!item) return;
    item.status_hadir = status;
    renderSheetRows();
  }

  function setNote(anggotaId, note) {
    const item = activePeserta.find((p) => p.id_anggota === anggotaId);
    if (item) item.keterangan = note;
  }

  function markAllPresent() {
    activePeserta.forEach((p) => {
      p.status_hadir = 'Hadir';
    });
    renderSheetRows();
  }

  async function saveSheet() {
    if (!activePertemuan) return;
    if (activePeserta.length === 0) {
      alert('Belum ada peserta untuk disimpan.');
      return;
    }

    const btn = document.getElementById('sheet-save-btn');
    btn.disabled = true;
    btn.textContent = 'Menyimpan...';

    try {
      const items = activePeserta.map((p) => ({
        id_anggota: p.id_anggota,
        status: p.status_hadir,
        keterangan: p.keterangan || null
      }));
      const { data } = await window.AdminApp.apiFetch(
        `/api/absensi/pertemuan/${activePertemuan.id_pertemuan}/kehadiran`,
        { method: 'PUT', body: JSON.stringify({ items }) }
      );
      alert(data.message);
    } catch (err) {
      alert(err.message);
    } finally {
      btn.disabled = false;
      btn.textContent = 'Simpan Kehadiran';
    }
  }

  async function deletePertemuan(pertemuanId) {
    if (!confirm('Hapus pertemuan ini beserta seluruh catatan absensinya?')) return;
    try {
      await window.AdminApp.apiFetch(`/api/absensi/pertemuan/${pertemuanId}`, { method: 'DELETE' });
      loadPertemuan();
    } catch (err) {
      alert(err.message);
    }
  }

  function openGuestModal() {
    const input = document.getElementById('guest-search-input');
    if (input) input.value = '';
    document.getElementById('guest-search-results').innerHTML =
      '<p class="text-xs text-gray-400">Ketik nama atau NIM anggota yang hadir lintas divisi.</p>';
    document.getElementById('guest-modal')?.classList.remove('hidden');
    input?.focus();
  }

  function closeGuestModal() {
    document.getElementById('guest-modal')?.classList.add('hidden');
  }

  async function searchGuestMembers() {
    const q = document.getElementById('guest-search-input')?.value.trim();
    const box = document.getElementById('guest-search-results');
    if (!q || q.length < 2) {
      box.innerHTML = '<p class="text-xs text-gray-400">Ketik minimal 2 karakter nama atau NIM.</p>';
      return;
    }

    try {
      const { data } = await window.AdminApp.apiFetch(
        `/api/anggota?scope=all&q=${encodeURIComponent(q)}&limit=15`
      );
      const existingIds = new Set(activePeserta.map((p) => p.id_anggota));
      const candidates = (data.data || []).filter((a) => !existingIds.has(a.id_anggota));

      if (candidates.length === 0) {
        box.innerHTML = '<p class="text-xs text-gray-400">Tidak ditemukan anggota baru yang cocok.</p>';
        return;
      }

      box.innerHTML = candidates
        .map(
          (a) => `
          <div class="flex items-center justify-between py-2 border-b border-gray-100">
            <div>
              <div class="text-xs font-bold text-hiqma-navy">${window.AdminApp.escapeHtml(a.nama)}</div>
              <div class="text-[10px] text-gray-400">${window.AdminApp.escapeHtml(a.nim)} · Angkatan ${a.angkatan}</div>
            </div>
            <button type="button" onclick='window.AdminAbsensi.addGuest(${JSON.stringify({
              id_anggota: a.id_anggota,
              nama: a.nama,
              nim: a.nim,
              angkatan: a.angkatan,
              status_anggota: a.status
            }).replace(/'/g, '&#39;')})' class="px-3 py-1.5 rounded-lg bg-hiqma-navy text-white text-[11px] font-bold hover:bg-opacity-90">
              Tambah
            </button>
          </div>`
        )
        .join('');
    } catch (err) {
      box.innerHTML = `<p class="text-xs text-red-500">${window.AdminApp.escapeHtml(err.message)}</p>`;
    }
  }

  function addGuest(member) {
    if (activePeserta.some((p) => p.id_anggota === member.id_anggota)) return;
    activePeserta.push({
      ...member,
      status_hadir: 'Hadir',
      keterangan: 'Lintas divisi',
      is_lintas_divisi: 1
    });
    closeGuestModal();
    renderSheetRows();
  }

  function init() {
    configureRoleScope();
    if (!initialized) {
      initialized = true;
      document.getElementById('absensi-filter-jenis')?.addEventListener('change', () => {
        syncFilterInputs();
        loadPertemuan();
      });
      document.getElementById('absensi-filter-divisi')?.addEventListener('change', loadPertemuan);
      document.getElementById('absensi-filter-pq')?.addEventListener('change', loadPertemuan);
      document.getElementById('pertemuan-jenis')?.addEventListener('change', syncModalInputs);
      document.getElementById('pertemuan-form')?.addEventListener('submit', handleCreatePertemuan);
      document.getElementById('sheet-search')?.addEventListener('input', renderSheetRows);
      document.getElementById('guest-search-input')?.addEventListener('input', () => {
        clearTimeout(window.__guestTimer);
        window.__guestTimer = setTimeout(searchGuestMembers, 250);
      });
    }
    if (!activePertemuan) {
      loadPertemuan();
    }
  }

  window.AdminAbsensi = {
    init,
    openCreateModal,
    closeCreateModal,
    openSheet,
    closeSheet,
    setStatus,
    setNote,
    markAllPresent,
    saveSheet,
    deletePertemuan,
    openGuestModal,
    closeGuestModal,
    addGuest
  };
})();
