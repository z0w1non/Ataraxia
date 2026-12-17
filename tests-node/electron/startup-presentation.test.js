import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { readFile, access } from 'node:fs/promises';
import { resolveElectronStartupPresentation, createElectronStartupSplash } from '../../src/electron/startup-presentation.js';

test('通常起動はスプラッシュを表示し、省略指定と通常のGUI試験では表示しない', () => {
  assert.deepEqual(resolveElectronStartupPresentation([]), { showSplash: true, minimumMilliseconds: 1100 });
  for (const argument of ['--no-splash', '-NoSplash', '--ataraxia-gui-smoke']) {
    assert.equal(resolveElectronStartupPresentation([argument]).showSplash, false);
  }
  assert.equal(resolveElectronStartupPresentation(['--ataraxia-gui-smoke', '--ataraxia-cold-start-smoke']).showSplash, true);
  assert.equal(resolveElectronStartupPresentation(['--ataraxia-gui-smoke', '--ataraxia-cold-start-smoke', '--no-splash']).showSplash, false);
});

test('スプラッシュは表示後の最低時間を満たして閉じ、描画失敗時は起動を妨げない', async () => {
  const windows = [];
  let now = 10;
  const waits = [];
  class Window extends EventEmitter {
    constructor(options) { super(); this.options = options; this.visible = false; windows.push(this); }
    setMenu() {}
    show() { this.visible = true; }
    isDestroyed() { return this.destroyed === true; }
    destroy() { this.destroyed = true; this.emit('closed'); }
    loadFile() { return Promise.resolve(); }
  }
  const splash = createElectronStartupSplash({ BrowserWindow: Window, documentPath: '/splash.html',
    plan: { showSplash: true, minimumMilliseconds: 1100 }, now: () => now,
    wait: async (ms) => { waits.push(ms); now += ms; } });
  assert.equal(windows[0].options.show, false);
  assert.equal(windows[0].options.webPreferences.nodeIntegration, false);
  windows[0].emit('ready-to-show');
  assert.equal(windows[0].visible, true);
  now = 110;
  const result = await splash.finish();
  assert.deepEqual(waits, [1000]);
  assert.equal(result.shown, true);
  assert.equal(result.closed, true);
});

test('スプラッシュの実画面検証は画像の読込と表示寸法を確認する', async () => {
  let script;
  class Window extends EventEmitter {
    constructor() {
      super();
      this.webContents = { executeJavaScript: async (source) => { script = source; return true; } };
    }
    setMenu() {}
    isDestroyed() { return false; }
    show() {}
    destroy() { this.emit('closed'); }
    loadFile() { return Promise.resolve(); }
  }
  let window;
  class CapturedWindow extends Window { constructor() { super(); window = this; } }
  const splash = createElectronStartupSplash({ BrowserWindow: CapturedWindow, documentPath: '/splash',
    plan: { showSplash: true, minimumMilliseconds: 0 }, verifyContent: true });
  window.emit('ready-to-show');
  assert.equal((await splash.finish()).contentVerified, true);
  assert.match(script, /naturalWidth/u);
  assert.match(script, /getBoundingClientRect/u);
});

test('スプラッシュ無効時はウィンドウを作らず、読込失敗時も閉じる', async () => {
  let created = 0;
  class Window extends EventEmitter {
    constructor() { super(); created++; }
    setMenu() {}
    isDestroyed() { return false; }
    destroy() { this.emit('closed'); }
    loadFile() { return Promise.reject(new Error('missing splash')); }
  }
  const disabled = createElectronStartupSplash({ BrowserWindow: Window, plan: { showSplash: false } });
  assert.deepEqual(await disabled.finish(), { shown: false, closed: true });
  assert.equal(created, 0);
  const errors = [];
  const splash = createElectronStartupSplash({ BrowserWindow: Window, documentPath: '/missing',
    plan: { showSplash: true, minimumMilliseconds: 1100 }, onError: (error) => errors.push(error) });
  assert.deepEqual(await splash.finish(), { shown: false, closed: true });
  assert.equal(errors.length, 1);
});

test('スプラッシュはローカル資産だけを表示し、主画面の準備前に外部コードを実行しない', async () => {
  const html = await readFile(new URL('../../src/electron/splash.html', import.meta.url), 'utf8');
  assert.match(html, /default-src 'none'/u);
  assert.doesNotMatch(html, /<script|https?:\/\//iu);
  const image = html.match(/<img src="([^"]+)"/u)?.[1];
  const css = html.match(/<link rel="stylesheet" href="([^"]+)"/u)?.[1];
  assert.ok(image && css);
  await access(new URL(image, new URL('../../src/electron/splash.html', import.meta.url)));
  await access(new URL(css, new URL('../../src/electron/splash.html', import.meta.url)));
});
