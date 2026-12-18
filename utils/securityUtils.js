const sanitizeHtml = require('sanitize-html');

const ALLOWED_KATEGORI = ['Berita', 'Artikel', 'Pengumuman'];
const ALLOWED_PUB_STATUS = ['Draft', 'Published'];
const ALLOWED_GALERI_TIPE = ['Foto', 'Video'];
const ALLOWED_BOOKING_STATUS = ['Menunggu', 'Diproses', 'Diterima', 'Ditolak', 'Selesai'];
const ALLOWED_PRESTASI_TINGKAT = [
  'Internasional',
  'Nasional',
  'Jawa-Madura',
  'Jabodetabek',
  'Provinsi',
  'Kota',
  'Mahasiswa',
  'Umum'
];
const ALLOWED_BERANDA_PRESTASI_MODE = ['unggulan', 'terbaru'];

function cleanString(value) {
  return typeof value === 'string' ? value.trim() : '';
}

function isIsoDate(value) {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);
}

// 1. Sanitasi HTML dari editor Quill (allowlist ketat)
function sanitizeArticleHtml(rawHtml) {
  if (typeof rawHtml !== 'string') return '';
  return sanitizeHtml(rawHtml, {
    allowedTags: [
      'p', 'br', 'strong', 'b', 'em', 'i', 'u', 's',
      'h1', 'h2', 'h3', 'ul', 'ol', 'li', 'blockquote', 'a', 'img'
    ],
    allowedAttributes: {
      a: ['href', 'target', 'rel'],
      img: ['src', 'alt']
    },
    allowedSchemes: ['http', 'https'],
    transformTags: {
      a: sanitizeHtml.simpleTransform('a', { rel: 'noopener noreferrer' })
    }
  }).trim();
}

// 2. Validasi URL aman (blokir javascript:, data:, dll.)
function isSafeHttpUrl(value) {
  if (typeof value !== 'string') return false;
  try {
    const parsed = new URL(value.trim());
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

// 3. Cek magic bytes (sidik jari biner asli JPEG, PNG, GIF, WebP)
function validateImageBuffer(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 3) return false;

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return true;
  }
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47 &&
    buffer[4] === 0x0d && buffer[5] === 0x0a && buffer[6] === 0x1a && buffer[7] === 0x0a
  ) {
    return true;
  }
  // GIF: GIF87a atau GIF89a
  if (buffer.length >= 6) {
    const header = buffer.toString('ascii', 0, 6);
    if (header === 'GIF87a' || header === 'GIF89a') return true;
  }
  // WebP: RIFF....WEBP
  if (
    buffer.length >= 12 &&
    buffer.toString('ascii', 0, 4) === 'RIFF' &&
    buffer.toString('ascii', 8, 12) === 'WEBP'
  ) {
    return true;
  }

  return false;
}

// 4. Validasi payload publikasi
function validatePublikasiInput(body) {
  const judul = cleanString(body?.judul);
  const kategori = cleanString(body?.kategori);
  const status = cleanString(body?.status) || 'Draft';
  const isi = sanitizeArticleHtml(body?.isi);

  if (!judul || !isi || !kategori) {
    return { ok: false, message: 'Judul, isi, dan kategori wajib diisi.' };
  }
  if (judul.length > 255) {
    return { ok: false, message: 'Judul maksimal 255 karakter.' };
  }
  if (!ALLOWED_KATEGORI.includes(kategori)) {
    return { ok: false, message: `Kategori harus salah satu dari: ${ALLOWED_KATEGORI.join(', ')}.` };
  }
  if (!ALLOWED_PUB_STATUS.includes(status)) {
    return { ok: false, message: `Status harus salah satu dari: ${ALLOWED_PUB_STATUS.join(', ')}.` };
  }

  return { ok: true, data: { judul, isi, kategori, status } };
}

// 5. Validasi payload galeri
function validateGaleriInput(body) {
  const nama_kegiatan = cleanString(body?.nama_kegiatan);
  const keterangan = cleanString(body?.keterangan) || null;
  const tgl_kegiatan = cleanString(body?.tgl_kegiatan);
  const tipe = cleanString(body?.tipe);
  const file_url = cleanString(body?.file_url);

  if (!nama_kegiatan || !tgl_kegiatan || !tipe) {
    return { ok: false, message: 'Nama kegiatan, tanggal, dan tipe wajib diisi.' };
  }
  if (nama_kegiatan.length > 255) {
    return { ok: false, message: 'Nama kegiatan maksimal 255 karakter.' };
  }
  if (keterangan && keterangan.length > 1000) {
    return { ok: false, message: 'Keterangan maksimal 1000 karakter.' };
  }
  if (!isIsoDate(tgl_kegiatan)) {
    return { ok: false, message: 'Format tanggal kegiatan harus YYYY-MM-DD.' };
  }
  if (!ALLOWED_GALERI_TIPE.includes(tipe)) {
    return { ok: false, message: 'Tipe dokumentasi harus Foto atau Video.' };
  }
  if (tipe === 'Video' && !isSafeHttpUrl(file_url)) {
    return { ok: false, message: 'Tautan video wajib berupa URL http:// atau https:// yang valid.' };
  }

  return { ok: true, data: { nama_kegiatan, keterangan, tgl_kegiatan, tipe, file_url } };
}

