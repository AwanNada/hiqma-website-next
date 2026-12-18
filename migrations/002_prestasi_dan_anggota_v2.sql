  -- Migrasi 002: Tambah no_trik & fakultas pada Tabel_Anggota,
  -- serta Tabel_Prestasi dan Tabel_Pengaturan (non-destruktif)

  -- 1. Kolom baru pada Tabel_Anggota (dijalankan otomatis secara idempoten oleh scripts/migrate-v2.js)
  ALTER TABLE Tabel_Anggota
      ADD COLUMN no_trik VARCHAR(30) NULL AFTER nim,
      ADD COLUMN fakultas VARCHAR(100) NULL AFTER password,
      ADD UNIQUE INDEX uq_anggota_no_trik (no_trik);

  -- 2. Tabel Prestasi Dinamis
  CREATE TABLE IF NOT EXISTS Tabel_Prestasi (
      id_prestasi INT AUTO_INCREMENT PRIMARY KEY,
      juara VARCHAR(100) NOT NULL,
      kategori VARCHAR(150) NOT NULL,
      event VARCHAR(255) NOT NULL,
      tahun INT NOT NULL,
      tingkat ENUM('Internasional', 'Nasional', 'Jawa-Madura', 'Jabodetabek', 'Provinsi', 'Kota', 'Mahasiswa', 'Umum') NOT NULL,
      nama_peraih VARCHAR(200) NULL,
      foto_url VARCHAR(500) NULL,
      is_featured BOOLEAN NOT NULL DEFAULT FALSE,
      created_by INT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      INDEX idx_prestasi_tahun_tingkat (tahun, tingkat),
      INDEX idx_prestasi_featured (is_featured, tahun),
      CONSTRAINT fk_prestasi_admin FOREIGN KEY (created_by) REFERENCES Tabel_Admin(id_admin) ON DELETE SET NULL ON UPDATE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

  -- 3. Tabel Pengaturan Situs (untuk mode tampilan prestasi Beranda: 'unggulan' / 'terbaru')
  CREATE TABLE IF NOT EXISTS Tabel_Pengaturan (
      kunci VARCHAR(100) PRIMARY KEY,
      nilai VARCHAR(255) NOT NULL,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

  INSERT IGNORE INTO Tabel_Pengaturan (kunci, nilai) VALUES ('beranda_prestasi_mode', 'unggulan');
──────
2. Buat file baru: utils/prestasiSeedData.js

Berisi seluruh 79 data prestasi historis (2017–2025) dari prestasi.ejs, dengan 3 prestasi highlight Beranda ditandai is_featured: true:

  const INITIAL_PRESTASI = [
    // --- INTERNASIONAL ---
    { juara: 'Juara 3', kategori: 'MTQ Putri', event: 'Ihtifal Malaysia', tahun: 2017, tingkat: 'Internasional', is_featured: true },
    { juara: 'Juara 3', kategori: 'MTQ Putra', event: 'Ihtifal Malaysia', tahun: 2017, tingkat: 'Internasional' },
    { juara: 'Juara 3', kategori: 'Lirik Terbaik', event: 'Ihtifal Malaysia', tahun: 2017, tingkat: 'Internasional' },

    // --- 2020 NASIONAL ---
    { juara: 'Juara 3', kategori: "Musabaqah Tilawatil Qur'an (MTQ)", event: 'Gebyar Brawijaya Qurani Nasional VII', tahun: 2020, tingkat: 'Nasional' },
    { juara: 'Juara 3', kategori: 'Cover Sholawat', event: 'Universitas Negeri Sebelas Maret', tahun: 2020, tingkat: 'Nasional' },

    // --- 2021 ---
    { juara: 'Juara 1', kategori: "Musabaqah Tilawatil Qur'an (MTQ)", event: 'Ramadhan Fair KPI UIN Jakarta', tahun: 2021, tingkat: 'Nasional' },
    { juara: 'Juara 3', kategori: "Musabaqah Tilawatil Qur'an (MTQ)", event: 'Ramadhan Fair KPI UIN Jakarta', tahun: 2021, tingkat: 'Nasional' },
    { juara: 'Juara 1', kategori: 'Pidato Bahasa Indonesia', event: 'Ramadhan Fair KPI UIN Jakarta', tahun: 2021, tingkat: 'Nasional' },
    { juara: 'Juara 2', kategori: 'Solo Vocal', event: 'Ramadhan Fair KPI UIN Jakarta', tahun: 2021, tingkat: 'Nasional' },
    { juara: 'Juara 1', kategori: 'Sari Tilawah', event: 'GESIDAR', tahun: 2021, tingkat: 'Nasional' },
    { juara: 'Juara 1', kategori: "Musabaqah Tilawatil Qur'an (MTQ)", event: "MUFI Ma'had UIN Malang", tahun: 2021, tingkat: 'Nasional' },
    { juara: 'Juara 2', kategori: 'MTQ Putra', event: 'IPPBMM VIII UIN Sunan Kalijaga Yogyakarta', tahun: 2021, tingkat: 'Jawa-Madura' },
    { juara: 'Juara 3', kategori: 'MTQ Putri', event: 'IPPBMM VIII UIN Sunan Kalijaga Yogyakarta', tahun: 2021, tingkat: 'Jawa-Madura' },
    { juara: 'Juara 2', kategori: "Da'iyah", event: 'IPPBMM VIII UIN Sunan Kalijaga Yogyakarta', tahun: 2021, tingkat: 'Jawa-Madura' },
    { juara: 'Juara 3', kategori: "Musabaqah Fahmil Qur'an (MFQ)", event: 'IPPBMM VIII UIN Sunan Kalijaga Yogyakarta', tahun: 2021, tingkat: 'Jawa-Madura' },
    { juara: 'Juara 3', kategori: 'Tilawah MTQ', event: 'Universitas Pamulang', tahun: 2021, tingkat: 'Nasional' },
    { juara: 'Juara 1', kategori: "Musabaqah Syarhil Qur'an (MSQ)", event: "Festival HAWASI Al-Qur'an UII", tahun: 2021, tingkat: 'Nasional', is_featured: true },
    { juara: 'Harapan 3', kategori: 'Hadrah', event: 'Festival Banjari Putra RIFARA', tahun: 2021, tingkat: 'Nasional' },

    // --- 2022 ---
    { juara: 'Juara 1', kategori: 'MTQ Putri', event: 'MUFI UIN Maulana Malik Ibrahim Malang', tahun: 2022, tingkat: 'Nasional' },
    { juara: 'Juara 3', kategori: 'MTQ Putra', event: 'MUFI UIN Maulana Malik Ibrahim Malang', tahun: 2022, tingkat: 'Nasional' },
    { juara: 'Juara 3 & Favorit', kategori: 'Cover Sholawat', event: 'MUFI UIN Maulana Malik Ibrahim Malang', tahun: 2022, tingkat: 'Nasional' },
    { juara: 'Juara 2', kategori: "Musabaqah Syarhil Qur'an (MSQ)", event: 'MUFI UIN Maulana Malik Ibrahim Malang', tahun: 2022, tingkat: 'Nasional' },
    { juara: 'Harapan 1', kategori: 'Hadrah El-Hiqma', event: 'MUFI UIN Sunan Kalijaga Yogyakarta', tahun: 2022, tingkat: 'Nasional' },
    { juara: 'Juara 2', kategori: "Pekan Tilawatil Qur'an ke-52", event: 'RRI Jakarta', tahun: 2022, tingkat: 'Nasional' },
    { juara: 'Harapan 2', kategori: 'MTQ Putri', event: 'GESIDAR II', tahun: 2022, tingkat: 'Nasional' },
    { juara: 'Juara 3', kategori: 'MSQ Putri', event: 'GESIDAR II', tahun: 2022, tingkat: 'Nasional' },
    { juara: 'Harapan 2', kategori: 'Marawis El-Hiqma', event: 'Festival Religi DISPAREKRAF Jakarta Selatan', tahun: 2022, tingkat: 'Jabodetabek' },
    { juara: 'Juara 2', kategori: "MTQ Qira'at Murattal Remaja Putra", event: 'MTQ NTB', tahun: 2022, tingkat: 'Provinsi' },
    { juara: 'Juara 3', kategori: "MTQ Qira'at Murattal Remaja Putri", event: 'MTQ NTB', tahun: 2022, tingkat: 'Provinsi' },
    { juara: 'Juara 1', kategori: 'MTQ Putra', event: 'PESONA I PTKIN UIN Sunan Gunung Djati Bandung', tahun: 2022, tingkat: 'Nasional', is_featured: true },
    { juara: 'Juara 2', kategori: 'MTQ Putri', event: 'PESONA I PTKIN UIN Sunan Gunung Djati Bandung', tahun: 2022, tingkat: 'Nasional' },
    { juara: 'Juara 1', kategori: 'STQ Cabang Tilawah Dewasa Putri', event: 'Kota Jakarta Utara', tahun: 2022, tingkat: 'Kota' },
    { juara: 'Juara 1', kategori: 'MTQ Cabang Tilawah Remaja Putra', event: 'Kota Bontang', tahun: 2022, tingkat: 'Kota' },

    // --- 2023 ---
    { juara: 'Juara 2', kategori: "Musabaqah Syarhil Qur'an (MSQ)", event: 'Family Law Festival (Online)', tahun: 2023, tingkat: 'Umum' },
    { juara: 'Best Jingle', kategori: 'Hadrah El-HIQMA', event: "Festival Shalawat Banjari JMQ – Ma'had PTIQ Jakarta", tahun: 2023, tingkat: 'Umum' },
    { juara: 'Best Sari Tilawah', kategori: "Musabaqah Syarhil Qur'an (MSQ)", event: 'MUFI UIN Malang', tahun: 2023, tingkat: 'Nasional' },
    { juara: 'Juara 3', kategori: "Musabaqah Tilawatil Qur'an (MTQ)", event: 'MUFI UIN Malang', tahun: 2023, tingkat: 'Nasional' },
    { juara: 'Juara 2', kategori: 'MSQ Putri', event: 'GESIDAR III (Online)', tahun: 2023, tingkat: 'Nasional' },
    { juara: 'Juara 2', kategori: 'MHQ 5 Juz', event: 'ARIF – Teater FDIKOM UIN Jakarta', tahun: 2023, tingkat: 'Mahasiswa' },
    { juara: 'Juara 1', kategori: 'MHQ 5 Juz', event: 'ARIF – Teater FDIKOM UIN Jakarta', tahun: 2023, tingkat: 'Mahasiswa' },
    { juara: 'Juara 1', kategori: "Da'i/Da'iyah", event: 'ARIF – Teater FDIKOM UIN Jakarta', tahun: 2023, tingkat: 'Mahasiswa' },
    { juara: 'Juara 3', kategori: "Da'i/Da'iyah", event: 'ARIF – Teater FDIKOM UIN Jakarta', tahun: 2023, tingkat: 'Mahasiswa' },
    { juara: 'Harapan 2', kategori: 'Marawis El-HIQMA', event: 'Festival Marawis 1444 H di Metro', tahun: 2023, tingkat: 'Umum' },
    { juara: 'Harapan 1', kategori: 'MHQ 10 Juz', event: 'IAT Festival – Fakultas Ushuluddin UIN Jakarta', tahun: 2023, tingkat: 'Mahasiswa' },
    { juara: 'Juara 1', kategori: 'MHQ 5 Juz', event: 'IAT Festival – Fakultas Ushuluddin UIN Jakarta', tahun: 2023, tingkat: 'Mahasiswa' },
    { juara: 'Juara 3', kategori: 'MHQ 5 Juz', event: 'IAT Festival – Fakultas Ushuluddin UIN Jakarta', tahun: 2023, tingkat: 'Mahasiswa' },
    { juara: 'Juara 2', kategori: "Musabaqah Tilawatil Qur'an (MTQ)", event: 'IAT Festival – Fakultas Ushuluddin UIN Jakarta', tahun: 2023, tingkat: 'Mahasiswa' },
    { juara: 'Harapan 2', kategori: "Musabaqah Syarhil Qur'an (MSQ)", event: 'ICU UKKI Universitas Negeri Surabaya (Online)', tahun: 2023, tingkat: 'Nasional' },
    { juara: 'Juara 2', kategori: 'Hadrah El-HIQMA', event: 'Festival Hadrah Universitas Satya Negara Indonesia', tahun: 2023, tingkat: 'Jabodetabek' },
    { juara: 'Juara 1', kategori: "Da'i", event: 'National Competition Islamic Festival Universitas Brawijaya (Online)', tahun: 2023, tingkat: 'Nasional' },
    { juara: 'Juara 3', kategori: "Da'i", event: 'Al-Musabaqat UIN Sunan Ampel Surabaya', tahun: 2023, tingkat: 'Nasional' },
    { juara: 'Juara 3', kategori: "Musabaqah Syarhil Qur'an (MSQ)", event: 'PORSI JAWARA PTKIN UIN KHAS Jember', tahun: 2023, tingkat: 'Jawa-Madura' },
    { juara: 'Juara 1', kategori: "Da'i", event: 'PORSI JAWARA PTKIN UIN KHAS Jember', tahun: 2023, tingkat: 'Jawa-Madura' },
    { juara: 'Juara 3', kategori: "Da'i", event: 'ICU UKKI Universitas Negeri Surabaya (Online)', tahun: 2023, tingkat: 'Nasional' },

    // --- 2024 ---
    { juara: 'Juara 1', kategori: "Da'i/Da'iyah", event: 'Ayasofya Gebyar Ramadhan – Ayasofya Center Indonesia', tahun: 2024, tingkat: 'Umum' },
    { juara: 'Juara 2', kategori: "Da'i/Da'iyah", event: 'Ayasofya Gebyar Ramadhan – Ayasofya Center Indonesia', tahun: 2024, tingkat: 'Umum' },
    { juara: 'Juara 3', kategori: "Da'i/Da'iyah", event: 'Ayasofya Gebyar Ramadhan – Ayasofya Center Indonesia', tahun: 2024, tingkat: 'Umum' },
    { juara: 'Juara 1', kategori: "Musabaqah Hifzil Qur'an (MHQ)", event: 'Ayasofya Gebyar Ramadhan – Teater FDIKOM', tahun: 2024, tingkat: 'Umum' },
    { juara: 'Juara 3', kategori: "Musabaqah Hifzil Qur'an (MHQ)", event: 'Ayasofya Gebyar Ramadhan – Teater FDIKOM', tahun: 2024, tingkat: 'Umum' },
    { juara: 'Juara 1', kategori: "Musabaqah Tilawatil Qur'an (MTQ)", event: 'Ramadhan Lecture Movement FSH', tahun: 2024, tingkat: 'Mahasiswa' },
    { juara: 'Harapan 1', kategori: "Musabaqah Tilawatil Qur'an (MTQ)", event: 'Milad JQH Al Mizan UIN Suka', tahun: 2024, tingkat: 'Mahasiswa' },
    { juara: 'Juara 3', kategori: "Da'i/Da'iyah", event: 'PTQ RRI Bogor', tahun: 2024, tingkat: 'Umum' },
    { juara: 'Juara 3', kategori: "Da'i/Da'iyah", event: 'PTQ RRI Banten', tahun: 2024, tingkat: 'Umum' },
    { juara: 'Harapan 2', kategori: "Da'i/Da'iyah", event: 'PTQ RRI Jakarta (Online)', tahun: 2024, tingkat: 'Umum' },
    { juara: 'Juara 1', kategori: "Da'i/Da'iyah", event: 'GESIDAR (Online)', tahun: 2024, tingkat: 'Umum' },
    { juara: 'Harapan 3', kategori: 'MSQ Tim 1', event: 'GESIDAR (Online)', tahun: 2024, tingkat: 'Umum' },
    { juara: 'Harapan 1', kategori: "Da'i/Da'iyah", event: 'GESIDAR (Online)', tahun: 2024, tingkat: 'Umum' },
    { juara: 'Terbaik 7', kategori: 'MSQ Tim 2', event: 'GESIDAR (Online)', tahun: 2024, tingkat: 'Umum' },
    { juara: 'Juara 3', kategori: "Musabaqah Syarhil Qur'an (MSQ)", event: 'Gebyar Sabilussalam', tahun: 2024, tingkat: 'Umum' },

    // --- 2025 ---
    { juara: 'Harapan 1', kategori: "Musabaqah Syarhil Qur'an", event: 'TPQ Nurul Huda (Online)', tahun: 2025, tingkat: 'Mahasiswa' },
    { juara: 'Juara 2', kategori: "Musabaqah Syarhil Qur'an", event: 'Festival Ramadhan Competition (Online)', tahun: 2025, tingkat: 'Mahasiswa' },
    { juara: 'Juara 1', kategori: "Da'i/Da'iyah", event: 'Perlombaan UHAMKA', tahun: 2025, tingkat: 'Umum' },
    { juara: 'Harapan 1', kategori: 'Lagu Islami', event: 'Perlombaan UHAMKA', tahun: 2025, tingkat: 'Umum' },
    { juara: 'Juara 3', kategori: "Da'i/Da'iyah", event: 'Ayasofya Gebyar Ramadhan – Masjid Al-Mughirah', tahun: 2025, tingkat: 'Umum' },
    { juara: 'Juara 2', kategori: 'Poster Islami', event: 'Ayasofya Gebyar Ramadhan – Masjid Al-Mughirah', tahun: 2025, tingkat: 'Umum' },
    { juara: 'Juara 2', kategori: 'Marawis', event: 'Festival Marawis – Mall Ciputra Cibubur', tahun: 2025, tingkat: 'Umum' },
    { juara: 'Juara Favorit', kategori: "Musabaqah Syarhil Qur'an (MSQ) Tim", event: 'MUFI XI JDFI UIN Malang', tahun: 2025, tingkat: 'Mahasiswa' },
    { juara: 'Juara Favorit', kategori: 'Kaligrafi', event: 'MUFI XI JDFI UIN Malang', tahun: 2025, tingkat: 'Mahasiswa' },
    { juara: 'Juara 3', kategori: 'Sholawat', event: 'FAROBIY II (Online)', tahun: 2025, tingkat: 'Umum' }
  ];

  module.exports = { INITIAL_PRESTASI };