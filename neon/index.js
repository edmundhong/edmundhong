import { Pool } from 'pg';
import { attachDatabasePool } from '@neon/functions';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import { AwsClient } from 'aws4fetch';
import { handler } from './api.js';

const env = process.env;
const pool = new Pool({ connectionString: env.DATABASE_URL, max: 4 });
attachDatabasePool(pool);
const keys = createRemoteJWKSet(new URL(env.NEON_AUTH_JWKS_URL));
const issuer = new URL(env.NEON_AUTH_BASE_URL).origin;
const s3 = new AwsClient({
  service: 's3',
  region: env.AWS_REGION,
  accessKeyId: env.AWS_ACCESS_KEY_ID,
  secretAccessKey: env.AWS_SECRET_ACCESS_KEY,
  retries: 2,
});
const bucket = env.AWS_ENDPOINT_URL_S3.replace(/\/$/, '') + '/journal-photos/';

export default {
  fetch: handler({
    async verify(auth) {
      if (!auth?.startsWith('Bearer ')) return null;
      try {
        const { payload } = await jwtVerify(auth.slice(7), keys, {
          issuer,
          algorithms: ['EdDSA'],
          requiredClaims: ['sub', 'exp'],
        });
        return payload.sub;
      } catch {
        return null;
      }
    },
    async query(sql, params) {
      return (await pool.query(sql, params)).rows;
    },
    object(name, method, body) {
      return s3.fetch(bucket + name, {
        method,
        body,
        headers: body ? { 'Content-Type': 'image/jpeg' } : {},
      });
    },
  }),
};
