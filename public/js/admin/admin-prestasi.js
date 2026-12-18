(function () {
  let initialized = false;
  let prestasiList = [];
  let currentBerandaMode = 'unggulan';

  function isSafeMediaUrl(url) {
    if (typeof url !== 'string') return false;
    const trimmed = url.trim();
    return trimmed.startsWith('/') || trimmed.startsWith('https://') || trimmed.startsWith('http://');
  }

  function renderModeControls(mode, totalAll, featuredCount) {
    currentBerandaMode = mode === 'terbaru' ? 'terbaru' : 'unggulan';
    const btnUnggulan = document.getElementById('prestasi-mode-unggulan');
    const btnTerbaru = document.getElementById('prestasi-mode-terbaru');
    const summaryEl = document.getElementById('prestasi-summary-label');

    const activeCls = ['bg-hiqma-navy', 'text-white', 'shadow-sm'];
    const idleCls = ['bg-white', 'text-gray-600', 'hover:text-hiqma-navy'];

    if (btnUnggulan) {
      const isU = currentBerandaMode === 'unggulan';
      activeCls.forEach((c) => btnUnggulan.classList.toggle(c, isU));
      idleCls.forEach((c) => btnUnggulan.classList.toggle(c, !isU));
    }
    if (btnTerbaru) {
      const isT = currentBerandaMode === 'terbaru';
      activeCls.forEach((c) => btnTerbaru.classList.toggle(c, isT));
      idleCls.forEach((c) => btnTerbaru.classList.toggle(c, !isT));
    }
    if (summaryEl) {
      summaryEl.textContent = `Total: ${totalAll} prestasi • Unggulan Beranda: ${featuredCount}`;
    }
  }

  async function setBerandaMode(mode) {
    try {
      await window.AdminApp.apiFetch('/api/prestasi/admin/beranda-mode', {
        method: 'PATCH',
        body: JSON.stringify({ mode })
      });
      loadPrestasi();
    } catch (err) {
      alert(err.message);
    }
  }

  async function loadPrestasi() {
    const tbody = document.getElementById('prestasi-tbody');
    if (!tbody) return;
    tbody.innerHTML = '<tr><td colspan="6" class="p-8 text-center text-gray-400">Memuat data prestasi...</td></tr>';

    const params = new URLSearchParams();
    const tingkat = document.getElementById('prestasi-filter-tingkat')?.value;
    const tahun = document.getElementById('prestasi-filter-tahun')?.value.trim();
    const q = document.getElementById('prestasi-search')?.value.trim();

    if (tingkat) params.set('tingkat', tingkat);
    if (tahun) params.set('tahun', tahun);
    if (q) params.set('q', q);

    try {
      const { data } = await window.AdminApp.apiFetch(`/api/prestasi/admin?${params.toString()}`);
      prestasiList = data.data || [];
      renderModeControls(data.beranda_mode, data.total_all || 0, data.featured_count || 0);
      renderTable();
    } catch (err) {
      tbody.innerHTML = `<tr><td colspan="6" class="p-8 text-center text-red-500">${window.AdminApp.escapeHtml(err.message)}</td></tr>`;
    }
  }

  function renderTable() {
    const tbody = document.getElementById('prestasi-tbody');
    const esc = window.AdminApp.escapeHtml;

    if (prestasiList.length === 0) {
      tbody.innerHTML = '<tr><td colspan="6" class="p-8 text-center text-gray-400">Tidak ada prestasi yang cocok dengan filter.</td></tr>';
      return;
    }

    tbody.innerHTML = prestasiList
      .map((p) => {
        const thumb = isSafeMediaUrl(p.foto_url)
          ? `<img src="${esc(p.foto_url)}" alt="${esc(p.event)}" class="h-10 w-14 rounded-lg object-cover border border-gray-200">`
          : `<div class="h-10 w-14 rounded-lg bg-amber-50 border border-amber-100 flex items-center justify-center text-lg">🏆</div>`;

        const isFeat = Boolean(p.is_featured);
        const starBtn = `<button type="button" onclick="window.AdminPrestasi.toggleFeatured(${p.id_prestasi}, ${!isFeat})" title="${isFeat ? 'Hapus dari Unggulan Beranda' : 'Jadikan Unggulan Beranda'}" class="px-2 py-1 rounded-lg border text-xs font-bold transition-colors ${
          isFeat
            ? 'bg-amber-50 border-amber-300 text-amber-600'
            : 'bg-white border-gray-200 text-gray-400 hover:text-amber-500'
        }">${isFeat ? '★ Unggulan' : '☆ Biasa'}</button>`;

        return `
          <tr class="hover:bg-gray-50 border-b border-gray-50">
            <td class="p-3.5">${thumb}</td>
            <td class="p-3.5">
              <div class="font-bold text-hiqma-navy text-xs">${esc(p.juara)} — ${esc(p.kategori)}</div>
              ${p.nama_peraih ? `<div class="text-[11px] text-amber-700 font-semibold mt-0.5">Peraih: ${esc(p.nama_peraih)}</div>` : ''}
            </td>
            <td class="p-3.5">
              <div class="text-xs text-gray-700 font-medium">${esc(p.event)}</div>
              <div class="text-[10px] text-gray-400 font-bold mt-0.5">Tahun ${p.tahun}</div>
            </td>
            <td class="p-3.5">
              <span class="px-2.5 py-1 rounded-full bg-hiqma-navy/5 text-hiqma-navy font-bold text-[10px]">${esc(p.tingkat)}</span>
            </td>
            <td class="p-3.5">${starBtn}</td>
            <td class="p-3.5 text-right whitespace-nowrap space-x-1">
              <button type="button" onclick="window.AdminPrestasi.openEdit(${p.id_prestasi})" class="px-2.5 py-1 rounded-lg bg-gray-100 hover:bg-hiqma-navy hover:text-white text-gray-700 text-[11px] font-semibold transition-colors">Edit</button>
              <button type="button" onclick="window.AdminPrestasi.remove(${p.id_prestasi})" class="px-2.5 py-1 rounded-lg bg-red-50 hover:bg-red-600 hover:text-white text-red-600 text-[11px] font-semibold transition-colors">Hapus</button>
            </td>
          </tr>`;
      })
      .join('');
  }

  function openModal(item = null) {
    const modal = document.getElementById('prestasi-modal');
    const form = document.getElementById('prestasi-form');
    if (!modal || !form) return;

    form.reset();
    document.getElementById('prestasi-edit-id').value = item ? item.id_prestasi : '';
    document.getElementById('prestasi-modal-title').textContent = item ? 'Edit Data Prestasi' : 'Tambah Prestasi Baru';

    const previewWrap = document.getElementById('prestasi-foto-preview-wrap');
    const previewImg = document.getElementById('prestasi-foto-preview');
    const removeFotoWrap = document.getElementById('prestasi-remove-foto-wrap');
    const removeFotoCb = document.getElementById('prestasi-remove-foto');

    if (removeFotoCb) removeFotoCb.checked = false;

    if (item) {
      document.getElementById('prestasi-juara').value = item.juara || '';
      document.getElementById('prestasi-kategori').value = item.kategori || '';
      document.getElementById('prestasi-event').value = item.event || '';
      document.getElementById('prestasi-tahun').value = item.tahun || new Date().getFullYear();
      document.getElementById('prestasi-tingkat').value = item.tingkat || 'Nasional';
      document.getElementById('prestasi-peraih').value = item.nama_peraih || '';
      document.getElementById('prestasi-featured').checked = Boolean(item.is_featured);

      if (isSafeMediaUrl(item.foto_url)) {
        previewImg.src = item.foto_url;
        previewWrap.classList.remove('hidden');
        removeFotoWrap.classList.remove('hidden');
      } else {
        previewWrap.classList.add('hidden');
        removeFotoWrap.classList.add('hidden');
      }
    } else {
      document.getElementById('prestasi-tahun').value = new Date().getFullYear();
      document.getElementById('prestasi-tingkat').value = 'Nasional';
      document.getElementById('prestasi-featured').checked = false;
      previewWrap.classList.add('hidden');
      removeFotoWrap.classList.add('hidden');
    }

    modal.classList.remove('hidden');
  }

  function closeModal() {
    document.getElementById('prestasi-modal')?.classList.add('hidden');
  }

  async function handleSubmit(event) {
    event.preventDefault();
    const submitBtn = document.getElementById('prestasi-submit-btn');
    submitBtn.disabled = true;
    submitBtn.textContent = 'Menyimpan...';

    const editId = document.getElementById('prestasi-edit-id').value;
    const formData = new FormData();
    formData.append('juara', document.getElementById('prestasi-juara').value.trim());
    formData.append('kategori', document.getElementById('prestasi-kategori').value.trim());
    formData.append('event', document.getElementById('prestasi-event').value.trim());
    formData.append('tahun', document.getElementById('prestasi-tahun').value);
    formData.append('tingkat', document.getElementById('prestasi-tingkat').value);
    formData.append('nama_peraih', document.getElementById('prestasi-peraih').value.trim());
    formData.append('is_featured', String(document.getElementById('prestasi-featured').checked));

    const removeFotoCb = document.getElementById('prestasi-remove-foto');
    if (removeFotoCb && removeFotoCb.checked) {
      formData.append('remove_foto', 'true');
    }

    const fotoInput = document.getElementById('prestasi-foto');
    if (fotoInput?.files?.[0]) {
      formData.append('foto', fotoInput.files[0]);
    }

    try {
      const url = editId ? `/api/prestasi/admin/${editId}` : '/api/prestasi/admin';
      const method = editId ? 'PUT' : 'POST';
      await window.AdminApp.apiFetch(url, { method, body: formData });
      closeModal();
      loadPrestasi();
    } catch (err) {
      alert(err.message);
    } finally {
      submitBtn.disabled = false;
      submitBtn.textContent = 'Simpan Prestasi';
    }
  }

  async function toggleFeatured(id, nextState) {
    try {
      await window.AdminApp.apiFetch(`/api/prestasi/admin/${id}/featured`, {
        method: 'PATCH',
        body: JSON.stringify({ is_featured: nextState })
      });
      loadPrestasi();
    } catch (err) {
      alert(err.message);
    }
  }

  async function removePrestasi(id) {
    if (!confirm('Yakin ingin menghapus data prestasi ini?')) return;
    try {
      await window.AdminApp.apiFetch(`/api/prestasi/admin/${id}`, { method: 'DELETE' });
      loadPrestasi();
    } catch (err) {
      alert(err.message);
    }
  }

  function init() {
    if (!initialized) {
      initialized = true;
      document.getElementById('prestasi-form')?.addEventListener('submit', handleSubmit);
      document.getElementById('prestasi-foto')?.addEventListener('change', (e) => {
        const file = e.target.files?.[0];
        const previewWrap = document.getElementById('prestasi-foto-preview-wrap');
        const previewImg = document.getElementById('prestasi-foto-preview');
        if (file && previewWrap && previewImg) {
          const reader = new FileReader();
          reader.onload = (ev) => {
            previewImg.src = ev.target.result;
            previewWrap.classList.remove('hidden');
          };
          reader.readAsDataURL(file);
        }
      });
      document.getElementById('prestasi-search')?.addEventListener('input', () => {
        clearTimeout(window.__prestasiSearchTimer);
        window.__prestasiSearchTimer = setTimeout(loadPrestasi, 250);
      });
      ['prestasi-filter-tingkat', 'prestasi-filter-tahun'].forEach((id) => {
        document.getElementById(id)?.addEventListener('change', loadPrestasi);
      });
    }
    loadPrestasi();
  }

  window.AdminPrestasi = {
    init,
    loadPrestasi,
    setBerandaMode,
    openAdd: () => openModal(null),
    openEdit: (id) => {
      const found = prestasiList.find((p) => p.id_prestasi === id);
      if (found) openModal(found);
    },
    closeModal,
    toggleFeatured,
    remove: removePrestasi
  };
})();