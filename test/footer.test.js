
const test = require('node:test');
const assert = require('node:assert/strict');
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

for (const page of pages) {
  test(`${page} footer includes YouTube and Facebook`, async () => {
    const html = await renderPage(page);

    assert.ok(html.includes('href="https://youtube.com/@hiqmauinjakarta?si=eTqUP76__BvN0QP3"'));
    assert.ok(html.includes('href="https://www.facebook.com/hiqma.hiqma.940?locale=id_ID"'));
  });
}

test('all public pages use the same footer', async () => {
  const footers = await Promise.all(pages.map(async page => {
    const html = await renderPage(page);
    return html.match(/<footer[\s\S]*?<\/footer>/)?.[0].replace(/\s+/g, ' ').trim();
  }));

  assert.ok(footers.every(Boolean));
  assert.equal(new Set(footers).size, 1);
});
