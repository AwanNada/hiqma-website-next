-- Migrasi 001: Sistem Absensi Pendidikan (PD & PQ) & Manajemen Role HIQMA
-- Kompatibel dengan MySQL 8.0 dan TiDB Serverless.
-- CATATAN: Untuk eksekusi idempoten yang aman diulang, jalankan:
--   node scripts/migrate-absensi.js
-- (Script tersebut mengecek INFORMATION_SCHEMA sebelum setiap ALTER TABLE.)

-- 1. Tambah kolom aktif pada Tabel_Divisi dan selaraskan 8 divisi resmi
ALTER TABLE Tabel_Divisi
  ADD COLUMN aktif BOOLEAN NOT NULL DEFAULT TRUE AFTER foto;

UPDATE Tabel_Divisi
SET nama_divisi = 'Tahfidz'
WHERE nama_divisi = 'Tahfiz'
  AND NOT EXISTS (
    SELECT 1 FROM (SELECT nama_divisi FROM Tabel_Divisi WHERE nama_divisi = 'Tahfidz') AS tmp
  );

UPDATE Tabel_Divisi SET aktif = FALSE WHERE nama_divisi = 'MC';

INSERT INTO Tabel_Divisi (nama_divisi, deskripsi, foto, aktif) VALUES
('Tilawah', 'Divisi seni melantunkan ayat suci Al-Qur''an dengan keindahan lagu (nagham) dan tajwid yang benar.', 'divisi_tilawah.jpg', TRUE),
('Tahfidz', 'Divisi bimbingan hafalan Al-Qur''an dan pendalaman makna ayat-ayat suci.', 'divisi_tahfiz.jpg', TRUE),
('Syarhil Qur''an', 'Divisi penyampaian pesan-pesan Al-Qur''an melalui kolaborasi pidato, tilawah, puitisasi terjemah, serta pembinaan MC.', 'divisi_syarhil.jpg', TRUE),
('Shalawat', 'Divisi seni tarik suara islami yang fokus pada pujian-pujian kepada Nabi Muhammad SAW.', 'divisi_shalawat.jpg', TRUE),
('Hadrah', 'Divisi seni rebana klasik dengan lantunan syair-syair pujian islami berirama dinamis.', 'divisi_hadrah.jpg', TRUE),
('Qasidah', 'Divisi seni musik vokal dan instrumental khas Timur Tengah dengan pesan-pesan dakwah.', 'divisi_qasidah.jpg', TRUE),
('Marawis', 'Divisi seni musik perkusi islami yang khas dengan tempo cepat dan enerjik.', 'divisi_marawis.jpg', TRUE),
('Kaligrafi', 'Divisi seni menulis indah ayat-ayat Al-Qur''an dengan berbagai kaidah khat arab.', 'divisi_kaligrafi.jpg', TRUE)
ON DUPLICATE KEY UPDATE deskripsi = VALUES(deskripsi), aktif = TRUE;

-- 2. Tambah role dan id_divisi pada Tabel_Admin (akun lama default super_admin)
ALTER TABLE Tabel_Admin
  ADD COLUMN role ENUM('super_admin', 'humas', 'dpk', 'pmb', 'divisi') NOT NULL DEFAULT 'super_admin' AFTER password,
  ADD COLUMN id_divisi INT NULL AFTER role,
  ADD CONSTRAINT fk_admin_divisi FOREIGN KEY (id_divisi) REFERENCES Tabel_Divisi(id_divisi) ON DELETE SET NULL ON UPDATE CASCADE;

-- 3. Sesuaikan Tabel_Anggota agar mendukung Cata, tingkat PQ 1-6, dan tanpa login wajib
ALTER TABLE Tabel_Anggota
  MODIFY COLUMN email VARCHAR(100) NULL,
  MODIFY COLUMN password VARCHAR(255) NULL,
  MODIFY COLUMN jurusan VARCHAR(100) NULL,
  MODIFY COLUMN status ENUM('Cata', 'Aktif', 'Alumni', 'Nonaktif') DEFAULT 'Aktif',
  ADD COLUMN tingkat_pq TINYINT NULL AFTER status;

-- 4. Tabel Pertemuan Pendidikan (PD 8 Divisi & PQ 1-6)
CREATE TABLE IF NOT EXISTS Tabel_Pertemuan (
    id_pertemuan INT AUTO_INCREMENT PRIMARY KEY,
    jenis ENUM('PD', 'PQ') NOT NULL,
    id_divisi INT NULL,
    tingkat_pq TINYINT NULL,
    tanggal DATE NOT NULL,
    materi VARCHAR(255) NULL,
    pengajar VARCHAR(150) NULL,
    catatan TEXT NULL,
    created_by INT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_pertemuan_filter (jenis, id_divisi, tingkat_pq, tanggal),
    FOREIGN KEY (id_divisi) REFERENCES Tabel_Divisi(id_divisi) ON DELETE RESTRICT ON UPDATE CASCADE,
    FOREIGN KEY (created_by) REFERENCES Tabel_Admin(id_admin) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 5. Tabel Absensi per Pertemuan
CREATE TABLE IF NOT EXISTS Tabel_Absensi (
    id_absensi INT AUTO_INCREMENT PRIMARY KEY,
    id_pertemuan INT NOT NULL,
    id_anggota INT NOT NULL,
    status ENUM('Hadir', 'Izin', 'Sakit', 'Alpha') NOT NULL DEFAULT 'Alpha',
    keterangan VARCHAR(255) NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY uq_pertemuan_anggota (id_pertemuan, id_anggota),
    INDEX idx_absensi_anggota (id_anggota),
    FOREIGN KEY (id_pertemuan) REFERENCES Tabel_Pertemuan(id_pertemuan) ON DELETE CASCADE ON UPDATE CASCADE,
    FOREIGN KEY (id_anggota) REFERENCES Tabel_Anggota(id_anggota) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
