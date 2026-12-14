import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('default project is Ataraxia and the product specification keeps project data domain-neutral', async () => {
  const [config, specification] = await Promise.all([
    readFile(new URL('../../configs/config.defaults.json', import.meta.url), 'utf8').then(JSON.parse),
    readFile(new URL('../../docs/SPECIFICATION.md', import.meta.url), 'utf8'),
  ]);
  assert.equal(config.project_name, 'Ataraxia');
  assert.ok(config.koboldcpp && typeof config.koboldcpp === 'object' && !Array.isArray(config.koboldcpp));
  assert.equal(Object.hasOwn(config, 'koboldcpp_settings_path'), false);
  assert.match(specification, /プロジェクトの保存形式とプロジェクト内データの意味付けは本書では規定しない/u);
  assert.doesNotMatch(specification, /特定のドメインに限定しない/u);
});

