import test from 'node:test';
import assert from 'node:assert/strict';
import studioAuth from '../api/studio-auth.js';

test('auth proxy blocks signup, non-owner login, and cross-origin resets', async (t) => {
  const upstream = t.mock.method(globalThis, 'fetch', async () => Response.json({}));
  async function attempt(route, email, origin = 'https://edmundhong.com') {
    const req = {
      query: { route },
      method: 'POST',
      headers: { origin, host: 'edmundhong.com', 'content-type': 'application/json' },
      body: { email },
    };
    const res = {
      code: 200,
      setHeader() {},
      writeHead(code) {
        this.code = code;
        return this;
      },
      end() {},
    };
    await studioAuth(req, res);
    return res.code;
  }
  assert.equal(await attempt('sign-up/email', 'other@example.org'), 404);
  assert.equal(await attempt('sign-in/email', 'other@example.org'), 403);
  assert.equal(await attempt('email-otp/request-password-reset', 'other@example.org'), 200);
  assert.equal(
    await attempt(
      'email-otp/request-password-reset',
      'edmundhongkf@gmail.com',
      'https://elsewhere.example',
    ),
    403,
  );
  assert.equal(upstream.mock.callCount(), 0);
});
