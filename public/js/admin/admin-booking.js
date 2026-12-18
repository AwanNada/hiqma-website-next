(function () {
  let initialized = false;
  let bookingList = [];
  let activeBookingId = null;

  function renderStatusBadge(status) {
    const map = {
      Menunggu: 'bg-amber-50 text-amber-700 border-amber-200',
      Diproses: 'bg-blue-50 text-blue-700 border-blue-200',
      Diterima: 'bg-green-50 text-green-700 border-green-200',
      Ditolak: 'bg-red-50 text-red-700 border-red-200',
      Selesai: 'bg-hiqma-navy/10 text-hiqma-navy border-hiqma-navy/20'
    };
    const cls = map[status] || 'bg-gray-100 text-gray-600 border-gray-200';
    return `<span class="px-2.5 py-1 rounded-full border font-bold text-[10px] ${cls}">${window.AdminApp.escapeHtml(status)}</span>`;
  }

  function buildWhatsAppUrl(booking) {
    const digits = String(booking.kontak || '').replace(/\D/g, '');
    if (!digits) return null;
    let waNum = digits;
    if (waNum.startsWith('0')) waNum = `62${waNum.slice(1)}`;
    else if (waNum.startsWith('8')) waNum = `62${waNum}`;

    const text =
      `Assalamu'alaikum Kak ${booking.nama_pemohon}, kami dari pengurus HIQMA UIN Jakarta menindaklanjuti pengajuan Booking Talent:\n` +
      `• No. Booking: ${booking.no_booking}\n` +
      `• Acara: ${booking.nama_acara}\n` +
      `• Tanggal: ${booking.tanggal_acara}\n` +
      `• Layanan: ${(booking.layanan || []).join(', ') || '-'}\n\n` +
      `Mohon konfirmasi detail kebutuhan acaranya ya Kak. Terima kasih.`;

    return `https://wa.me/${waNum}?text=${encodeURIComponent(text)}`;
  }

  function buildFilterParams() {
    const params = new URLSearchParams();
    const status = document.getElementById('booking-filter-status')?.value;
    const dari = document.getElementById('booking-filter-dari')?.value;
    const sampai = document.getElementById('booking-filter-sampai')?.value;
    const q = document.getElementById('booking-search')?.value.trim();

    if (status) params.set('status', status);
    if (dari) params.set('dari', dari);
    if (sampai) params.set('sampai', sampai);
    if (q) params.set('q', q);
    return params;
  }

  function renderSummary(summary = {}) {
    const setText = (id, val) => {
      const el = document.getElementById(id);
      if (el) el.textContent = String(val ?? 0);
    };
    setText('booking-stat-total', summary.total || 0);
    setText('booking-stat-menunggu', summary.Menunggu || 0);
    setText('booking-stat-aktif', (summary.Diproses || 0) + (summary.Diterima || 0));
    setText('booking-stat-selesai', summary.Selesai || 0);
  }

  async function loadBookings() {
    const tbody = document.getElementById('booking-tbody');
    if (!tbody) return;
    tbody.innerHTML = '<tr><td colspan="6" class="p-8 text-center text-gray-400">Memuat data booking talent...</td></tr>';

    try {
      const params = buildFilterParams();
      const { data } = await window.AdminApp.apiFetch(`/api/booking/admin?${params.toString()}`);
      bookingList = data.data || [];
      renderSummary(data.summary || {});
      renderTable();
    } catch (err) {
      tbody.innerHTML = `<tr><td colspan="6" class="p-8 text-center text-red-500">${window.AdminApp.escapeHtml(err.message)}</td></tr>`;
    }
  }

  function renderTable() {
    const tbody = document.getElementById('booking-tbody');
    const esc = window.AdminApp.escapeHtml;
    const fmtDate = window.AdminApp.formatDateId;

    if (bookingList.length === 0) {
      tbody.innerHTML = '<tr><td colspan="6" class="p-8 text-center text-gray-400">Belum ada pengajuan booking yang cocok dengan filter.</td></tr>';
      return;
    }

    tbody.innerHTML = bookingList
      .map((b) => {
        const layananBadges =
          b.layanan.length > 0
            ? b.layanan
                .map((l) => `<span class="inline-block px-2 py-0.5 rounded-md bg-hiqma-navy/5 text-hiqma-navy font-semibold text-[10px] mr-1 mb-1">${esc(l)}</span>`)
                .join('')
            : '<span class="text-gray-400 text-[10px]">-</span>';

        return `
          <tr class="hover:bg-gray-50 border-b border-gray-50">
            <td class="p-3.5">
              <div class="font-mono font-bold text-hiqma-navy text-[11px]">${esc(b.no_booking)}</div>
              <div class="text-[10px] text-gray-400">${esc(b.tgl_pengajuan || '-')}</div>
            </td>
            <td class="p-3.5">
              <div class="font-bold text-gray-800 text-xs">${esc(b.nama_pemohon)}</div>
              <div class="text-[10px] text-gray-500">${esc(b.instansi || 'Pribadi')}</div>
              <div class="text-[10px] text-gray-400 font-mono">${esc(b.kontak)}</div>
            </td>
            <td class="p-3.5">
              <div class="font-semibold text-hiqma-navy text-xs">${esc(b.nama_acara)}</div>
              <div class="text-[10px] text-gray-500">${esc(fmtDate(b.tanggal_acara))}</div>
            </td>
            <td class="p-3.5">${layananBadges}</td>
            <td class="p-3.5">${renderStatusBadge(b.status)}</td>
            <td class="p-3.5 text-right">
              <button type="button" onclick="window.AdminBooking.openDetail(${b.id_booking})" class="px-3 py-1.5 rounded-lg bg-hiqma-navy text-white hover:bg-opacity-90 text-[11px] font-bold transition-colors">
                Detail / Proses
              </button>
            </td>
          </tr>`;
      })
      .join('');
  }

  function openDetail(id) {
    const b = bookingList.find((item) => item.id_booking === id);
    if (!b) return;
    activeBookingId = b.id_booking;

    const esc = window.AdminApp.escapeHtml;
    const fmtDate = window.AdminApp.formatDateId;

    document.getElementById('booking-detail-no').textContent = b.no_booking;
    document.getElementById('booking-detail-info').innerHTML = `
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
        <div><span class="text-[10px] font-bold text-gray-400 uppercase block">Pemohon</span><span class="font-bold text-hiqma-navy">${esc(b.nama_pemohon)}</span></div>
        <div><span class="text-[10px] font-bold text-gray-400 uppercase block">Instansi</span><span>${esc(b.instansi || '-')}</span></div>
        <div><span class="text-[10px] font-bold text-gray-400 uppercase block">Kontak WA</span><span class="font-mono">${esc(b.kontak)}</span></div>
        <div><span class="text-[10px] font-bold text-gray-400 uppercase block">Email</span><span>${esc(b.email || '-')}</span></div>
        <div><span class="text-[10px] font-bold text-gray-400 uppercase block">Nama Acara</span><span class="font-semibold">${esc(b.nama_acara)}</span></div>
        <div><span class="text-[10px] font-bold text-gray-400 uppercase block">Tanggal Acara</span><span class="font-semibold">${esc(fmtDate(b.tanggal_acara))}</span></div>
      </div>
      <div class="text-xs pt-2 border-t border-gray-100">
        <span class="text-[10px] font-bold text-gray-400 uppercase block">Lokasi Acara</span>
        <p class="text-gray-700 mt-0.5">${esc(b.lokasi)}</p>
      </div>
      <div class="text-xs">
        <span class="text-[10px] font-bold text-gray-400 uppercase block">Layanan Diminta</span>
        <p class="font-semibold text-hiqma-navy mt-0.5">${esc(b.layanan.join(', ') || '-')}</p>
      </div>
      <div class="text-xs">
        <span class="text-[10px] font-bold text-gray-400 uppercase block">Catatan Pemohon</span>
        <p class="text-gray-600 whitespace-pre-line mt-0.5">${esc(b.catatan || '-')}</p>
      </div>
    `;

    document.getElementById('booking-status-select').value = b.status || 'Menunggu';
    document.getElementById('booking-catatan-admin').value = b.catatan_admin || '';

    const waBtn = document.getElementById('booking-wa-link');
    const waUrl = buildWhatsAppUrl(b);
    if (waBtn) {
      if (waUrl) {
        waBtn.href = waUrl;
        waBtn.classList.remove('hidden');
      } else {
        waBtn.classList.add('hidden');
      }
    }

    document.getElementById('booking-detail-modal')?.classList.remove('hidden');
  }

  function closeDetail() {
    activeBookingId = null;
    document.getElementById('booking-detail-modal')?.classList.add('hidden');
  }

  async function handleSaveStatus(event) {
    event.preventDefault();
    if (!activeBookingId) return;

    const btn = document.getElementById('booking-save-btn');
    btn.disabled = true;
    btn.textContent = 'Menyimpan...';

    try {
      const payload = {
        status: document.getElementById('booking-status-select').value,
        catatan_admin: document.getElementById('booking-catatan-admin').value.trim()
      };
      await window.AdminApp.apiFetch(`/api/booking/admin/${activeBookingId}`, {
        method: 'PATCH',
        body: JSON.stringify(payload)
      });
      closeDetail();
      loadBookings();
    } catch (err) {
      alert(err.message);
    } finally {
      btn.disabled = false;
      btn.textContent = 'Simpan Perubahan';
    }
  }

  async function handleDeleteBooking() {
    if (!activeBookingId) return;
    if (!confirm('Yakin ingin menghapus data booking ini secara permanen?')) return;

    try {
      await window.AdminApp.apiFetch(`/api/booking/admin/${activeBookingId}`, { method: 'DELETE' });
      closeDetail();
      loadBookings();
    } catch (err) {
      alert(err.message);
    }
  }

  async function exportCsv() {
    try {
      const params = buildFilterParams();
      const { blob } = await window.AdminApp.apiFetch(`/api/booking/admin/export?${params.toString()}`);
      const today = window.AdminApp.formatIsoDate(new Date());
      window.AdminApp.downloadBlob(blob, `rekap-booking-hiqma-${today}.csv`);
    } catch (err) {
      alert(err.message);
    }
  }

  function init() {
    if (!initialized) {
      initialized = true;
      document.getElementById('booking-status-form')?.addEventListener('submit', handleSaveStatus);
      document.getElementById('booking-search')?.addEventListener('input', () => {
        clearTimeout(window.__bookingSearchTimer);
        window.__bookingSearchTimer = setTimeout(loadBookings, 250);
      });
      ['booking-filter-status', 'booking-filter-dari', 'booking-filter-sampai'].forEach((id) => {
        document.getElementById(id)?.addEventListener('change', loadBookings);
      });
    }
    loadBookings();
  }

  window.AdminBooking = {
    init,
    loadBookings,
    openDetail,
    closeDetail,
    deleteCurrent: handleDeleteBooking,
    exportCsv
  };
})();
