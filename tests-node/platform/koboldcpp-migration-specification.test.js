import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('KoboldCpp documentation describes the Electron Node launch and platform build contract', async () => {
  const specification = await readFile(new URL('../../docs/SPECIFICATION.md', import.meta.url), 'utf8');
  const section = specification.slice(specification.indexOf('### KoboldCpp の取得と起動手順'), specification.indexOf('\n### ', specification.indexOf('### KoboldCpp の取得と起動手順') + 4));
  assert.match(section, /Build Selectionの既定値は`auto`/u);
  assert.match(section, /Windows x64とLinux x64では.*NVIDIA.*`cuda`.*`nocuda`/u);
  assert.match(section, /`cuda`、`nocuda`、`oldpc`.*明示/u);
  assert.match(section, /Windows x64、Linux x64、Apple Silicon macOS/u);
  assert.match(section, /モデル重みは明示的なセットアップ操作で取得できる/u);
  assert.match(section, /利用者は配置directoryと主モデルを選択でき、相対名を`paths\.model_file`へ保存/u);
  assert.match(section, /最大180秒/u);
  assert.match(section, /Electron GUIは起動時に保存済みinstallation manifestを確認し、実行ファイルが未導入の場合だけ公式最新版/u);
});
