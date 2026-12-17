(function () {
  let initialized = false;

  function populateDivisiSelect() {
    const select = document.getElementById('user-divisi');
    if (!select) return;
    const divs = window.AdminApp.state.divisions || [];
    select.innerHTML =
      '<option value="">-- Pilih Divisi --</option>' +
      divs.map((d) => `<option value="${d.id_divisi}">${window.AdminApp.escapeHtml(d.nama_divisi)}</option>`).join('');
  }

  function syncRoleDivisiField() {
    const role = document.getElementById('user-role')?.value;
    const wrap = document.getElementById('user-divisi-wrap');
    const select = document.getElementById('user-divisi');
    const isDivisi = role === 'divisi';
    wrap?.classList.toggle('hidden', !isDivisi);
    if (select) {
      if (isDivisi) select.setAttribute('required', 'true');
      else select.removeAttribute('required');
    }
  }

  async function loadUsers() {
    const tbody = document.getElementById('users-tbody');
    if (!tbody) return;
    tbody.innerHTML = '<tr><td colspan="5" class="p-8 text-center text-gray-400">Memuat daftar akun pengurus...</td></tr>';

    try {
      const { data } = await window.AdminApp.apiFetch('/api/admin-users');
      const list = data.data || [];
      const myId = Number(window.AdminApp.state.user?.id);

      tbody.innerHTML = list
        .map((u) => {
          const isSelf = Number(u.id_admin) === myId;
          return `
            <tr class="hover:bg-gray-50 border-b border-gray-50">
              <td class="p-3.5 font-bold text-hiqma-navy text-xs">${window.AdminApp.escapeHtml(u.nama)} ${
                isSelf ? '<span class="ml-1 text-[10px] text-hiqma-gold">(Anda)</span>' : ''
              }</td>
              <td class="p-3.5 text-xs text-gray-600">${window.AdminApp.escapeHtml(u.email)}</td>
              <td class="p-3.5">
                <span class="px-2 py-1 rounded-md bg-hiqma-navy/5 text-hiqma-navy font-bold text-[10px]">${window.AdminApp.escapeHtml(window.AdminApp.getRoleLabel(u))}</span>
              </td>
              <td class="p-3.5 text-[11px] text-gray-400">${window.AdminApp.formatDateId(u.created_at)}</td>
              <td class="p-3.5 text-right space-x-1.5">
                <button type="button" onclick="window.AdminUsers.resetPassword(${u.id_admin}, '${window.AdminApp.escapeHtml(u.nama).replace(/'/g, '&#39;')}')" class="px-2.5 py-1 rounded-lg bg-amber-50 hover:bg-amber-500 hover:text-white text-amber-700 text-[11px] font-semibold transition-colors">Reset Password</button>
                ${
                  isSelf
                    ? ''
                    : `<button type="button" onclick="window.AdminUsers.deleteUser(${u.id_admin}, '${window.AdminApp.escapeHtml(u.nama).replace(/'/g, '&#39;')}')" class="px-2.5 py-1 rounded-lg bg-red-50 hover:bg-red-500 hover:text-white text-red-600 text-[11px] font-semibold transition-colors">Hapus</button>`
                }
              </td>
            </tr>`;
        })
        .join('');
    } catch (err) {
      tbody.innerHTML = `<tr><td colspan="5" class="p-8 text-center text-red-500">${window.AdminApp.escapeHtml(err.message)}</td></tr>`;
    }
  }

  function openModal() {
    document.getElementById('user-form')?.reset();
    populateDivisiSelect();
    syncRoleDivisiField();
    document.getElementById('user-modal')?.classList.remove('hidden');
  }

  function closeModal() {
    document.getElementById('user-modal')?.classList.add('hidden');
  }

  async function handleCreateUser(event) {
    event.preventDefault();
    const btn = document.getElementById('user-submit-btn');
    btn.disabled = true;
    btn.textContent = 'Menyimpan...';

    const role = document.getElementById('user-role').value;
    const payload = {
      nama: document.getElementById('user-nama').value.trim(),
      email: document.getElementById('user-email').value.trim(),
      password: document.getElementById('user-password').value,
      role,
      id_divisi: role === 'divisi' ? Number(document.getElementById('user-divisi').value) : null
    };

    try {
      await window.AdminApp.apiFetch('/api/admin-users', {
        method: 'POST',
        body: JSON.stringify(payload)
      });
      closeModal();
      loadUsers();
    } catch (err) {
      alert(err.message);
    } finally {
      btn.disabled = false;
      btn.textContent = 'Buat Akun';
    }
  }

  async function resetPassword(id, nama) {
    const newPassword = prompt(`Masukkan password baru (minimal 6 karakter) untuk ${nama}:`);
    if (!newPassword) return;
    if (newPassword.length < 6) {
      alert('Password minimal 6 karakter.');
      return;
    }

    try {
      const { data } = await window.AdminApp.apiFetch(`/api/admin-users/${id}/password`, {
        method: 'PATCH',
        body: JSON.stringify({ password: newPassword })
      });
      alert(data.message);
    } catch (err) {
      alert(err.message);
    }
  }

  async function deleteUser(id, nama) {
    if (!confirm(`Hapus akun pengurus "${nama}"?`)) return;
    try {
      await window.AdminApp.apiFetch(`/api/admin-users/${id}`, { method: 'DELETE' });
      loadUsers();
    } catch (err) {
      alert(err.message);
    }
  }

  function init() {
    populateDivisiSelect();
    if (!initialized) {
      initialized = true;
      document.getElementById('user-role')?.addEventListener('change', syncRoleDivisiField);
      document.getElementById('user-form')?.addEventListener('submit', handleCreateUser);
    }
    loadUsers();
  }

  window.AdminUsers = {
    init,
    openModal,
    closeModal,
    resetPassword,
    deleteUser
  };
})();
