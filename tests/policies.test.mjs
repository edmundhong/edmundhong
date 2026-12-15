import test from 'node:test';
import assert from 'node:assert/strict';
import { demoApi } from './demo-api.mjs';
test('one editor only, no access for other database roles or invalid sessions', async (t) => {
  const local = await demoApi();
  t.after(() => local.db.close());
  const user = crypto.randomUUID();
  await local.db.query('insert into neon_auth."user" values ($1)', [user]);
  await assert.rejects(local.db.query('insert into journal_editor(user_id) values ($1)', [user]));
  await local.db.exec('create role visitor; set role visitor;');
  for (const table of ['postcards', 'journal_editor'])
    await assert.rejects(local.db.query('select * from ' + table), /permission denied/);
  for (const path of ['/owner', '/postcards?studio=1']) {
    const result = await local.fetch(
      new Request('http://localhost' + path, { headers: { authorization: 'Bearer invalid' } }),
    );
    assert.equal(result.status, 401);
    assert.match(result.headers.get('Cache-Control'), /no-store/);
  }
});
