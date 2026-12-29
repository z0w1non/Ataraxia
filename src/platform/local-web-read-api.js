import { createHash, timingSafeEqual } from 'node:crypto';

const digest = (value) => createHash('sha256').update(value).digest();
const response = (status, body = { error: 'Request unavailable.' }) => ({ status, body });

// 待受先とデータ取得Portは起動時に固定し、要求から作業領域のパスを受け取らない。
export function createLocalWebReadApi({ origin, token, listProjects, listSessions, getConversation, getLocale, requestsEnabled = false, secureLan = false }) {
  const address = new URL(origin);
  if (!(secureLan === true ? address.protocol === 'https:' : address.protocol === 'http:' && address.hostname === '127.0.0.1') || !address.port
      || address.origin !== origin || typeof token !== 'string' || !token
      || [listProjects, listSessions, getConversation, getLocale].some((port) => typeof port !== 'function')) {
    throw new TypeError('ローカル閲覧APIの構成が不正です。');
  }
  const expectedToken = digest(token);
  return async ({ method, url, headers = {} }) => {
    if (headers.host !== address.host || (headers.origin !== undefined && headers.origin !== origin)
        || headers['sec-fetch-site'] === 'cross-site') return response(403);
    const authorization = headers.authorization;
    if (typeof authorization !== 'string' || !authorization.startsWith('Bearer ')
        || !timingSafeEqual(expectedToken, digest(authorization.slice(7)))) return response(401);
    if (method !== 'GET') return response(405);
    if (typeof url !== 'string' || url.length > 4096 || !url.startsWith('/api/')) return response(400);
    const [route, query, extra] = url.split('?');
    const keys = { '/api/projects': [], '/api/locale': [], '/api/capabilities': [], '/api/sessions': ['project'],
      '/api/conversation': ['project', 'session'] };
    if (!Object.hasOwn(keys, route)) return response(404);
    const params = new URLSearchParams(query ?? '');
    const required = keys[route];
    if (extra !== undefined || [...params.keys()].some((key) => !required.includes(key))
        || required.some((key) => params.getAll(key).length !== 1 || !params.get(key))) return response(400);
    try {
      if (route === '/api/locale') return response(200, await getLocale());
      if (route === '/api/capabilities') return response(200, { requestsEnabled: requestsEnabled === true });
      const projects = await listProjects();
      if (route === '/api/projects') return response(200, projects);
      const project = params.get('project');
      if (!projects.includes(project)) return response(404);
      const sessions = await listSessions(project);
      if (route === '/api/sessions') return response(200, sessions);
      const session = params.get('session');
      if (!sessions.some(({ id }) => id === session)) return response(404);
      return response(200, await getConversation(project, session));
    } catch {
      return response(500);
    }
  };
}
