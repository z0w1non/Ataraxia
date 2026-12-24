const { app, session } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const { performance } = require('node:perf_hooks');
const { pathToFileURL } = require('node:url');

const root = process.env.ATARAXIA_REACT_BENCH_ROOT;
const owner = root && /^owned-([a-f0-9-]{36})$/u.exec(path.basename(root));
if (!owner || path.dirname(root) !== path.resolve(__dirname, '../runtime/test-user-data')
    || fs.realpathSync(root) !== root || fs.readFileSync(path.join(root, '.owner'), 'utf8') !== owner[1]) {
  throw new Error('比較領域の所有権を確認できません。');
}
const run = process.env.ATARAXIA_REACT_BENCH_RUN;
if (!/^(legacy|react)-[1-3]$/u.test(run ?? '')) throw new Error('比較条件が不正です。');
const appRoot = path.join(root, 'app');
const electronData = path.join(root, 'runs', run, 'electron');
fs.mkdirSync(electronData, { recursive: true });
app.setAppPath(appRoot);
app.setPath('userData', electronData);
app.setPath('sessionData', electronData);
app.commandLine.appendSwitch('disable-background-networking');
app.on('ready', () => session.defaultSession.webRequest.onBeforeRequest((request, callback) => {
  const url = new URL(request.url);
  const relative = url.protocol === 'file:' ? path.relative(root, require('node:url').fileURLToPath(url)) : '..';
  const local = relative !== '..' && !relative.startsWith('..' + path.sep) && !path.isAbsolute(relative);
  callback({ cancel: !(local || ['data:', 'blob:'].includes(url.protocol)) });
}));
const started = performance.now();
let phase = 0;
let startupMs;

// 比較専用プロセスのウィンドウだけを非表示に保つ。
app.on('browser-window-created', (_event, window) => {
  window.show = () => {};
  window.showInactive = () => {};
  window.webContents.setBackgroundThrottling(false);
  window.webContents.on('did-finish-load', async () => {
    if (!window.webContents.getURL().replaceAll('\\', '/').endsWith('/src/electron/index.html')) return;
    try {
      window.setContentSize(1200, 800);
      if (phase === 0) {
        phase = 1;
        await window.webContents.executeJavaScript('(' + waitForStartup.toString() + ')()');
        startupMs = performance.now() - started;
        await window.webContents.executeJavaScript(`(async () => {
          const project = 'ReactBenchmark';
          await window.ataraxia.projects.create(project);
          for (const title of ['合成セッションA', '合成セッションB']) {
            const session = await window.ataraxia.sessions.create(project, title);
            for (let i = 0; i < 30; i++) await window.ataraxia.conversation.addRequest(project, session.id, title + ' 履歴 ' + i);
          }
        })()`);
        window.webContents.reload();
        return;
      }
      if (phase !== 1) return;
      phase = 2;
      const result = await window.webContents.executeJavaScript('(' + exercise.toString() + ')()');
      result.memory_kb = app.getAppMetrics().reduce((total, metric) => total + metric.memory.workingSetSize, 0);
      result.startup_ms = startupMs;
      console.log('REACT_MIGRATION_RESULT:' + JSON.stringify(result));
      app.exit(0);
    } catch (error) { console.error(error.message); app.exit(1); }
  });
});

function waitForDomState(condition, message, timeoutMs = 10000) {
  return new Promise((resolve, reject) => {
    const observer = new MutationObserver(check);
    const timeout = setTimeout(() => finish(new Error(message)), timeoutMs);
    function finish(error) {
      observer.disconnect();
      clearTimeout(timeout);
      if (error) reject(error);
      else resolve();
    }
    function check() {
      try { if (condition()) finish(); }
      catch (error) { finish(error); }
    }
    observer.observe(document.documentElement, { subtree: true, childList: true, attributes: true, characterData: true });
    check();
  });
}

async function waitForStartup() {
  let clicked = false;
  await waitForDomState(() => {
    const dialog = document.querySelector('#project-create-dialog');
    if (dialog?.open) {
      document.querySelector('#project-create-cancel')?.click();
      return true;
    }
    const open = document.querySelector('#project-create-open');
    if (open && !clicked) { clicked = true; open.click(); }
    return false;
  }, '起動画面の操作開始を確認できません。');
}

async function exercise() {
  const wait = (condition) => waitForDomState(condition, '比較画面の状態待機が終了しました。');
  // 非表示ウィンドウのフレーム間隔は計測を支配するため、実DOMのレイアウト確定までを測る。
  const layout = async (element) => { element.getBoundingClientRect(); await Promise.resolve(); };
  await wait(() => document.querySelectorAll('[data-recent-session-select]').length >= 2);
  const buttons = [...document.querySelectorAll('[data-recent-session-select]')].slice(0, 2);
  const times = [];
  for (let i = 0; i < 8; i++) {
    const button = buttons[i % 2];
    const title = button.textContent.trim().includes('合成セッションA') ? '合成セッションA' : '合成セッションB';
    const start = performance.now();
    button.click();
    await wait(() => document.querySelector('#selected-session')?.textContent.includes(title)
      && document.querySelector('#conversation-entries')?.textContent.includes(title + ' 履歴 0'));
    await layout(document.querySelector('#conversation-panel'));
    times.push(performance.now() - start);
  }
  // 比較対象以外の進捗描画は両条件で同じReact部品を使う。
  const { createRoot, createElement, flushSync, WorkflowProgress } = window.ataraxiaReact;
  const container = document.createElement('div');
  document.querySelector('#conversation-panel').append(container);
  const root = createRoot(container);
  const renders = [];
  try {
    for (let i = 0; i < 20; i++) {
      const start = performance.now();
      const progress = Array.from({ length: 8 }, (_, index) => ({
        heading: '合成段階 ' + index, status: 'running', preview: '合成生成 ' + i,
      }));
      flushSync(() => root.render(createElement(WorkflowProgress, { progress, translate: (text) => text })));
      await layout(container);
      if (!container.textContent.includes('合成生成 ' + i)) throw new Error('生成表示を確認できません。');
      renders.push(performance.now() - start);
    }
  } finally { root.unmount(); container.remove(); }
  const median = (values) => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];
  return { switch_ms: median(times), render_ms: median(renders), measurement_kind: 'style-layout',
    conditions: { width: innerWidth, height: innerHeight, language: document.documentElement.lang,
      theme: document.documentElement.dataset.theme ?? null, history: 30 } };
}

// 初回起動から履歴準備までの時間は起動測定から除く。
import(pathToFileURL(path.join(appRoot, 'src/electron/bootstrap.js')).href).catch((error) => {
  console.error(error.message);
  app.exit(1);
});
