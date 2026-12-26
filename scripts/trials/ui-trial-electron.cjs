const { app, BrowserWindow, session } = require('electron');
const { lstatSync, mkdirSync, readFileSync, realpathSync } = require('node:fs');
const path = require('node:path');
const { fileURLToPath } = require('node:url');
const { performance } = require('node:perf_hooks');

const root = process.env.ATARAXIA_UI_TRIAL_ROOT;
const owner = root && /^owned-([a-f0-9-]{36})$/u.exec(path.basename(root));
if (!owner || path.dirname(root) !== path.resolve(__dirname, '../../runtime/test-user-data')
    || realpathSync(root) !== root || !lstatSync(path.join(root, '.owner')).isFile()
    || lstatSync(path.join(root, '.owner')).isSymbolicLink()
    || readFileSync(path.join(root, '.owner'), 'utf8') !== owner[1]) throw new Error('Invalid trial ownership.');
const data = path.join(root, 'electron-data');
mkdirSync(data);
app.setPath('userData', data);
app.setPath('sessionData', data);
app.on('window-all-closed', () => {});

async function run() {
  await app.whenReady();
  session.defaultSession.webRequest.onBeforeRequest((details, callback) => {
    let allowed = false;
    try {
      const url = new URL(details.url);
      if (url.protocol === 'file:') {
        const relative = path.relative(root, fileURLToPath(url));
        allowed = !!relative && relative !== '..' && !relative.startsWith('..' + path.sep) && !path.isAbsolute(relative);
      } else if (url.protocol === 'data:') allowed = true;
    } catch { /* 未知の接続先は拒否する。 */ }
    callback({ cancel: !allowed });
  });
  const results = [];
  for (const variant of ['native', 'mantine']) {
    const window = new BrowserWindow({ show: false, width: 900, height: 600,
      webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false } });
    window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    const start = performance.now();
    await window.loadFile(path.join(root, variant, 'index.html'));
    const startup_ms = performance.now() - start;
    for (const english of [false, true]) for (const dark of [false, true]) {
      const result = await window.webContents.executeJavaScript(`globalThis.renderTrial(${JSON.stringify({ english, dark })})`);
      const violations = await window.webContents.executeJavaScript('new Promise(resolve => requestAnimationFrame(() => resolve(globalThis.renderTrial({ english: document.documentElement.lang === "en", dark: document.documentElement.dataset.theme === "dark" }).violations)))');
      results.push({ variant, english, dark, startup_ms, ...result, violations });
    }
    window.destroy();
  }
  console.log('UI_TRIAL_RESULT:' + JSON.stringify(results));
}
run().then(() => app.exit(0), (error) => { console.error(error); app.exit(1); });
