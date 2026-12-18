const db = require('../config/db');
const { INITIAL_PRESTASI } = require('../utils/prestasiSeedData');

async function columnExists(connection, tableName, columnName) {
  const [rows] = await connection.query(
    `SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?`,
    [tableName, columnName]
  );
  return rows.length > 0;
}

async function indexExists(connection, tableName, indexName) {
  const [rows] = await connection.query(
    `SELECT 1 FROM INFORMATION_SCHEMA.STATISTICS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND INDEX_NAME = ?`,
    [tableName, indexName]
  );
  return rows.length > 0;
}

async function runMigration() {
  const targetDb = process.env.DB_NAME || 'db_hiqma';
  console.log(`[migrate-v2] Menjalankan migrasi non-destruktif pada database: ${targetDb}`);

  let connection;
  try {
    connection = await db.getConnection();

    // 1. Tabel_Anggota: tambah kolom no_trik & fakultas
    if (!(await columnExists(connection, 'Tabel_Anggota', 'no_trik'))) {
      await connection.query(
        'ALTER TABLE Tabel_Anggota ADD COLUMN no_trik VARCHAR(30) NULL AFTER nim'
      );
      console.log('  + Tabel_Anggota.no_trik ditambahkan');
    }

    if (!(await indexExists(connection, 'Tabel_Anggota', 'uq_anggota_no_trik'))) {
      await connection.query(
        'ALTER TABLE Tabel_Anggota ADD UNIQUE INDEX uq_anggota_no_trik (no_trik)'
      );
      console.log('  + Index unik uq_anggota_no_trik ditambahkan');
    }

    if (!(await columnExists(connection, 'Tabel_Anggota', 'fakultas'))) {
      await connection.query(
        'ALTER TABLE Tabel_Anggota ADD COLUMN fakultas VARCHAR(100) NULL AFTER password'
      );
      console.log('  + Tabel_Anggota.fakultas ditambahkan');
    }
    console.log('  ✓ Tabel_Anggota siap');

    // 2. Tabel_Prestasi
    await connection.query(`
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
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);
    console.log('  ✓ Tabel_Prestasi siap');

    // 3. Tabel_Pengaturan
    await connection.query(`
      CREATE TABLE IF NOT EXISTS Tabel_Pengaturan (
        kunci VARCHAR(100) PRIMARY KEY,
        nilai VARCHAR(255) NOT NULL,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);
    await connection.query(
      "INSERT IGNORE INTO Tabel_Pengaturan (kunci, nilai) VALUES ('beranda_prestasi_mode', 'unggulan')"
    );
    console.log('  ✓ Tabel_Pengaturan siap (default beranda_prestasi_mode = unggulan)');

    // 4. Seed 79 data prestasi historis (hanya jika Tabel_Prestasi masih kosong)
    const [[countRow]] = await connection.query('SELECT COUNT(*) AS total FROM Tabel_Prestasi');
    if (Number(countRow.total) === 0) {
      await connection.beginTransaction();
      try {
        for (const item of INITIAL_PRESTASI) {
          await connection.query(
            `INSERT INTO Tabel_Prestasi (juara, kategori, event, tahun, tingkat, is_featured)
             VALUES (?, ?, ?, ?, ?, ?)`,
            [item.juara, item.kategori, item.event, item.tahun, item.tingkat, item.is_featured ? 1 : 0]
          );
        }
        await connection.commit();
        console.log(`  + Seed berhasil: ${INITIAL_PRESTASI.length} data prestasi historis ditambahkan`);
      } catch (seedErr) {
        await connection.rollback();
        throw seedErr;
      }
    } else {
      console.log(`  ✓ Seed dilewati (Tabel_Prestasi sudah berisi ${countRow.total} baris)`);
    }

    console.log('[migrate-v2] Migrasi selesai tanpa error.');
  } catch (error) {
    console.error('[migrate-v2] Gagal menjalankan migrasi:', error.message);
    process.exitCode = 1;
  } finally {
    if (connection) connection.release();
    await db.end();
  }
}

runMigration();