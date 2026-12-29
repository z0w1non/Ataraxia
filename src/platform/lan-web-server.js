import { createServer } from 'node:https';
import { networkInterfaces } from 'node:os';
import { createLocalWebResponse } from './local-web-server.js';
import { createLocalWebReadApi } from './local-web-read-api.js';
import { createLocalWebRequestApi } from './local-web-request-api.js';
import { normalizeLanAddress } from './lan-web-access-policy.js';

export function listLanInterfaces() {
  return Object.entries(networkInterfaces()).flatMap(([name, entries]) => (entries ?? [])
    .filter(entry => !entry.internal && normalizeLanAddress(entry.address) && !entry.address.includes('%'))
    .map(entry => ({ name, address: normalizeLanAddress(entry.address) })));
}

export function createLanWebRequestHandler({ origin, policy, ports, assets, createRequests }) {
  const requests = new Map();
  const handle = async (req, res) => {
    const deny = status => { res.writeHead(status, { 'Cache-Control': 'no-store' }); res.end(); };
    try {
      const token = req.headers.authorization?.startsWith('Bearer ') ? req.headers.authorization.slice(7) : '';
      const peer = normalizeLanAddress(req.socket.remoteAddress);
      // 静的ファイルにも接続元IPを要求する。APIには端末認証も要求する。
      const addressAllowed = policy.snapshot().addresses.some(item => item.enabled && item.address === peer);
      if (!addressAllowed || req.headers.host !== new URL(origin).host
          || (req.headers.origin !== undefined && req.headers.origin !== origin)
          || req.headers['sec-fetch-site'] === 'cross-site') { deny(403); return; }
      const apiRoute = req.url?.startsWith('/api/');
      const device = apiRoute ? policy.authenticate(peer, token) : null;
      if (apiRoute && !device) { deny(401); return; }
      const api = device ? createLocalWebReadApi({ ...ports, origin, token, secureLan: true,
        requestsEnabled: device.requests && typeof createRequests === 'function' }) : undefined;
      let requestApi;
      if (device?.requests && typeof createRequests === 'function') {
        if (!requests.has(device.id)) requests.set(device.id, createRequests(device.id));
        const application = requests.get(device.id);
        const isAuthorized = () => {
          const current = policy.authenticate(peer, token, { recordFailure: false });
          return current?.id === device.id && current.requests === true;
        };
        const checked = operation => input => {
          if (!isAuthorized()) throw new Error('Device authorization expired.');
          return application[operation](input);
        };
        requestApi = createLocalWebRequestApi({ origin, token, secureLan: true, application: {
          submit: input => application.submit(input, { isAuthorized }),
          get: checked('get'), cancel: checked('cancel'),
        } });
      }
      const readBody = () => new Promise((resolve, reject) => {
        const chunks = []; let size = 0;
        req.on('data', chunk => { size += chunk.length; if (size > 410_000) reject(new RangeError()); else chunks.push(chunk); });
        req.once('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
        req.once('error', reject); req.once('aborted', reject);
      });
      const result = await createLocalWebResponse({ method: req.method, url: req.url, headers: req.headers, readBody },
        { origin, assets, api, requestApi });
      if (res.destroyed) return;
      if (device && policy.authenticate(peer, token, { recordFailure: false })?.id !== device.id) { deny(401); return; }
      req.resume(); res.writeHead(result.status, result.headers); res.end(result.body);
    } catch { if (!res.headersSent) res.writeHead(500, { 'Cache-Control': 'no-store' }); res.end(); }
  };
  async function dispose() {
    await Promise.all([...requests].map(async ([id, application]) => {
      await application.dispose();
      if (requests.get(id) === application) requests.delete(id);
    }));
  }
  return { handle, dispose };
}

// 証明書と鍵は呼出元が明示選択したローカルファイルから渡す。
export async function startLanWebServer({ address, port, key, cert, policy, ports, assets, createRequests }) {
  address = normalizeLanAddress(address);
  if (!listLanInterfaces().some(item => item.address === address) || !Number.isInteger(port) || port < 1024 || port > 65535
      || !key || !cert || !(assets instanceof Map)) throw new TypeError('Invalid HTTPS listener configuration.');
  const origin = 'https://' + (address.includes(':') ? '[' + address + ']' : address) + ':' + port;
  const handler = createLanWebRequestHandler({ origin, policy, ports, assets, createRequests });
  const sockets = new Set();
  const server = createServer({ key, cert, minVersion: 'TLSv1.2', maxHeaderSize: 8192 }, handler.handle);
  server.on('connection', socket => { sockets.add(socket); socket.once('close', () => sockets.delete(socket)); });
  server.requestTimeout = 10_000; server.headersTimeout = 10_000;
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(port, address, resolve); });
  async function disconnect() {
    for (const socket of sockets) socket.destroy();
    await handler.dispose();
  }
  return { origin, disconnect, async close() {
    // 整理に失敗した場合は、残った所有処理を次の停止操作で再度整理できる。
    const closing = server.listening ? new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()))
      : Promise.resolve();
    const results = await Promise.allSettled([closing, disconnect()]);
    const failure = results.find(result => result.status === 'rejected');
    if (failure) throw failure.reason;
  } };
}
