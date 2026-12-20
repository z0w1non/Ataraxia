import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';

const surfaces = new Set(['projects', 'conversation', 'settings', 'dialogs', 'menus']);
const text = (value) => typeof value === 'string' && value.trim().length > 0;

export async function readUiOperationContractAudit(root) {
  const contracts = JSON.parse(await readFile(path.join(root, 'docs/UI_OPERATION_CONTRACTS.json'), 'utf8'));
  const testFiles = new Set();
  for (const directory of ['electron', 'application']) {
    for (const entry of await readdir(path.join(root, 'tests-node', directory), { withFileTypes: true })) {
      if (entry.isFile() && entry.name.endsWith('.test.js')) testFiles.add(directory + '/' + entry.name);
    }
  }
  const main = await readFile(path.join(root, 'src/electron/main.js'), 'utf8');
  const smokeKeys = new Set([...main.matchAll(/\b(?:result|checks)\.([A-Za-z][A-Za-z0-9]*)/gu)].map((match) => match[1]));
  return assessUiOperationContracts(contracts, { testFiles, smokeKeys });
}

// 参照の存在は操作成功の証拠にしない。実行結果は各テストとスモークで別途確認する。
export function assessUiOperationContracts(contracts, { testFiles, smokeKeys }) {
  if (!Array.isArray(contracts) || !contracts.length || !(testFiles instanceof Set) || !(smokeKeys instanceof Set)) {
    throw new TypeError('UI操作契約と参照一覧が必要です。');
  }
  const ids = new Set();
  const counts = {};
  for (const item of contracts) {
    if (!/^UIOP-\d{3}$/u.test(item?.id ?? '') || ids.has(item.id) || !surfaces.has(item.surface) || !text(item.task)
        || !['hidden', 'visible'].includes(item.smokeMode)) {
      throw new TypeError('UI操作契約の識別子または画面が不正です。');
    }
    ids.add(item.id);
    for (const field of ['steps', 'expected', 'effects', 'tests', 'smoke']) {
      if (!Array.isArray(item[field]) || !item[field].length || !item[field].every(text)
          || new Set(item[field]).size !== item[field].length) throw new TypeError(`UI操作契約の項目が不正です。 ${item.id}/${field}`);
    }
    if (item.tests.some((file) => !testFiles.has(file)) || item.smoke.some((key) => !smokeKeys.has(key))) {
      throw new TypeError('UI操作契約の参照がありません。 ' + item.id);
    }
    counts[item.surface] = (counts[item.surface] ?? 0) + 1;
  }
  return { operationCount: ids.size, surfaces: counts, scope: '静的な対応付け。実行成功は別途確認する。' };
}

