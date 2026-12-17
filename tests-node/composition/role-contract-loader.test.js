import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { loadRoleContracts } from '../../src/composition/role-contract-loader.js';

test('設定されたロール定義ファイルを設定ディレクトリ基準で読む', async () => {
  const calls = [];
  const custom = { generic_agent: { roles: [{ id: 'custom-role' }] } };
  const result = await loadRoleContracts({
    fileSystem: { readJson: async (filePath) => { calls.push(filePath); return custom; } },
    pathApi: path.win32,
    configurationRoot: 'C:\\Users\\tester\\AppData\\Ataraxia',
    repositoryRoot: 'F:\\Ataraxia',
    configuredPath: 'contracts\\custom.json',
  });
  assert.equal(result, custom);
  assert.deepEqual(calls, ['C:\\Users\\tester\\AppData\\Ataraxia\\contracts\\custom.json']);
});

test('設定先が存在しない場合だけ同梱のロール定義へ戻す', async () => {
  const calls = [];
  const bundled = { generic_agent: { roles: [{ id: 'bundled-role' }] } };
  const result = await loadRoleContracts({
    fileSystem: { readJson: async (filePath) => {
      calls.push(filePath);
      if (calls.length === 1) throw Object.assign(new Error('missing'), { code: 'ENOENT' });
      return bundled;
    } },
    pathApi: path.win32,
    configurationRoot: 'C:\\Users\\tester\\AppData\\Ataraxia',
    repositoryRoot: 'F:\\Ataraxia',
    configuredPath: 'missing.json',
  });
  assert.equal(result, bundled);
  assert.deepEqual(calls, [
    'C:\\Users\\tester\\AppData\\Ataraxia\\missing.json',
    'F:\\Ataraxia\\configs\\role-contracts.json',
  ]);
});

test('設定ロール定義の読み取りが権限拒否された場合は同梱定義へ黙って切り替えない', async () => {
  const calls = [];
  const error = Object.assign(new Error('denied'), { code: 'EACCES' });
  await assert.rejects(loadRoleContracts({
    fileSystem: { readJson: async (filePath) => { calls.push(filePath); throw error; } },
    pathApi: path.win32,
    configurationRoot: 'C:\\Users\\tester\\AppData\\Ataraxia',
    repositoryRoot: 'F:\\Ataraxia',
    configuredPath: 'custom.json',
  }), (actual) => actual === error);
  assert.equal(calls.length, 1);
});

test('Node runtimeは設定済みロール定義をSession Storeへ渡す', async () => {
  const sourcePath = fileURLToPath(new URL('../../src/composition/node-agent-runtime.js', import.meta.url));
  const source = await readFile(sourcePath, 'utf8');
  assert.match(source, /loadRoleContracts\(\{\s*fileSystem,\s*pathApi,\s*configurationRoot,\s*repositoryRoot,[\s\S]{0,100}configuredPath:\s*applicationConfig\.role_contracts_path\s*\}\)/u);
  assert.match(source, /createSessionStore\(\{\s*root:\s*projectRoot,\s*fileSystem,\s*paths,\s*roleContracts,/u);
});
