import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { assessUiOperationContracts, readUiOperationContractAudit, findUiOperationOverlapCandidates } from '../../scripts/ui-operation-contracts.js';

const contract = () => ({ id: 'UIOP-001', surface: 'settings', task: '設定を保存する',
  steps: ['入力する', '保存する'], expected: ['保存値を表示する'], effects: ['設定を永続化する'],
  tests: ['electron/settings-tab-layout.test.js'], smoke: ['settingsLayoutVariants'], smokeMode: 'hidden' });

test('共有スモークの重複候補は画面固有の契約を保持して列挙する', () => {
  const first = contract();
  const second = { ...contract(), id: 'UIOP-002', surface: 'projects', task: '別の保存を確認する' };
  const third = { ...contract(), id: 'UIOP-003' };
  const result = findUiOperationOverlapCandidates([first, second, third]);
  assert.deepEqual(result.same_tasks, [['UIOP-001', 'UIOP-003']]);
  assert.deepEqual(result.shared_smoke, [{ key: 'settingsLayoutVariants', ids: ['UIOP-001', 'UIOP-002', 'UIOP-003'] }]);
});

test('UI操作契約は参照欠落と重複を拒否し静的対応だけを報告する', () => {
  const references = { testFiles: new Set(['electron/settings-tab-layout.test.js']), smokeKeys: new Set(['settingsLayoutVariants']) };
  const result = assessUiOperationContracts([contract()], references);
  assert.equal(result.operationCount, 1);
  assert.equal(result.scope, '静的な対応付け。実行成功は別途確認する。');
  assert.throws(() => assessUiOperationContracts([contract(), contract()], references));
  assert.throws(() => assessUiOperationContracts([{ ...contract(), tests: ['missing.test.js'] }], references));
  assert.throws(() => assessUiOperationContracts([{ ...contract(), smoke: ['missing'] }], references));
  assert.throws(() => assessUiOperationContracts([{ ...contract(), expected: [] }], references));
  assert.throws(() => assessUiOperationContracts([{ ...contract(), smokeMode: 'unknown' }], references));
});

test('現行のUI操作契約は実在するテストとスモーク結果へ対応する', async () => {
  const read = (file) => readFile(new URL('../../' + file, import.meta.url), 'utf8');
  const contracts = JSON.parse(await read('docs/UI_OPERATION_CONTRACTS.json'));
  const testFiles = new Set();
  for (const item of contracts) for (const file of item.tests) {
    assert.match(file, /^(?:electron|application)\/[\w.-]+\.test\.js$/u);
    assert.ok((await read('tests-node/' + file)).includes('test('));
    testFiles.add(file);
  }
  const main = await read('src/electron/main.js');
  const smokeKeys = new Set(contracts.flatMap((item) => item.smoke).filter((key) => main.includes('result.' + key) || main.includes('checks.' + key)));
  assert.equal(assessUiOperationContracts(contracts, { testFiles, smokeKeys }).operationCount, contracts.length);
  assert.equal((await readUiOperationContractAudit(process.cwd())).operationCount, contracts.length);
});
