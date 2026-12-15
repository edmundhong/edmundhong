// Local-only stand-in for Neon Auth and private storage. Runs the real schema and API.
import { PGlite } from '@electric-sql/pglite';
import { readFile } from 'node:fs/promises';
import { handler } from '../neon/api.js';
export async function demoApi() {
  const db = new PGlite();
  const user = { id: crypto.randomUUID(), email: 'editor@example.test', name: 'Editor' };
  const token = crypto.randomUUID(),
    objects = new Map();
  await db.exec('create schema neon_auth; create table neon_auth."user" (id uuid primary key);');
  await db.exec(await readFile(new URL('../neon/schema.sql', import.meta.url), 'utf8'));
  await db.query('insert into neon_auth."user" values ($1)', [user.id]);
  await db.query('insert into journal_editor(user_id) values ($1)', [user.id]);
  const query = async (sql, params) => (await db.query(sql, params)).rows;
  return {
    db,
    user,
    token,
    objects,
    fetch: handler({
      query,
      verify: async (auth) =>
        auth === 'Bearer ' + token
          ? user.id
          : auth === 'Bearer outsider'
            ? '00000000-0000-0000-0000-000000000001'
            : null,
      object: async (name, method, bytes) => {
        if (method === 'GET')
          return objects.has(name)
            ? new Response(objects.get(name))
            : new Response(null, { status: 404 });
        if (method === 'PUT') objects.set(name, bytes);
        if (method === 'DELETE') objects.delete(name);
        return new Response(null);
      },
    }),
    async auth(req, res, route) {
      const allowed = req.headers.cookie?.includes('demo=' + token);
      const reply = (data, code = 200) =>
        res.writeHead(code, { 'Content-Type': 'application/json' }).end(JSON.stringify(data));
      if (route === 'get-session')
        return reply(
          allowed
            ? {
                user,
                session: { userId: user.id, token, expiresAt: new Date(Date.now() + 3600000) },
              }
            : null,
        );
      if (route === 'sign-in/email') {
        const data = await new Request('http://localhost', {
          method: 'POST',
          body: req,
          duplex: 'half',
        }).json();
        if (data.email === user.email && data.password === 'demo-only') {
          res.setHeader(
            'Set-Cookie',
            'demo=' + token + '; Path=/api/studio-auth; HttpOnly; SameSite=Strict',
          );
          return reply({ token, user });
        }
      }
      if (route === 'token' && allowed) return reply({ token });
      if (route === 'sign-out') {
        res.setHeader('Set-Cookie', 'demo=; Max-Age=0; Path=/api/studio-auth');
        return reply({ success: true });
      }
      return reply({ message: 'Unavailable in demo' }, 403);
    },
  };
}
