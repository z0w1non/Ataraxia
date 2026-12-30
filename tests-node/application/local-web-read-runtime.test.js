import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { mkdir, readFile, realpath, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { Script } from 'node:vm';
import { createOwnedWorkspace, removeOwnedWorkspace } from '../support/owned-workflow-workspace.js';
import { runAtaraxiaCli } from '../../scripts/ataraxia-cli.js';
import { createLocalWebReadRuntime } from '../../src/composition/local-web-read-runtime.js';
import { parseLocalWebArguments } from '../../scripts/serve-local-web.js';

const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
test('閲覧専用の実ストアは合成会話を読み取り元を変更しない', async () => {
  const fixtureRoot = path.join(repositoryRoot, 'tests-node', '.ataraxia-test-fixtures');
  await mkdir(fixtureRoot, { recursive: true });
  const workspace = await createOwnedWorkspace(await realpath(fixtureRoot), randomUUID().replaceAll('-', ''));
  try {
    const common = { env: { APPDATA: workspace.path }, platform: 'win32', homeDirectory: 'C:\\Users\\test',
      stdout: { write() {} }, stderr: { write() {} } };
    const config = path.join(repositoryRoot, 'config.json');
    const created = await runAtaraxiaCli({ ...common, args: ['new', 'Synthetic session', '--project', 'Synthetic', '--config', config] });
    const source = path.join(workspace.path, 'import.json');
    await writeFile(source, JSON.stringify({ schema_version: 1, artifact_type: 'conversation', entries: [
      { entry_id: '660705dd-01fd-42a3-821d-09ba5045168c', kind: 'user_query', body: 'Synthetic question', timestamp: '2026-12-10T00:00:00.000Z' },
      { entry_id: '5bd1d4c1-e951-483c-8ea4-8d9e76739363', kind: 'assistant_report', body: 'Synthetic answer', timestamp: '2026-12-10T00:00:01.000Z' },
    ] }));
    const imported = await runAtaraxiaCli({ ...common, args: ['import', source, '--project', created.project, '--config', config] });
    const userDataRoot = path.join(workspace.path, 'Ataraxia');
    const file = path.join(userDataRoot, 'projects', created.project, 'sessions', imported.session_id, 'conversation.json');
    const original = await readFile(file);
    const ports = await createLocalWebReadRuntime({ userDataRoot, repositoryRoot, platform: 'win32' });
    assert.deepEqual(await ports.listProjects(), ['Synthetic']);
    assert.ok((await ports.listSessions(created.project)).some(({ id }) => id === imported.session_id));
    assert.deepEqual((await ports.getConversation(created.project, imported.session_id)).entries.map(({ kind }) => kind),
      ['user_query', 'assistant_report']);
    assert.deepEqual(await readFile(file), original);
    assert.equal(typeof ports.getLocale().then, 'function');
  } finally { assert.equal(await removeOwnedWorkspace(workspace, true), true); }
});

test('閲覧起動引数はポートと絶対データパスだけを受け付ける', () => {
  assert.equal(parseLocalWebArguments(['--port', '1234']).port, 1234);
  for (const args of [['--port', '65536'], ['--port', '-1'], ['--port'], ['--user-data-root', 'relative'],
    ['--port', '1', '--port', '2'], ['--host', '0.0.0.0']]) assert.throws(() => parseLocalWebArguments(args));
});

test('WebビルドはローカルのReact資産を生成先へ出力する', async () => {
  const source = await readFile(path.join(repositoryRoot, 'scripts/build-local-web.js'), 'utf8');
  assert.match(source, /src\/web\/local-web-entry\.js/u);
  assert.match(source, /assets\/generated/u);
  assert.match(source, /bundle\.close\(\)/u);
});

test('追跡済みWeb資産は構文が有効でHTMLのルートへ接続する', async () => {
  const [bundle, html, server] = await Promise.all([
    readFile(path.join(repositoryRoot, 'assets/generated/local-web.js'), 'utf8'),
    readFile(path.join(repositoryRoot, 'src/web/local-web.html'), 'utf8'),
    readFile(path.join(repositoryRoot, 'scripts/serve-local-web.js'), 'utf8'),
  ]);
  assert.doesNotThrow(() => new Script(bundle));
  assert.match(bundle, /getElementById\(["'`]root["'`]\)/u);
  assert.match(html, /id="root"/u);
  assert.match(html, /src="\/app\.js"/u);
  assert.match(server, /\['\/app\.js', 'assets\/generated\/local-web\.js'/u);
});
