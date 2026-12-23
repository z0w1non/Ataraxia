import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { readFile } from 'node:fs/promises';
import { createLocalWebReadRuntime } from '../src/composition/local-web-read-runtime.js';
import { createLocalWebRequestRuntime } from '../src/composition/local-web-request-runtime.js';
import { startLocalWebServer } from '../src/platform/local-web-server.js';
import { resolveNodeUserDataRoot } from '../src/platform/node-user-data-path.js';

const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export function parseLocalWebArguments(args) {
  let port = 0, userDataRoot, enableRequests = false;
  const used = new Set();
  for (let i = 0; i < args.length; i++) {
    const key = args[i];
    if (key === '--enable-requests' && !enableRequests) { enableRequests = true; continue; }
    const value = args[++i];
    if (used.has(key) || !['--port', '--user-data-root'].includes(key) || !value || value.startsWith('--')) {
      throw new TypeError('引数には --port と --user-data-root を指定できます。');
    }
    used.add(key);
    if (key === '--port') {
      if (!/^\d{1,5}$/u.test(value) || Number(value) > 65535) throw new TypeError('ポートが不正です。');
      port = Number(value);
    } else {
      if (!path.isAbsolute(value)) throw new TypeError('利用者データには絶対パスを指定してください。');
      userDataRoot = value;
    }
  }
  return { port, userDataRoot, ...(enableRequests ? { enableRequests: true } : {}) };
}
export async function serveLocalWeb(args = [], { createRequestRuntime = createLocalWebRequestRuntime } = {}) {
  const options = parseLocalWebArguments(args);
  const userDataRoot = options.userDataRoot ?? resolveNodeUserDataRoot({ platform: process.platform, env: process.env, homeDirectory: os.homedir() });
  const ports = await createLocalWebReadRuntime({ userDataRoot, repositoryRoot });
  const assets = new Map(await Promise.all([
    ['/', 'src/web/local-web.html', 'text/html; charset=utf-8'],
    ['/app.css', 'src/web/local-web.css', 'text/css; charset=utf-8'],
    ['/app.js', 'assets/generated/local-web.js', 'text/javascript; charset=utf-8'],
  ].map(async ([url, file, type]) => [url, { type, body: await readFile(path.join(repositoryRoot, file)) }])));
  const requestRuntime = options.enableRequests ? await createRequestRuntime({ userDataRoot, repositoryRoot }) : null;
  try {
    const server = await startLocalWebServer({ ports, assets, port: options.port, requestApplication: requestRuntime?.application });
    return { url: server.url, close: async () => { try { await requestRuntime?.dispose(); } finally { await server.close(); } } };
  } catch (error) { await requestRuntime?.dispose(); throw error; }
}
if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  if (process.argv.includes('--help')) console.log('使い方 npm run web:serve -- [--port 0] [--user-data-root <絶対パス>] [--enable-requests]');
  else {
    try {
      const server = await serveLocalWeb(process.argv.slice(2));
      console.log('ローカル閲覧用URL ' + server.url);
      const stop = async () => { try { await server.close(); } catch { process.exitCode = 1; } };
      process.once('SIGINT', stop);
      process.once('SIGTERM', stop);
    } catch (error) { console.error('ローカルWebを起動できませんでした。', error.code ?? error.name); process.exitCode = 1; }
  }
}
