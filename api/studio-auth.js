// Same-origin session cookies for mobile browsers. Only forward Studio auth operations.
const base = 'https://ep-cool-union-bijs7oza.neonauth.c-5.ap-southeast-1.aws.neon.tech/neondb/auth';
const actions = new Map([
  ['get-session', 'GET'],
  ['token', 'GET'],
  ['sign-in/email', 'POST'],
  ['sign-out', 'POST'],
  ['email-otp/request-password-reset', 'POST'],
  ['email-otp/reset-password', 'POST'],
]);
const owner = 'edmundhongkf@gmail.com';
export default async function studioAuth(req, res) {
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('Content-Type', 'application/json');
  const fail = (code) =>
    res.writeHead(code).end(JSON.stringify({ message: 'Request unavailable' }));
  const route = req.query.route;
  if (actions.get(route) !== req.method) return fail(404);
  const host = req.headers.host;
  const origin = /^127\.0\.0\.1:\d+$/.test(host) ? 'http://' + host : 'https://' + host;
  if (req.headers.origin && req.headers.origin !== origin) return fail(403);
  const headers = { 'Content-Type': 'application/json', Origin: origin };
  const cookie = (req.headers.cookie || '')
    .split(/;\s*/)
    .filter((c) => c.startsWith('__Secure-neon-auth.'))
    .join('; ');
  if (cookie) headers.Cookie = cookie;
  let body;
  if (req.method === 'POST') {
    if (
      req.headers.origin !== origin ||
      !req.headers['content-type']?.startsWith('application/json')
    )
      return fail(403);
    const { email, password, otp } = req.body || {};
    if (
      route !== 'sign-out' &&
      (typeof email !== 'string' || email.trim().toLowerCase() !== owner)
    ) {
      if (route === 'email-otp/request-password-reset') return res.end('{"success":true}');
      return fail(403);
    }
    body = JSON.stringify(route === 'sign-out' ? {} : { email: owner, password, otp });
  }
  try {
    const upstream = await fetch(base + '/' + route, {
      method: req.method,
      headers,
      body,
      redirect: 'error',
    });
    const cookies = upstream.headers
      .getSetCookie()
      .filter((c) => c.startsWith('__Secure-neon-auth.'))
      .map((c) =>
        c.replace(/;\s*Domain=[^;]+/gi, '').replace(/;\s*Path=[^;]*/gi, '; Path=/api/studio-auth'),
      );
    if (cookies.length) res.setHeader('Set-Cookie', cookies);
    for (const name of ['set-auth-jwt', 'set-auth-token'])
      if (upstream.headers.has(name)) res.setHeader(name, upstream.headers.get(name));
    res.writeHead(upstream.status).end(await upstream.text());
  } catch {
    return fail(502);
  }
}
