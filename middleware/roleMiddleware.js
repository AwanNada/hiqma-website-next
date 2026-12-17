const VALID_ROLES = ['super_admin', 'humas', 'dpk', 'pmb', 'divisi'];

function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.admin || !req.admin.role) {
      return res.status(401).json({
        status: 'error',
        message: 'Sesi tidak valid atau sudah usang. Silakan login ulang.'
      });
    }

    if (!allowedRoles.includes(req.admin.role)) {
      return res.status(403).json({
        status: 'error',
        message: 'Akses ditolak: role Anda tidak memiliki izin untuk fitur ini.'
      });
    }

    return next();
  };
}

function canAccessEducationScope(admin, { jenis, id_divisi }) {
  if (!admin || !admin.role) {
    return { ok: false, status: 401, message: 'Sesi tidak valid.' };
  }

  if (jenis !== 'PD' && jenis !== 'PQ') {
    return { ok: false, status: 400, message: 'Jenis pendidikan harus PD atau PQ.' };
  }

  if (admin.role === 'super_admin') {
    return { ok: true };
  }

  if (admin.role === 'dpk') {
    if (jenis !== 'PQ') {
      return { ok: false, status: 403, message: 'Role DPK hanya dapat mengakses Pendidikan Al-Qur\'an (PQ).' };
    }
    return { ok: true };
  }

  if (admin.role === 'pmb') {
    if (jenis !== 'PD') {
      return { ok: false, status: 403, message: 'Role PMB hanya dapat mengakses Pendidikan Divisi (PD).' };
    }
    return { ok: true };
  }

  if (admin.role === 'divisi') {
    if (jenis !== 'PD') {
      return { ok: false, status: 403, message: 'Role Divisi hanya dapat mengakses Pendidikan Divisi (PD).' };
    }
    if (!admin.id_divisi || Number(id_divisi) !== Number(admin.id_divisi)) {
      return { ok: false, status: 403, message: 'Anda hanya dapat mengakses data untuk divisi Anda sendiri.' };
    }
    return { ok: true };
  }

  return { ok: false, status: 403, message: 'Role Anda tidak memiliki akses ke modul absensi pendidikan.' };
}

module.exports = {
  VALID_ROLES,
  requireRole,
  canAccessEducationScope
};
