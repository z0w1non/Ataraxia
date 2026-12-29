import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('起動失敗の分類と終了コードを実画面で表示し操作を再開できる', async () => {
  const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  const lifecycle = await readFile(new URL('../../src/electron/gui-smoke-koboldcpp-lifecycle.js', import.meta.url), 'utf8');
  assert.match(renderer, /status\.state === 'failed'[\s\S]{0,250}lastKoboldCppStartupFailure = status\.failure/u);
  assert.match(renderer, /showKoboldCppStartupFailure\(failure, backend = 'KoboldCpp'\)[\s\S]{0,1000}failure\?\.exitCode/u);
  assert.match(renderer, /showKoboldCppStartupFailure[\s\S]*?projectStatus\.textContent = details\.join/u);
  assert.match(lifecycle, /#project-status/u);
  assert.match(main, /koboldcppStartupFailureVisible/u);
  assert.match(main, /inspectKoboldCppProcessLifecycle\.toString\(\)/u);
  assert.ok(/memoryFailureVisible[\s\S]{0,250}notification\.textContent/u.test(lifecycle));
  assert.ok(/processStartupFailureVisible\s*=\s*memoryFailureVisible\s*&&\s*processDependencyFailureVisible/u.test(lifecycle));
});

const renderer = await readFile(new URL('../../src/electron/project-ui.js', import.meta.url), 'utf8');
const english = JSON.parse(await readFile(new URL('../../locales/electron-ui-static-en.json', import.meta.url), 'utf8'));

test('起動段階の表示は許可された各段階と英語訳を持つ', async () => {
  const { koboldCppStartupStages } = await import('../../src/domain/koboldcpp-startup-diagnostics.js');
  const labels = { model_loading: 'モデル読み込み段階', backend_initialization: '計算バックエンド初期化段階',
    server_starting: 'サーバー起動段階', api_ready: 'API待受段階' };
  assert.deepEqual(Object.keys(labels), koboldCppStartupStages);
  for (const [stage, label] of Object.entries(labels)) {
    assert.ok(renderer.includes(`${stage}: '${label}'`));
    assert.equal(typeof english[label], 'string');
  }
  assert.equal(typeof english['最後に検出した起動段階'], 'string');
});

test('KoboldCppの失敗案内は実行OSに依存しないログ案内を使う', () => {
  const messages = [
    '起動できませんでした。Ataraxiaログを確認してください。',
    '停止できませんでした。Ataraxiaログを確認してください。',
  ];
  for (const message of messages) {
    assert.ok(renderer.includes(`translate('${message}')`), `失敗表示が共通案内を使うこと: ${message}`);
    assert.equal(typeof english[message], 'string', `英語訳が存在すること: ${message}`);
  }
  assert.doesNotMatch(renderer, /%LOCALAPPDATA%/u, 'Rendererの利用者向け失敗表示でWindows環境変数を前提にしないこと');
  assert.doesNotMatch(english[messages[0]] + english[messages[1]], /LOCALAPPDATA/u,
    '英語の失敗表示でもWindows環境変数を案内しないこと');
});

test('Windows起動失敗のDLLと実行形式の案内を両言語で表示し実GUI検査に含める', async () => {
  const messages = [
    ['dependency_missing', 'KoboldCppの起動に必要なDLLが見つかりません。'],
    ['invalid_image', 'KoboldCppまたは依存ファイルの実行形式が無効です。'],
    ['access_violation', 'KoboldCppがメモリアクセス違反で終了しました。'],
    ['illegal_instruction', 'KoboldCppが不正なCPU命令で終了しました。'],
    ['startup_timeout', 'KoboldCppが準備完了を通知するまでの待機時間を超えました。'],
  ];
  for (const [reason, message] of messages) {
    assert.ok(renderer.includes(`${reason}: '${message}'`));
    assert.equal(typeof english[message], 'string');
  }
  const lifecycle = await readFile(new URL('../../src/electron/gui-smoke-koboldcpp-lifecycle.js', import.meta.url), 'utf8');
  assert.ok(lifecycle.includes('processDependencyFailureVisible'));
});
