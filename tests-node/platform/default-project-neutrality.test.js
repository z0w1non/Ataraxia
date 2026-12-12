import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('default project is Ataraxia and the product specification keeps project data domain-neutral', async () => {
  const [exampleConfig, modelConfig, specification] = await Promise.all([
    readFile(new URL('../../configs/config.defaults.json', import.meta.url), 'utf8').then(JSON.parse),
    readFile(new URL('../../configs/koboldcpp-settings.json', import.meta.url), 'utf8').then(JSON.parse),
    readFile(new URL('../../docs/SPECIFICATION.md', import.meta.url), 'utf8'),
  ]);
  assert.equal(exampleConfig.project_name, 'Ataraxia');
  assert.ok(modelConfig && typeof modelConfig === 'object' && !Array.isArray(modelConfig));
  assert.match(specification, /プロジェクトの保存形式とプロジェクト内データの意味付けは本書では規定しない/u);
  assert.doesNotMatch(specification, /特定のドメインに限定しない/u);
});

