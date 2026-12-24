import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { inspectModelPresetManagement, inspectModelPresetImport } from '../../src/electron/gui-smoke-model-presets.js';

test('生成プリセットの各保存操作は独立した完了待機を行う', () => {
  const source = inspectModelPresetManagement.toString();
  assert.doesNotMatch(source, /Date\.now\(\) < (?:presetDeadline|applyDeadline)/u);
  assert.equal((source.match(/await waitForStatus\(/gu) ?? []).length, 8);
  assert.match(source, /await waitForDom\(\(\) => status\.textContent === expected, \{ timeoutMs: 5000 \}\)/u);
  assert.match(source, /waitForDom\(\(\) => document\.activeElement === presetSelect[\s\S]*?events: \['focusin'\]/u);
  assert.doesNotMatch(source, /setTimeout\(resolve, (?:20|25)\)/u);
});

test('生成プリセット検査は表示版と非表示版で共有され結果を検査する', async () => {
  assert.equal(typeof inspectModelPresetManagement, 'function');
  const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  assert.ok([...main.matchAll(/inspectModelPresetManagement\.toString\(\)/gu)].length >= 2);
  assert.match(main, /!result\.modelPresetManagement\?\.passed/u);
  assert.equal(typeof inspectModelPresetImport, 'function');
  assert.ok([...main.matchAll(/inspectModelPresetImport\.toString\(\)/gu)].length >= 2);
  assert.match(main, /!result\.modelPresetImport\?\.passed/u);
});
