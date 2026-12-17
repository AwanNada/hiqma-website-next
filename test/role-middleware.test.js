const test = require('node:test');
const assert = require('node:assert/strict');
const { requireRole, canAccessEducationScope } = require('../middleware/roleMiddleware');

function runMiddleware(middleware, req) {
  let calledNext = false;
  let statusCode = 200;
  let body = null;

  const res = {
    status(code) {
      statusCode = code;
      return this;
    },
    json(payload) {
      body = payload;
      return this;
    }
  };

  middleware(req, res, () => {
    calledNext = true;
  });

  return { calledNext, statusCode, body };
}

test('requireRole allows authorized roles and blocks unauthorized roles', () => {
  const onlyHumasOrSuper = requireRole('super_admin', 'humas');

  assert.equal(runMiddleware(onlyHumasOrSuper, { admin: { role: 'super_admin' } }).calledNext, true);
  assert.equal(runMiddleware(onlyHumasOrSuper, { admin: { role: 'humas' } }).calledNext, true);

  const blockedDpk = runMiddleware(onlyHumasOrSuper, { admin: { role: 'dpk' } });
  assert.equal(blockedDpk.calledNext, false);
  assert.equal(blockedDpk.statusCode, 403);

  const missingRole = runMiddleware(onlyHumasOrSuper, { admin: { id: 1 } });
  assert.equal(missingRole.calledNext, false);
  assert.equal(missingRole.statusCode, 401);
});

test('canAccessEducationScope enforces role isolation for PD and PQ', () => {
  assert.equal(canAccessEducationScope({ role: 'super_admin' }, { jenis: 'PD', id_divisi: 1 }).ok, true);
  assert.equal(canAccessEducationScope({ role: 'super_admin' }, { jenis: 'PQ', id_divisi: null }).ok, true);

  assert.equal(canAccessEducationScope({ role: 'dpk' }, { jenis: 'PQ', id_divisi: null }).ok, true);
  assert.equal(canAccessEducationScope({ role: 'dpk' }, { jenis: 'PD', id_divisi: 1 }).ok, false);

  assert.equal(canAccessEducationScope({ role: 'pmb' }, { jenis: 'PD', id_divisi: 3 }).ok, true);
  assert.equal(canAccessEducationScope({ role: 'pmb' }, { jenis: 'PQ', id_divisi: null }).ok, false);

  const divTilawah = { role: 'divisi', id_divisi: 1 };
  assert.equal(canAccessEducationScope(divTilawah, { jenis: 'PD', id_divisi: 1 }).ok, true);
  assert.equal(canAccessEducationScope(divTilawah, { jenis: 'PD', id_divisi: 2 }).ok, false);
  assert.equal(canAccessEducationScope(divTilawah, { jenis: 'PQ', id_divisi: null }).ok, false);

  assert.equal(canAccessEducationScope({ role: 'humas' }, { jenis: 'PD', id_divisi: 1 }).ok, false);
  assert.equal(canAccessEducationScope({ role: 'humas' }, { jenis: 'PQ', id_divisi: null }).ok, false);
});
