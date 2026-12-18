(function () {
  const token = localStorage.getItem("adminToken");
  if (!token) {
    window.location.href = "/admin/login";
    return;
  }

  const ROLE_TABS = {
    super_admin: [
      "artikel",
      "galeri",
      "prestasi",
      "booking",
      "anggota",
      "absensi",
      "rekap",
      "users",
    ],
    humas: ["artikel", "galeri", "prestasi", "booking"],
    dpk: ["absensi", "rekap", "anggota"],
    pmb: ["absensi", "rekap", "anggota", "booking", "prestasi"],
    divisi: ["absensi", "rekap", "anggota"],
  };

  function escapeHtml(str) {
    return String(str === null || str === undefined ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function formatDateId(dateStr) {
    if (!dateStr) return "-";
    const d = new Date(dateStr.length === 10 ? `${dateStr}T00:00:00` : dateStr);
    if (Number.isNaN(d.getTime())) return dateStr;
    return d.toLocaleDateString("id-ID", {
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  }

  function formatIsoDate(date) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, "0");
    const d = String(date.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }

  function getRoleLabel(user) {
    if (!user) return "";
    switch (user.role) {
      case "super_admin":
        return "Super Admin";
      case "humas":
        return "Humas";
      case "dpk":
        return "DPK (PQ)";
      case "pmb":
        return "PMB (PD)";
      case "divisi":
        return user.nama_divisi
          ? `Divisi ${user.nama_divisi}`
          : "Koordinator Divisi";
      default:
        return user.role || "Admin";
    }
  }

  function handleLogout() {
    localStorage.removeItem("adminToken");
    localStorage.removeItem("adminUser");
    window.location.href = "/admin/login";
  }

  async function apiFetch(url, options = {}) {
    const headers = Object.assign({}, options.headers || {}, {
      Authorization: `Bearer ${token}`,
    });
    if (
      options.body &&
      !(options.body instanceof FormData) &&
      !headers["Content-Type"]
    ) {
      headers["Content-Type"] = "application/json";
    }

    const response = await fetch(url, { ...options, headers });
    if (response.status === 401) {
      handleLogout();
      throw new Error("Sesi kedaluwarsa. Silakan login kembali.");
    }

    const contentType = response.headers.get("content-type") || "";
    if (contentType.includes("text/csv")) {
      if (!response.ok) throw new Error("Gagal mengunduh CSV.");
      return { ok: true, blob: await response.blob(), response };
    }

    const data = await response.json();
    if (!response.ok || data.status === "error") {
      throw new Error(data.message || "Permintaan gagal diproses.");
    }
    return { ok: true, data, response };
  }

  function downloadTextFile(
    filename,
    content,
    mime = "text/csv;charset=utf-8;",
  ) {
    const blob = new Blob([content], { type: mime });
    downloadBlob(blob, filename);
  }

  function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  const state = {
    token,
    user: null,
    divisions: [],
    allowedTabs: [],
    activeTab: null,
  };

  function renderHeaderUser() {
    if (!state.user) return;
    const nameEl = document.getElementById("admin-name");
    const emailEl = document.getElementById("admin-email");
    const roleEl = document.getElementById("admin-role-badge");
    if (nameEl) nameEl.textContent = state.user.nama;
    if (emailEl) emailEl.textContent = state.user.email;
    if (roleEl) {
      roleEl.textContent = getRoleLabel(state.user);
      roleEl.classList.remove("hidden");
    }
  }

  function applyRoleTabVisibility() {
    const role = state.user?.role || "super_admin";
    state.allowedTabs = ROLE_TABS[role] || ["artikel", "galeri"];

    const allTabs = [
      "artikel",
      "galeri",
      "booking",
      "anggota",
      "absensi",
      "rekap",
      "users",
      "prestasi",
    ];
    allTabs.forEach((tab) => {
      const btn = document.getElementById(`tab-${tab}`);
      const panel = document.getElementById(`panel-${tab}`);
      const allowed = state.allowedTabs.includes(tab);
      if (btn) btn.classList.toggle("hidden", !allowed);
      if (panel && !allowed) panel.classList.add("hidden");
    });

    const pubStats = document.getElementById("publication-stats-bar");
    if (pubStats) {
      pubStats.classList.toggle(
        "hidden",
        !state.allowedTabs.includes("artikel"),
      );
    }
  }

  function switchTab(tab) {
    if (!state.allowedTabs.includes(tab)) {
      tab = state.allowedTabs[0];
    }
    state.activeTab = tab;

    const allTabs = [
      "artikel",
      "galeri",
      "booking",
      "anggota",
      "absensi",
      "rekap",
      "users",
      "prestasi",
    ];
    allTabs.forEach((key) => {
      const btn = document.getElementById(`tab-${key}`);
      const panel = document.getElementById(`panel-${key}`);
      const isActive = key === tab;
      if (btn) {
        btn.classList.toggle("text-hiqma-navy", isActive);
        btn.classList.toggle("font-bold", isActive);
        btn.classList.toggle("border-b-2", isActive);
        btn.classList.toggle("border-hiqma-navy", isActive);
        btn.classList.toggle("text-gray-500", !isActive);
        btn.classList.toggle("font-semibold", !isActive);
      }
      if (panel) {
        panel.classList.toggle("hidden", !isActive);
      }
    });

    const pubStats = document.getElementById("publication-stats-bar");
    if (pubStats) {
      pubStats.classList.toggle(
        "hidden",
        tab !== "artikel" && tab !== "galeri",
      );
    }

    if (tab === "artikel" && typeof window.loadPublications === "function") {
      window.loadPublications();
    } else if (tab === "galeri" && typeof window.loadGallery === "function") {
      window.loadGallery();
    } else if (tab === "anggota" && window.AdminAnggota) {
      window.AdminAnggota.init();
    } else if (tab === "absensi" && window.AdminAbsensi) {
      window.AdminAbsensi.init();
    } else if (tab === "rekap" && window.AdminRekap) {
      window.AdminRekap.init();
    } else if (tab === "users" && window.AdminUsers) {
      window.AdminUsers.init();
    } else if (tab === "booking" && window.AdminBooking) {
      window.AdminBooking.init();
    } else if( tab === "prestasi" && window.AdminPrestasi) {
      window.AdminPrestasi.init();
    }
  }

  async function initSession() {
    try {
      const cached = localStorage.getItem("adminUser");
      if (cached) {
        state.user = JSON.parse(cached);
        renderHeaderUser();
      }
    } catch {
      // Ignore invalid cache
    }

    try {
      const { data } = await apiFetch("/api/auth/me");
      state.user = data.data;
      localStorage.setItem("adminUser", JSON.stringify(state.user));
    } catch (err) {
      console.error("Auth verification failed:", err);
      return;
    }

    renderHeaderUser();
    applyRoleTabVisibility();

    if (
      state.allowedTabs.some((t) =>
        ["anggota", "absensi", "rekap", "users"].includes(t),
      )
    ) {
      try {
        const { data } = await apiFetch("/api/anggota/divisi");
        state.divisions = data.data || [];
      } catch (err) {
        console.error("Gagal memuat daftar divisi:", err);
      }
    }

    const defaultTab = state.allowedTabs.includes("artikel")
      ? "artikel"
      : state.allowedTabs[0];
    switchTab(defaultTab);
  }

  window.AdminApp = {
    state,
    apiFetch,
    escapeHtml,
    formatDateId,
    formatIsoDate,
    getRoleLabel,
    downloadTextFile,
    downloadBlob,
    switchTab,
    handleLogout,
    initSession,
  };

  window.switchTab = switchTab;
  window.handleLogout = handleLogout;

  document.addEventListener("DOMContentLoaded", initSession);
})();
