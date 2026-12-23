const { app, BrowserWindow, session } = require('electron');
const fs = require('node:fs/promises');
const { mkdirSync, realpathSync, readFileSync, lstatSync } = require('node:fs');
const path = require('node:path');
const { fileURLToPath } = require('node:url');
const { performance } = require('node:perf_hooks');
const { setTimeout: pause } = require('node:timers/promises');

const root = process.env.ATARAXIA_TRIAL_ROOT;
const mode = process.env.ATARAXIA_TRIAL_MODE;
const round = Number(process.env.ATARAXIA_TRIAL_ROUND);
if (!root || !path.isAbsolute(root) || !['current', 'vite'].includes(mode)
    || !Number.isSafeInteger(round) || round < 1 || round > 20) throw new Error('試験条件が不正です。');
const owner = /^owned-([a-f0-9-]{36})$/u.exec(path.basename(root));
const expectedParent = path.resolve(__dirname, '../runtime/test-user-data');
const marker = path.join(root, '.owner');
if (!owner || path.dirname(root) !== expectedParent || realpathSync(root) !== root
    || !lstatSync(marker).isFile() || lstatSync(marker).isSymbolicLink()
    || readFileSync(marker, 'utf8') !== owner[1]) throw new Error('試験領域の所有権を確認できません。');
const data = path.join(root, 'electron-data-' + round + '-' + mode);
mkdirSync(data);
app.setPath('userData', data);
app.setPath('sessionData', data);
app.on('window-all-closed', () => {});

const screen = path.join(root, 'screen');
const port = 43000 + round;
const origin = 'http://127.0.0.1:' + port;
const gates = { offline_start: false, communication_restricted: false, public_scope_restricted: false };
let server, window;

async function openWindow(location, http = false) {
  window = new BrowserWindow({ show: false, width: 1200, height: 800,
    webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false, backgroundThrottling: false } });
  if (http) await window.loadURL(location);
  else await window.loadFile(location);
}

async function waitForRevision(css, js) {
  const deadline = performance.now() + 10000;
  while (performance.now() < deadline) {
    const ready = await window.webContents.executeJavaScript(`Boolean(globalThis.__trialConnected
      && globalThis.__trialRevision === ${js}
      && getComputedStyle(document.documentElement).getPropertyValue('--ataraxia-trial-revision').trim() === '${css}')`);
    if (ready) return;
    await pause(15);
  }
  throw new Error('表示状態の更新を確認できません。');
}

async function main() {
  await app.whenReady();
  session.defaultSession.webRequest.onBeforeRequest((details, callback) => {
    let allowed = false;
    try {
      const url = new URL(details.url);
      if (url.protocol === 'file:') {
        const relative = path.relative(root, fileURLToPath(url));
        allowed = relative !== '..' && !relative.startsWith('..' + path.sep) && !path.isAbsolute(relative);
      } else if (url.protocol === 'data:' || url.protocol === 'blob:') allowed = true;
      else allowed = mode === 'vite' && ['http:', 'ws:'].includes(url.protocol)
        && url.hostname === '127.0.0.1' && url.port === String(port);
    } catch { /* 不明な接続先を拒否する。 */ }
    callback({ cancel: !allowed });
  });
  const vite = await import(process.env.ATARAXIA_TRIAL_VITE);
  const { createViteTrialConfig } = await import('../scripts/vite-trial-config.js');
  const cssPath = path.join(screen, 'styles.css');
  const jsPath = path.join(screen, 'trial-renderer.js');
  const css = await fs.readFile(cssPath, 'utf8');
  const js = await fs.readFile(jsPath, 'utf8');
  const started = performance.now();
  if (mode === 'vite') {
    const config = createViteTrialConfig(screen, port);
    server = await vite.createServer({ ...config, cacheDir: path.join(root, 'vite-cache-' + round),
      optimizeDeps: { noDiscovery: true, include: [] } });
    await server.listen();
    await openWindow(origin + '/', true);
  } else await openWindow(path.join(screen, 'index.html'));
  await waitForRevision(0, 0);
  const startup_ms = performance.now() - started;
  if (mode === 'vite') {
    const sentinel = path.join(root, 'outside-sentinel.txt').replaceAll('\\', '/');
    const response = await fetch(origin + '/@fs/' + encodeURI(sentinel));
    gates.public_scope_restricted = response.status === 403;
  } else gates.public_scope_restricted = true;
  const cssStart = performance.now();
  await fs.writeFile(cssPath, css + '\n:root { --ataraxia-trial-revision: 1; }\n');
  if (mode === 'current') await window.loadFile(path.join(screen, 'index.html'));
  await waitForRevision(1, 0);
  const css_update_ms = performance.now() - cssStart;
  const jsStart = performance.now();
  await fs.writeFile(jsPath, js.replace('globalThis.__trialRevision = 0;', 'globalThis.__trialRevision = 1;'));
  if (mode === 'current') await window.loadFile(path.join(screen, 'index.html'));
  await waitForRevision(1, 1);
  const js_update_ms = performance.now() - jsStart;
  window.destroy();
  window = undefined;
  if (server) { await server.close(); server = undefined; }
  const buildStart = performance.now();
  const output = path.join(root, 'build-' + round + '-' + mode);
  if (mode === 'vite') {
    await vite.build({ configFile: false, root: screen, base: './', publicDir: false,
      cacheDir: path.join(root, 'vite-cache-' + round), logLevel: 'silent',
      build: { outDir: output, emptyOutDir: false } });
  } else await fs.cp(screen, output, { recursive: true, force: false, errorOnExist: true });
  const build_ms = performance.now() - buildStart;
  await openWindow(path.join(output, 'index.html'));
  await waitForRevision(1, 1);
  gates.offline_start = true;
  gates.communication_restricted = await window.webContents.executeJavaScript(`new Promise((resolve) => {
    const timer = setTimeout(() => resolve(false), 1000);
    document.addEventListener('securitypolicyviolation', (event) => {
      if (event.effectiveDirective === 'connect-src') { clearTimeout(timer); resolve(true); }
    }, { once: true });
    fetch('${origin}/blocked').catch(() => {});
  })`);
  window.destroy();
  console.log('VITE_TRIAL_RESULT:' + JSON.stringify({ startup_ms, css_update_ms, js_update_ms, build_ms, gates }));
}

main().then(() => app.quit(), async (error) => {
  console.error(error.message);
  if (window && !window.isDestroyed()) window.destroy();
  if (server) await server.close().catch(() => {});
  app.exit(1);
});
