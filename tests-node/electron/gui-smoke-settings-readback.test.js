import test from 'node:test';
import assert from 'node:assert/strict';
import { inspectApplicationConfiguration } from '../../src/electron/gui-smoke-application-configuration.js';

test('設定検証は初期値を共有し失敗時だけ保存状態を再取得して復元を検証する', () => {
  const source = inspectApplicationConfiguration.toString();
  assert.match(source, /const initialConfiguration = await window\.ataraxia\.configuration\.get\(\)/u);
  assert.match(source, /readPath\(initialConfiguration, path\)/u);
  assert.match(source, /saved \? candidate : readPath\(await window\.ataraxia\.configuration\.get\(\), path\)/u);
  assert.match(source, /configuration\.get\(\), path\), original\)/u);
});
