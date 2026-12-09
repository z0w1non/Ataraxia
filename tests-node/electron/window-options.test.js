import test from 'node:test';
import assert from 'node:assert/strict';
import { createMainWindowOptions } from '../../src/electron/window-options.js';

test('main window isolates the renderer from Node and Electron privileges', () => {
  const options = createMainWindowOptions('/app/preload.js');
  assert.equal(options.show, false);
  assert.equal(options.webPreferences.preload, '/app/preload.js');
  assert.equal(options.webPreferences.contextIsolation, true);
  assert.equal(options.webPreferences.nodeIntegration, false);
  assert.equal(options.webPreferences.sandbox, true);
  assert.equal(options.webPreferences.webSecurity, true);
});

test('GUI smokeだけがpreloadへdialog配置計測フラグを渡す', () => {
  const product = createMainWindowOptions('/app/preload.js');
  const smoke = createMainWindowOptions('/app/preload.js', { guiSmoke: true });
  assert.equal(product.webPreferences.additionalArguments, undefined);
  assert.deepEqual(smoke.webPreferences.additionalArguments, ['--ataraxia-gui-smoke']);
});