// 6. Validasi payload booking publik
function validateBookingPayload(body) {
  const nama_pemohon = cleanString(body?.nama_pemohon);
  const instansi = cleanString(body?.instansi) || null;
  const kontak = cleanString(body?.kontak);
  const email = cleanString(body?.email) || null;
  const nama_acara = cleanString(body?.nama_acara);
  const tanggal_acara = cleanString(body?.tanggal_acara);
  const lokasi = cleanString(body?.lokasi);
  const catatan = cleanString(body?.catatan) || '';
  const layanan_lainnya = cleanString(body?.layanan_lainnya) || '';
  const layanan = Array.isArray(body?.layanan)
    ? body.layanan.filter((item) => typeof item === 'string' && item.trim() !== '').map((s) => s.trim())
    : [];

  if (!nama_pemohon || !kontak || !nama_acara || !tanggal_acara || !lokasi || layanan.length === 0) {
    return { ok: false, message: 'Semua kolom wajib diisi dengan benar dan harus memilih minimal satu layanan.' };
  }
  if (nama_pemohon.length > 150 || (instansi && instansi.length > 150) || nama_acara.length > 150) {
    return { ok: false, message: 'Nama pemohon, instansi, atau nama acara maksimal 150 karakter.' };
  }
  if (kontak.length > 30 || kontak.replace(/\D/g, '').length < 8) {
    return { ok: false, message: 'Nomor kontak/WhatsApp tidak valid (minimal 8 digit).' };
  }
  if (email && (email.length > 100 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) {
    return { ok: false, message: 'Format email tidak valid.' };
  }
  if (!isIsoDate(tanggal_acara)) {
    return { ok: false, message: 'Format tanggal acara harus YYYY-MM-DD.' };
  }
  if (lokasi.length > 500 || catatan.length > 2000 || layanan_lainnya.length > 200) {
    return { ok: false, message: 'Lokasi atau catatan terlalu panjang.' };
  }
  if (layanan.length > 15) {
    return { ok: false, message: 'Pilihan layanan melebihi batas wajar.' };
  }

  return {
    ok: true,
    data: {
      nama_pemohon,
      instansi,
      kontak,
      email,
      nama_acara,
      tanggal_acara,
      lokasi,
      catatan,
      layanan_lainnya,
      layanan
    }
  };
}

// 7. Validasi update status booking admin
function validateBookingStatusUpdate(body) {
  const status = cleanString(body?.status);
  const catatan_admin = cleanString(body?.catatan_admin) || null;

  if (!ALLOWED_BOOKING_STATUS.includes(status)) {
    return {
      ok: false,
      message: `Status booking harus salah satu dari: ${ALLOWED_BOOKING_STATUS.join(', ')}.`
    };
  }
  if (catatan_admin && catatan_admin.length > 1000) {
    return { ok: false, message: 'Catatan admin maksimal 1000 karakter.' };
  }

  return { ok: true, data: { status, catatan_admin } };
}

// 8. Validasi payload prestasi (tambah/edit)
function validatePrestasiInput(body) {
  const juara = cleanString(body?.juara);
  const kategori = cleanString(body?.kategori);
  const event = cleanString(body?.event);
  const tahun = Number(body?.tahun);
  const tingkat = cleanString(body?.tingkat);
  const nama_peraih = cleanString(body?.nama_peraih) || null;

  const rawFeatured = body?.is_featured;
  const is_featured =
    rawFeatured === true ||
    rawFeatured === 1 ||
    rawFeatured === '1' ||
    String(rawFeatured || '').toLowerCase() === 'true' ||
    String(rawFeatured || '').toLowerCase() === 'on';

  if (!juara || !kategori || !event || !tingkat) {
    return { ok: false, message: 'Juara, kategori/cabang, nama event, dan tingkat wajib diisi.' };
  }
  if (juara.length > 100 || kategori.length > 150 || event.length > 255) {
    return { ok: false, message: 'Panjang teks juara, kategori, atau event melebihi batas.' };
  }
  if (!Number.isInteger(tahun) || tahun < 1988 || tahun > 2100) {
    return { ok: false, message: 'Tahun prestasi harus angka antara 1988 sampai 2100.' };
  }
  if (!ALLOWED_PRESTASI_TINGKAT.includes(tingkat)) {
    return {
      ok: false,
      message: `Tingkat prestasi harus salah satu dari: ${ALLOWED_PRESTASI_TINGKAT.join(', ')}.`
    };
  }
  if (nama_peraih && nama_peraih.length > 200) {
    return { ok: false, message: 'Nama peraih/tim maksimal 200 karakter.' };
  }

  return {
    ok: true,
    data: { juara, kategori, event, tahun, tingkat, nama_peraih, is_featured }
  };
}

// 9. Validasi mode tampilan prestasi di Beranda
function validateBerandaPrestasiMode(value) {
  const mode = cleanString(value).toLowerCase();
  if (!ALLOWED_BERANDA_PRESTASI_MODE.includes(mode)) {
    return { ok: false, message: 'Mode beranda harus "unggulan" atau "terbaru".' };
  }
  return { ok: true, data: { mode } };
}

module.exports = {
  ALLOWED_BOOKING_STATUS,
  ALLOWED_PRESTASI_TINGKAT,
  ALLOWED_BERANDA_PRESTASI_MODE,
  sanitizeArticleHtml,
  isSafeHttpUrl,
  validateImageBuffer,
  validatePublikasiInput,
  validateGaleriInput,
  validateBookingPayload,
  validateBookingStatusUpdate,
  validatePrestasiInput,
  validateBerandaPrestasiMode
};