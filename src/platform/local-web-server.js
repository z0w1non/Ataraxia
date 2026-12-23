import { createServer } from 'node:http';
import { randomBytes } from 'node:crypto';
import { createLocalWebReadApi } from './local-web-read-api.js';
import { createLocalWebRequestApi } from './local-web-request-api.js';

const securityHeaders = Object.freeze({
  'Cache-Control': 'no-store',
  'Content-Security-Policy': "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self' data:; base-uri 'none'; frame-ancestors 'none'; form-action 'none'",
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'Cross-Origin-Resource-Policy': 'same-origin',
});

export async function createLocalWebResponse(request, { origin, api, requestApi, assets }) {
  const headers = { ...securityHeaders };
  const json = (status, body) => ({ status, headers: { ...headers, 'Content-Type': 'application/json; charset=utf-8' }, body: Buffer.from(JSON.stringify(body)) });
  if (request.headers.host !== new URL(origin).host
      || (request.headers.origin !== undefined && request.headers.origin !== origin)
      || request.headers['sec-fetch-site'] === 'cross-site') return json(403, { error: 'Request unavailable.' });
  if (request.url?.startsWith('/api/')) {
    const result = await (request.url.startsWith('/api/request/') && requestApi ? requestApi(request) : api(request));
    return json(result.status, result.body);
  }
  if (request.method !== 'GET') return json(405, { error: 'Request unavailable.' });
  const asset = assets.get(request.url);
  if (!asset) return json(404, { error: 'Request unavailable.' });
  return { status: 200, headers: { ...headers, 'Content-Type': asset.type }, body: asset.body };
}

// 待受はIPv4ループバックに固定する。ポートと認証情報は起動ごとに確定する。
export async function startLocalWebServer({ ports, requestApplication, assets, port = 0 }) {
  if (!Number.isInteger(port) || port < 0 || port > 65535 || !(assets instanceof Map)) {
    throw new TypeError('ローカルWeb配信の構成が不正です。');
  }
  const token = randomBytes(32).toString('base64url');
  let context;
  const server = createServer({ maxHeaderSize: 8192 }, async (request, response) => {
    try {
      if (!context) { response.writeHead(503); response.end(); return; }
      const readBody = () => new Promise((resolve, reject) => {
        const chunks = [];
        let size = 0;
        request.on('data', (chunk) => {
          size += chunk.length;
          if (size > 410_000) { chunks.length = 0; reject(new RangeError('本文が大きすぎます。')); }
          else chunks.push(chunk);
        });
        request.once('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
        request.once('error', reject);
        request.once('aborted', () => reject(new Error('要求が中断されました。')));
      });
      const result = await createLocalWebResponse({ method: request.method, url: request.url, headers: request.headers, readBody }, context);
      request.resume();
      response.writeHead(result.status, result.headers);
      response.end(result.body);
    } catch {
      if (!response.headersSent) response.writeHead(500, securityHeaders);
      response.end();
    }
  });
  server.requestTimeout = 10_000;
  server.headersTimeout = 10_000;
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', resolve);
  });
  const origin = 'http://127.0.0.1:' + server.address().port;
  try { context = { origin, assets, api: createLocalWebReadApi({ ...ports, origin, token, requestsEnabled: Boolean(requestApplication) }),
    requestApi: requestApplication ? createLocalWebRequestApi({ origin, token, application: requestApplication }) : undefined }; }
  catch (error) { await new Promise((resolve) => server.close(resolve)); throw error; }
  return { url: origin + '/#token=' + token,
    close: () => new Promise((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve());
      server.closeAllConnections();
    }) };
}
