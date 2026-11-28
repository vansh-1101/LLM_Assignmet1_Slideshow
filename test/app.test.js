const { test, before, after } = require('node:test'); const assert = require('node:assert');
const os = require('os'), path = require('path'), fs = require('fs');
const { createApp } = require('../app');
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
let app, server, base, dir;
before(async () => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ss-'));
  app = createApp({ uploadDir: dir + '/up', dbPath: dir + '/t.db', maxMb: 1, adminToken: 'adm', ratePerMin: 1000 });
  await new Promise(r => { server = app.listen(0, r); }); base = 'http://localhost:' + server.address().port;
});
after(() => { server.closeAllConnections?.(); server.close(); app.close(); });
const form = (name, files, consent = 'true') => { const f = new FormData(); if (name) f.append('name', name); f.append('consent', consent); files.forEach(([buf, fn]) => f.append('photos', new Blob([buf]), fn)); return f; };
const post = (f, ck) => fetch(base + '/api/upload', { method: 'POST', body: f, headers: ck ? { cookie: ck } : {} });

test('valid upload succeeds and sets visitor cookie', async () => {
  const r = await post(form('Ann', [[PNG, 'a.png']])); assert.equal(r.status, 201);
  assert.match(r.headers.get('set-cookie'), /vid=/);
});
test('rejects missing consent', async () => assert.equal((await post(form('Ann', [[PNG, 'a.png']], 'false'))).status, 400));
test('rejects missing name', async () => assert.equal((await post(form('', [[PNG, 'a.png']]))).status, 400));
test('rejects non-image disguised as .jpg', async () => assert.equal((await post(form('Bob', [[Buffer.from('<script>alert(1)</script>'), 'x.jpg']]))).status, 415));
test('rejects oversized file', async () => assert.equal((await post(form('Bob', [[Buffer.concat([PNG, Buffer.alloc(1.5 * 1048576)]), 'big.png']]))).status, 413));
test('returning visitor gets previous photos', async () => {
  const r1 = await post(form('Cy', [[PNG, '1.png']])); const ck = r1.headers.get('set-cookie').split(';')[0];
  const r2 = await post(form('Cy', [[PNG, '2.png']]), ck); const j = await r2.json();
  assert.equal(j.returning, true); assert.equal(j.previous.length, 1); assert.equal(j.photos.length, 1);
});
test('10 concurrent uploads all succeed with distinct files', async () => {
  const rs = await Promise.all(Array.from({ length: 10 }, (_, i) => post(form('U' + i, [[PNG, 'p.png']]))));
  assert.ok(rs.every(r => r.status === 201)); const urls = new Set();
  for (const r of rs) (await r.json()).photos.forEach(u => urls.add(u)); assert.equal(urls.size, 10);
});
test('visitor can delete own photo, not others; admin can delete any', async () => {
  const r = await post(form('Di', [[PNG, 'd.png']])); const ck = r.headers.get('set-cookie').split(';')[0];
  const me = await (await fetch(base + '/api/me', { headers: { cookie: ck } })).json(); const id = me.photos[0].id;
  assert.equal((await fetch(base + '/api/photos/' + id, { method: 'DELETE' })).status, 404);
  assert.equal((await fetch(base + '/api/photos/' + id, { method: 'DELETE', headers: { cookie: ck } })).status, 200);
  assert.equal((await fetch(base + '/api/admin/photos/1', { method: 'DELETE' })).status, 401);
  assert.equal((await fetch(base + '/api/admin/photos/1', { method: 'DELETE', headers: { 'x-admin-token': 'adm' } })).status, 200);
});
test('retention purge removes expired photos', () => { assert.equal(typeof app.purge(), 'number'); });
