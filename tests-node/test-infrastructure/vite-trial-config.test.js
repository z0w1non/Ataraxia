import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { createViteTrialConfig, createViteTrialDocument } from '../../scripts/vite-trial-config.js';

test('Vite試験は合成画面領域とloopbackに公開を限定し配布用CSPを維持する', () => {
  const root = path.resolve('synthetic-trial');
  const config = createViteTrialConfig(root, 4179);
  assert.equal(config.server.host, '127.0.0.1');
  assert.deepEqual(config.server.fs.allow, [root]);
  assert.equal(config.server.fs.strict, true);
  assert.equal(config.server.cors, false);
  assert.equal(config.publicDir, false);
  const html = '<meta content="connect-src \'none\'"><script type="module" src="./project-ui.js"></script>';
  const document = createViteTrialDocument(html);
  assert.match(document, /connect-src 'none'/u);
  assert.match(document, /trial-renderer\.js/u);
  const dev = config.plugins[0].transformIndexHtml(document);
  assert.match(dev, /ws:\/\/127\.0\.0\.1:4179/u);
  assert.equal(config.plugins[0].apply, 'serve');
  assert.throws(() => createViteTrialConfig('relative', 4179));
  assert.throws(() => createViteTrialConfig(root, 0));
  assert.throws(() => createViteTrialDocument('<html></html>'));
});
