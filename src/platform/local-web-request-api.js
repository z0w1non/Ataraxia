import { createHash, timingSafeEqual } from 'node:crypto';

const digest = (text) => createHash('sha256').update(text).digest();
const result = (status, body = { error: 'Request unavailable.' }) => ({ status, body });

// 更新要求にはOriginと認証の両方を必須とする。認証前に本文を取得しない。
export function createLocalWebRequestApi({ origin, token, application, secureLan = false }) {
  const address = new URL(origin);
  if (!(secureLan === true ? address.protocol === 'https:' : address.protocol === 'http:' && address.hostname === '127.0.0.1') || !address.port
      || address.origin !== origin || typeof token !== 'string' || !token
      || ['submit', 'get', 'cancel'].some((key) => typeof application?.[key] !== 'function')) {
    throw new TypeError('ローカル依頼APIの構成が不正です。');
  }
  const expected = digest(token);
  return async ({ method, url, headers = {}, readBody }) => {
    if (headers.host !== address.host || headers.origin !== origin || headers['sec-fetch-site'] === 'cross-site') return result(403);
    const auth = headers.authorization;
    if (typeof auth !== 'string' || !auth.startsWith('Bearer ') || !timingSafeEqual(expected, digest(auth.slice(7)))) return result(401);
    if (method !== 'POST') return result(405);
    if (headers['content-type']?.split(';')[0].trim().toLowerCase() !== 'application/json') return result(415);
    const routes = { '/api/request/submit': 'submit', '/api/request/status': 'get', '/api/request/cancel': 'cancel' };
    if (!Object.hasOwn(routes, url)) return result(404);
    try {
      const text = await readBody();
      if (typeof text !== 'string' || Buffer.byteLength(text, 'utf8') > 410_000) return result(413);
      const input = JSON.parse(text);
      if (!input || typeof input !== 'object' || Array.isArray(input)
          || (routes[url] !== 'submit' && Object.keys(input).some((key) => !['project', 'session', 'id'].includes(key)))) return result(400);
      return result(200, await application[routes[url]](input));
    } catch { return result(400); }
  };
}
