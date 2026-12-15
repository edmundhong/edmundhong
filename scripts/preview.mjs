// Loopback only. Demo routes and dummy credentials are never bundled for deployment.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve, sep } from 'node:path';
import studioAuth from '../api/studio-auth.js';
import { demoApi } from '../tests/demo-api.mjs';
import './build.mjs';

const port = Number(process.env.PORT || 4317);
const host = '127.0.0.1:' + port;
const apiBase =
  'https://br-small-glitter-binm962u-journal.compute.c-5.ap-southeast-1.aws.neon.tech/';
const demo = process.argv.includes('--demo');
const root = resolve('public');
const types = {
  html: 'text/html; charset=utf-8',
  css: 'text/css',
  js: 'text/javascript',
  json: 'application/json',
  png: 'image/png',
  jpeg: 'image/jpeg',
  jpg: 'image/jpeg',
  ico: 'image/x-icon',
};
const local = demo ? await demoApi() : null;
const server = createServer(async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  try {
    const url = new URL(req.url, 'http://' + host);
    if (
      req.headers.host !== host ||
      (req.headers.origin && req.headers.origin !== 'http://' + host)
    ) {
      res.writeHead(403).end();
      return;
    }
    if (url.pathname.startsWith('/api/studio-auth/')) {
      const route = url.pathname.slice('/api/studio-auth/'.length);
      if (demo) return await local.auth(req, res, route);
      req.query = { route };
      if (req.method === 'POST')
        req.body = await new Request(url, { method: req.method, body: req, duplex: 'half' }).json();
      return await studioAuth(req, res);
    }
    if (url.pathname.startsWith('/journal-api/')) {
      const path = url.pathname.slice('/journal-api/'.length);
      if (!/^[a-z0-9.\/-]+$/.test(path)) return res.writeHead(400).end();
      const headers = new Headers();
      for (const name of ['content-type', 'authorization'])
        if (req.headers[name]) headers.set(name, req.headers[name]);
      const request = new Request(apiBase + path + url.search, {
        method: req.method,
        headers,
        body: req.method === 'GET' ? undefined : req,
        duplex: 'half',
      });
      const result = await (demo ? local.fetch(request) : fetch(request));
      res
        .writeHead(result.status, {
          'Content-Type': result.headers.get('content-type') || 'application/json',
        })
        .end(Buffer.from(await result.arrayBuffer()));
      return;
    }
    if (req.method !== 'GET') return res.writeHead(405).end();
    let name = decodeURIComponent(url.pathname);
    const apps = {
      '/wesplit': 'https://wesplit-gamma.vercel.app',
      '/formula1-dataanalysis': 'https://formula1-dataanalysis.vercel.app',
      '/gift-exchange': 'https://gift-exchange-nine.vercel.app',
    };
    if (Object.hasOwn(apps, name)) return res.writeHead(302, { Location: apps[name] + name }).end();
    if (['/studio', '/world', '/apps', '/colour-hunting'].includes(name)) name += '/';
    if (name.endsWith('/')) name += 'index.html';
    const path = resolve(root, '.' + name);
    if (!path.startsWith(root + sep)) return res.writeHead(403).end();
    let bytes = await readFile(path);
    if (demo && ['/studio/index.html'].includes(name)) {
      bytes = bytes
        .toString()
        .replace(
          '<body>',
          '<body><aside style="padding:9px;text-align:center;background:#ffcf72;color:#171a18;font:14px Arial">Local demo · Changes reset on server restart. ' +
            (name.includes('studio') ? 'Use editor@example.test and password demo-only.' : '') +
            '</aside>',
        );
    }
    res.setHeader(
      'Content-Type',
      types[path.split('.').pop().toLowerCase()] || 'application/octet-stream',
    );
    res.end(bytes);
  } catch {
    res.writeHead(404).end();
  }
});
server.listen(port, '127.0.0.1', () => console.log('http://' + host + '/'));
