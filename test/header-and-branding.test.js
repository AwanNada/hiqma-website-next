const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ejs = require('ejs');

const pages = [
  'index',
  'profil',
  'prestasi',
  'publikasi',
  'detail-publikasi',
  'booking'
];

async function renderPage(page) {
  return ejs.renderFile(path.join(__dirname, '..', 'views', 'pages', `${page}.ejs`));
}

test('all public pages render shared header structure and mobile controls', async () => {
  for (const page of pages) {
    const html = await renderPage(page);
    const headerMatch = html.match(/<header[\s\S]*?<\/header>/);
    assert.ok(headerMatch, `${page} should render <header>`);

    const header = headerMatch[0];
    assert.ok(header.includes('id="mobile-menu-btn"'), `${page} header missing #mobile-menu-btn`);
    assert.ok(header.includes('id="mobile-menu"'), `${page} header missing #mobile-menu`);
    assert.ok(header.includes('/Images/Logo-UinJkt.png'), `${page} header missing UIN logo`);
    assert.ok(header.includes('/Images/Logo-Hiqma-uinjkt.png'), `${page} header missing HIQMA logo`);

    for (const href of ['/', '/profil', '/prestasi', '/publikasi', '/booking']) {
      assert.ok(header.includes(`href="${href}"`), `${page} header missing link ${href}`);
    }
  }
});

test('public pages and admin pages remove all kabinet/ashfiya references', async () => {
  const forbidden = /kabinet|ashfiya|logo-kabinet/i;

  for (const page of pages) {
    const html = await renderPage(page);
    assert.equal(forbidden.test(html), false, `${page} still contains kabinet/ashfiya reference`);
  }

  for (const adminFile of ['login.html', 'dashboard.html']) {
    const html = fs.readFileSync(path.join(__dirname, '..', 'public', 'admin', adminFile), 'utf8');
    assert.equal(forbidden.test(html), false, `admin/${adminFile} still contains kabinet/ashfiya reference`);
  }
});

test('branding removes UKM from titles, header, footer, and admin pages', async () => {
  for (const page of pages) {
    const html = await renderPage(page);
    const title = html.match(/<title>([\s\S]*?)<\/title>/i)?.[1] || '';
    const header = html.match(/<header[\s\S]*?<\/header>/)?.[0] || '';
    const footer = html.match(/<footer[\s\S]*?<\/footer>/)?.[0] || '';

    assert.equal(/\bUKM\b/.test(title), false, `${page} <title> still contains UKM`);
    assert.equal(/\bUKM\b/.test(header), false, `${page} <header> still contains UKM`);
    assert.equal(/\bUKM\b/.test(footer), false, `${page} <footer> still contains UKM`);
    assert.ok(footer.includes('Profil Organisasi'), `${page} footer should link Profil Organisasi`);
    assert.equal(footer.includes('Profil &amp; Struktur'), false, `${page} footer still says Profil & Struktur`);
  }

  for (const adminFile of ['login.html', 'dashboard.html']) {
    const html = fs.readFileSync(path.join(__dirname, '..', 'public', 'admin', adminFile), 'utf8');
    assert.equal(/\bUKM\b/.test(html), false, `admin/${adminFile} still contains UKM`);
    assert.ok(html.includes('Portal Admin'), `admin/${adminFile} missing Portal Admin`);
    assert.ok(html.includes('HIQMA UIN Jakarta'), `admin/${adminFile} missing HIQMA UIN Jakarta`);
  }
});

test('profil page replaces Struktur Kepengurusan with Sistem Pendidikan and preserves 1988 history', async () => {
  const html = await renderPage('profil');

  assert.ok(html.includes('id="tab-btn-pendidikan"'));
  assert.ok(html.includes('id="tab-content-pendidikan"'));
  assert.equal(html.includes('id="tab-content-kepengurusan"'), false);
  assert.ok(html.includes('Pendidikan Al-Qur\'an'));
  assert.ok(html.includes('Pendidikan Divisi'));
  assert.ok(html.includes('Pendidikan Organisasi'));
  assert.ok(html.includes('Unit Kegiatan Mahasiswa (UKM)'));
});

test('index page implements hero shader, 4 pillars without old stats, and welcome modal with Alif & Elif', async () => {
  const html = await renderPage('index');
  const heroMatch = html.match(/<section id="hero-section"[\s\S]*?<\/section>/);
  assert.ok(heroMatch, 'index should render #hero-section');
  const hero = heroMatch[0];

  assert.ok(hero.includes('id="hero-shader-canvas"'));
  assert.ok(hero.includes('Damai Bersama Al-Qur\'an'));
  assert.ok(hero.includes('href="/profil"'));
  assert.equal(hero.includes('href="/booking"'), false, 'Hero must not include Booking Talent CTA');
  assert.equal(hero.includes('animate-ping'), false, 'Hero must not include animate-ping dot');

  assert.ok(html.includes('id="welcome-modal"'));
  assert.ok(html.includes('/Images/alif.png'));
  assert.ok(html.includes('/Images/elif.png'));
  assert.ok(html.includes('/js/hero-shader.js'));
  assert.equal(html.includes('Tahunberdiribaru.png'), false);
  assert.equal(html.includes('>100+<'), false);
});

test('publikasi, profil, and booking keep full-width containers and synchronized publication filtering', async () => {
  const publikasiHtml = await renderPage('publikasi');
  assert.ok(publikasiHtml.includes('class="w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-8"'));
  assert.ok(publikasiHtml.includes('min-h-[260px] content-start'));
  assert.ok(publikasiHtml.includes('function applyPublicationFilters()'));
  assert.ok(publikasiHtml.includes('id="publications-empty-state"'));
  assert.ok(publikasiHtml.includes('function escapeHtml('));

  const profilHtml = await renderPage('profil');
  assert.ok(profilHtml.includes('class="w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8"'));
  assert.ok(profilHtml.includes('id="tab-content-pendidikan" class="tab-pane w-full max-w-7xl mx-auto'));

  const bookingHtml = await renderPage('booking');
  assert.ok(bookingHtml.includes('class="w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mt-10 relative z-10"'));
  assert.ok(bookingHtml.includes('id="booking-dokumentasi-tab" class="w-full max-w-7xl mx-auto'));
  assert.ok(bookingHtml.includes('id="booking-form-tab" class="w-full max-w-7xl mx-auto'));
});
