const test = require('node:test');
const assert = require('node:assert/strict');
const {
  sanitizeArticleHtml,
  isSafeHttpUrl,
  validateImageBuffer,
  validatePublikasiInput,
  validateGaleriInput,
  validateBookingPayload
} = require('../utils/securityUtils');
const { createRateLimiter } = require('../middleware/rateLimitMiddleware');
const { getJwtSecret } = require('../utils/jwtConfig');

test('sanitizeArticleHtml strips scripts, event handlers, and javascript URLs', () => {
  const dirty =
    '<script>alert(1)</script><p>Halo <strong>HIQMA</strong></p>' +
    '<img src="https://example.com/a.jpg" onerror="alert(2)">' +
    '<a href="javascript:alert(3)">Bahaya</a>' +
    '<a href="https://hiqma.org">Aman</a>';

  const clean = sanitizeArticleHtml(dirty);
  assert.equal(clean.includes('<script>'), false);
  assert.equal(clean.includes('onerror'), false);
  assert.equal(clean.includes('javascript:'), false);
  assert.ok(clean.includes('<p>Halo <strong>HIQMA</strong></p>'));
  assert.ok(clean.includes('rel="noopener noreferrer"'));
});

test('isSafeHttpUrl only allows http and https protocols', () => {
  assert.equal(isSafeHttpUrl('https://youtube.com/watch?v=abc'), true);
  assert.equal(isSafeHttpUrl('http://example.com/video.mp4'), true);
  assert.equal(isSafeHttpUrl('javascript:alert(1)'), false);
  assert.equal(isSafeHttpUrl('data:text/html,<script>alert(1)</script>'), false);
  assert.equal(isSafeHttpUrl('bukan-url'), false);
});

test('validateImageBuffer verifies real JPEG/PNG/GIF/WebP magic bytes', () => {
  assert.equal(validateImageBuffer(Buffer.from([0xff, 0xd8, 0xff, 0xe0])), true);
  assert.equal(validateImageBuffer(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])), true);
  assert.equal(validateImageBuffer(Buffer.from('GIF89a......')), true);
  assert.equal(validateImageBuffer(Buffer.from('RIFF1234WEBP')), true);
  assert.equal(validateImageBuffer(Buffer.from('<html>bukan gambar</html>')), false);
  assert.equal(validateImageBuffer(Buffer.from('')), false);
});

test('validatePublikasiInput, validateGaleriInput, and validateBookingPayload reject invalid inputs', () => {
  assert.equal(
    validatePublikasiInput({ judul: 'Berita Baru', isi: '<p>Konten</p>', kategori: 'Berita', status: 'Published' }).ok,
    true
  );
  assert.equal(
    validatePublikasiInput({ judul: 'X', isi: '<script>alert(1)</script>', kategori: 'Berita' }).ok,
    false
  );
  assert.equal(
    validatePublikasiInput({ judul: 'X', isi: '<p>Isi</p>', kategori: 'KategoriAsal' }).ok,
    false
  );

  assert.equal(
    validateGaleriInput({ nama_kegiatan: 'Haflah', tgl_kegiatan: '2026-12-01', tipe: 'Video', file_url: 'javascript:alert(1)' }).ok,
    false
  );
  assert.equal(
    validateGaleriInput({ nama_kegiatan: 'Haflah', tgl_kegiatan: '2026-12-01', tipe: 'Video', file_url: 'https://youtu.be/abc123' }).ok,
    true
  );

  assert.equal(
    validateBookingPayload({
      nama_pemohon: 'Ahmad',
      kontak: '081234567890',
      email: 'ahmad@example.com',
      nama_acara: 'Haflah',
      tanggal_acara: '2026-12-20',
      lokasi: 'Auditorium UIN',
      layanan: ['Tilawah']
    }).ok,
    true
  );
  assert.equal(
    validateBookingPayload({
      nama_pemohon: 'Ahmad',
      kontak: '123',
      email: 'email-salah',
      nama_acara: 'Haflah',
      tanggal_acara: '20-12-2026',
      lokasi: 'UIN',
      layanan: ['Tilawah']
    }).ok,
    false
  );
});

test('createRateLimiter blocks requests exceeding max with HTTP 429', () => {
  const limiter = createRateLimiter({ windowMs: 60000, max: 2, message: 'Limit tercapai' });

  const invoke = () => {
    let calledNext = false;
    let statusCode = 200;
    const headers = {};
    const req = { headers: { 'x-forwarded-for': '203.0.113.10' } };
    const res = {
      setHeader(k, v) { headers[k] = v; },
      status(code) { statusCode = code; return this; },
      json() { return this; }
    };
    limiter(req, res, () => { calledNext = true; });
    return { calledNext, statusCode, headers };
  };

  assert.equal(invoke().calledNext, true);
  assert.equal(invoke().calledNext, true);
  const third = invoke();
  assert.equal(third.calledNext, false);
  assert.equal(third.statusCode, 429);
  assert.ok(third.headers['Retry-After']);
});

test('getJwtSecret enforces strong secret in production', () => {
  const prevNodeEnv = process.env.NODE_ENV;
  const prevVercel = process.env.VERCEL;
  const prevSecret = process.env.JWT_SECRET;

  try {
    process.env.NODE_ENV = 'production';
    delete process.env.VERCEL;
    process.env.JWT_SECRET = 'terlalu_pendek';
    assert.throws(() => getJwtSecret(), /JWT_SECRET wajib disetel/);

    process.env.JWT_SECRET = 'a'.repeat(64);
    assert.equal(getJwtSecret(), 'a'.repeat(64));
  } finally {
    if (prevNodeEnv === undefined) delete process.env.NODE_ENV; else process.env.NODE_ENV = prevNodeEnv;
    if (prevVercel === undefined) delete process.env.VERCEL; else process.env.VERCEL = prevVercel;
    if (prevSecret === undefined) delete process.env.JWT_SECRET; else process.env.JWT_SECRET = prevSecret;
  }
});