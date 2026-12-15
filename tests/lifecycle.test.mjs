import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { createAuthClient } from '@neon/auth';
import { demoApi } from './demo-api.mjs';
import { connect, list, save, remove, photo } from '../journal/store.js';

test('a restored Neon session still uses a fresh signed token for Studio requests', async (t) => {
  const base = 'https://studio.example.test/api/studio-auth';
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    if (String(url) === base + '/get-session')
      return Response.json({ user: { id: 'test' }, session: { token: 'session-cookie' } });
    if (String(url) === base + '/token') return Response.json({ token: 'signed-token' });
    assert.equal(options.headers.Authorization, 'Bearer signed-token');
    return Response.json({ id: 'test' });
  });
  const auth = createAuthClient(base);
  await auth.getSession();
  assert.equal((await connect(auth)('/owner')).id, 'test');
});

test('SDK uploads, drafts, publishing, conflicts, unpublishing and cleanup', async (t) => {
  const local = await demoApi();
  t.after(() => local.db.close());
  const server = createServer(async (req, res) => {
    const request = new Request('http://localhost' + req.url, {
      headers: req.headers,
      method: req.method,
      body: req.method === 'GET' ? undefined : req,
      duplex: 'half',
    });
    const result = await local.fetch(request);
    res
      .writeHead(result.status, { 'Content-Type': result.headers.get('content-type') })
      .end(Buffer.from(await result.arrayBuffer()));
  }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => server.close());
  const origin = 'http://127.0.0.1:' + server.address().port;
  const client = (token) =>
    connect(token ? { token: async () => ({ data: { token } }) } : null, origin);
  const admin = client(local.token),
    visitor = client(),
    other = client('outsider');
  assert.equal((await admin('/owner')).id, local.user.id);
  await assert.rejects(other('/owner'), /does not have/);
  const fields = {
    place: 'Venice',
    country: 'Italy',
    latitude: 45.43428371,
    longitude: 12.33892618,
    taken_on: '2026-01-01',
    story: 'A sunny day',
    published: false,
  };
  const file = new Blob([new Uint8Array([255, 216, 255, 220])], { type: 'image/jpeg' });
  const { row } = await save(admin, null, fields, [
    { full: file, thumb: file },
    { full: file, thumb: file },
  ]);
  assert.equal((await list(visitor)).length, 0);
  assert.equal((await list(admin)).length, 1);
  await assert.rejects(photo(visitor, row.id, row.photos[0]));
  await assert.rejects(photo(other, row.id, row.photos[0]));
  await assert.rejects(other('/postcards', 'DELETE', row));
  await assert.rejects(visitor('/postcards', 'PUT', { ...row, published: true }));
  const images = row.photos.map((key) => ({ key }));
  const published = await save(admin, row, { ...fields, published: true }, images);
  const visible = await list(visitor);
  assert.equal(visible.length, 1);
  assert.equal(visible[0].latitude, fields.latitude);
  assert.equal(visible[0].longitude, fields.longitude);
  assert.equal((await photo(visitor, row.id, row.photos[1], true)).size, 4);
  await assert.rejects(save(admin, row, fields, images), /changed elsewhere/);
  const draft = await save(admin, published.row, fields, images.slice(0, 1));
  assert.equal(draft.cleaned, true);
  await assert.rejects(photo(visitor, row.id, row.photos[0]));
  await assert.rejects(photo(admin, row.id, row.photos[1]));
  assert.equal(await remove(admin, draft.row), true);
  assert.equal((await list(admin)).length, 0);
  await assert.rejects(photo(admin, row.id, row.photos[0]));
});
