const db = require('../config/db');

async function columnExists(connection, tableName, columnName) {
  const [rows] = await connection.query(
    `SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?`,
    [tableName, columnName]
  );
  return rows.length > 0;
}

async function constraintExists(connection, tableName, constraintName) {
  const [rows] = await connection.query(
    `SELECT 1 FROM INFORMATION_SCHEMA.TABLE_CONSTRAINTS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND CONSTRAINT_NAME = ?`,
    [tableName, constraintName]
  );
  return rows.length > 0;
}

async function runMigration() {
  const targetDb = process.env.DB_NAME || 'db_hiqma';
  console.log(`[migrate-absensi] Menjalankan migrasi non-destruktif pada database: ${targetDb}`);

  let connection;
  try {
    connection = await db.getConnection();

    // 1. Tabel_Divisi: tambah kolom aktif & selaraskan 8 divisi resmi
    if (!(await columnExists(connection, 'Tabel_Divisi', 'aktif'))) {
      await connection.query(
        'ALTER TABLE Tabel_Divisi ADD COLUMN aktif BOOLEAN NOT NULL DEFAULT TRUE AFTER foto'
      );
      console.log('  + Tabel_Divisi.aktif ditambahkan');
    }

    const [tahfidzCheck] = await connection.query(
      "SELECT id_divisi FROM Tabel_Divisi WHERE nama_divisi = 'Tahfidz'"
    );
    if (tahfidzCheck.length === 0) {
      await connection.query(
        "UPDATE Tabel_Divisi SET nama_divisi = 'Tahfidz' WHERE nama_divisi = 'Tahfiz'"
      );
    }

    await connection.query("UPDATE Tabel_Divisi SET aktif = FALSE WHERE nama_divisi = 'MC'");

    const officialDivisions = [
      ['Tilawah', "Divisi seni melantunkan ayat suci Al-Qur'an dengan keindahan lagu (nagham) dan tajwid yang benar.", 'divisi_tilawah.jpg'],
      ['Tahfidz', "Divisi bimbingan hafalan Al-Qur'an dan pendalaman makna ayat-ayat suci.", 'divisi_tahfiz.jpg'],
      ["Syarhil Qur'an", "Divisi penyampaian pesan-pesan Al-Qur'an melalui kolaborasi pidato, tilawah, puitisasi terjemah, serta pembinaan MC.", 'divisi_syarhil.jpg'],
      ['Shalawat', 'Divisi seni tarik suara islami yang fokus pada pujian-pujian kepada Nabi Muhammad SAW.', 'divisi_shalawat.jpg'],
      ['Hadrah', 'Divisi seni rebana klasik dengan lantunan syair-syair pujian islami berirama dinamis.', 'divisi_hadrah.jpg'],
      ['Qasidah', 'Divisi seni musik vokal dan instrumental khas Timur Tengah dengan pesan-pesan dakwah.', 'divisi_qasidah.jpg'],
      ['Marawis', 'Divisi seni musik perkusi islami yang khas dengan tempo cepat dan enerjik.', 'divisi_marawis.jpg'],
      ['Kaligrafi', "Divisi seni menulis indah ayat-ayat Al-Qur'an dengan berbagai kaidah khat arab.", 'divisi_kaligrafi.jpg']
    ];

    for (const [nama, deskripsi, foto] of officialDivisions) {
      await connection.query(
        `INSERT INTO Tabel_Divisi (nama_divisi, deskripsi, foto, aktif)
         VALUES (?, ?, ?, TRUE)
         ON DUPLICATE KEY UPDATE deskripsi = VALUES(deskripsi), aktif = TRUE`,
        [nama, deskripsi, foto]
      );
    }
    console.log('  ✓ Tabel_Divisi diselaraskan (8 divisi resmi aktif)');

    // 2. Tabel_Admin: role & id_divisi
    if (!(await columnExists(connection, 'Tabel_Admin', 'role'))) {
      await connection.query(
        "ALTER TABLE Tabel_Admin ADD COLUMN role ENUM('super_admin', 'humas', 'dpk', 'pmb', 'divisi') NOT NULL DEFAULT 'super_admin' AFTER password"
      );
      console.log('  + Tabel_Admin.role ditambahkan (default super_admin)');
    }

    if (!(await columnExists(connection, 'Tabel_Admin', 'id_divisi'))) {
      await connection.query(
        'ALTER TABLE Tabel_Admin ADD COLUMN id_divisi INT NULL AFTER role'
      );
      console.log('  + Tabel_Admin.id_divisi ditambahkan');
    }

    if (!(await constraintExists(connection, 'Tabel_Admin', 'fk_admin_divisi'))) {
      await connection.query(
        'ALTER TABLE Tabel_Admin ADD CONSTRAINT fk_admin_divisi FOREIGN KEY (id_divisi) REFERENCES Tabel_Divisi(id_divisi) ON DELETE SET NULL ON UPDATE CASCADE'
      );
      console.log('  + FK fk_admin_divisi ditambahkan');
    }

    // 3. Tabel_Anggota: opsional email/password/jurusan + status Cata + tingkat_pq
    await connection.query(
      `ALTER TABLE Tabel_Anggota
       MODIFY COLUMN email VARCHAR(100) NULL,
       MODIFY COLUMN password VARCHAR(255) NULL,
       MODIFY COLUMN jurusan VARCHAR(100) NULL,
       MODIFY COLUMN status ENUM('Cata', 'Aktif', 'Alumni', 'Nonaktif') DEFAULT 'Aktif'`
    );
    if (!(await columnExists(connection, 'Tabel_Anggota', 'tingkat_pq'))) {
      await connection.query(
        'ALTER TABLE Tabel_Anggota ADD COLUMN tingkat_pq TINYINT NULL AFTER status'
      );
      console.log('  + Tabel_Anggota.tingkat_pq ditambahkan');
    }
    console.log('  ✓ Tabel_Anggota diperbarui');

    // 4. Tabel_Pertemuan
    await connection.query(`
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
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);
    console.log('  ✓ Tabel_Pertemuan siap');

    // 5. Tabel_Absensi
    await connection.query(`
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
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);
    console.log('  ✓ Tabel_Absensi siap');

    console.log('[migrate-absensi] Migrasi selesai tanpa error.');
  } catch (error) {
    console.error('[migrate-absensi] Gagal menjalankan migrasi:', error.message);
    process.exitCode = 1;
  } finally {
    if (connection) connection.release();
    await db.end();
  }
}

runMigration();
