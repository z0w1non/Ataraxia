import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { copyFile, cp, lstat, mkdir, readFile, readdir, realpath, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import electronExecutable from 'electron';
import { createLocalWebReadRuntime } from '../src/composition/local-web-read-runtime.js';
import { createLocalWebRequestApplication } from '../src/application/local-web-request-application.js';
import { createOwnedWorkspace, isReparsePoint, removeOwnedWorkspace } from './support/owned-workflow-workspace.js';
import { runAtaraxiaCli } from '../scripts/ataraxia-cli.js';
import { serveLocalWeb } from '../scripts/serve-local-web.js';
import probe from './support/local-web-browser-probe.cjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const edge = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const expected = { kinds: ['user_query', 'assistant_report'], roles: ['reviewer', 'reporter'], selected: 'Synthetic answer' };
const children = new Set();
async function createDesktopWorkspace() {
  const temporaryRoot = await realpath(os.tmpdir());
  const id = randomUUID().replaceAll('-', '');
  const directory = path.join(temporaryRoot, 'ataraxia-electron-smoke-' + id);
  await mkdir(directory);
  await writeFile(path.join(directory, '.ataraxia-test-owner'), id, { flag: 'wx' });
  await mkdir(path.join(directory, 'user-data'));
  return { temporaryRoot, id, directory };
}
async function removeDesktopWorkspace(workspace) {
  const { temporaryRoot, id, directory } = workspace;
  const info = await lstat(directory);
  const marker = path.join(directory, '.ataraxia-test-owner');
  const markerInfo = await lstat(marker);
  if (path.dirname(directory) !== temporaryRoot || path.basename(directory) !== 'ataraxia-electron-smoke-' + id
      || await realpath(directory) !== directory || !info.isDirectory() || isReparsePoint(info)
      || !markerInfo.isFile() || isReparsePoint(markerInfo) || markerInfo.nlink !== 1
      || await readFile(marker, 'utf8') !== id) {
    throw new Error('デスクトップ所有領域を確認できません。');
  }
  const inspect = async (parent) => {
    for (const name of await readdir(parent)) {
      const target = path.join(parent, name), entry = await lstat(target);
      if (isReparsePoint(entry)) throw new Error('所有領域に再解析ポイントがあります。');
      if (entry.isDirectory()) await inspect(target);
    }
  };
  await inspect(directory);
  await rm(directory, { recursive: true, force: false, maxRetries: 5, retryDelay: 200 });
}
function launch(executable, args, env = process.env) {
  const child = spawn(executable, args, { env, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
  children.add(child);
  const ended = new Promise((resolve) => {
    child.once('error', (error) => { children.delete(child); resolve({ error }); });
    child.once('exit', (code, signal) => { children.delete(child); resolve({ code, signal }); });
  });
  return { child, ended };
}
function waitForOutput(process, stream, pattern, timeoutMs = 30000) {
  return new Promise((resolve, reject) => {
    let output = '';
    const timer = setTimeout(() => finish(new Error('検証プロセスの出力待機が期限を超えました。')), timeoutMs);
    const onData = (chunk) => { output = (output + chunk.toString()).slice(-16384); const match = output.match(pattern); if (match) finish(null, match); };
    const finish = (error, value) => { clearTimeout(timer); stream.off('data', onData); error ? reject(error) : resolve(value); };
    stream.on('data', onData);
    process.ended.then((result) => finish(new Error('検証プロセスが終了しました。' + (result.code ?? ''))));
  });
}
async function connectCdp(endpoint) {
  const socket = new WebSocket(endpoint);
  await new Promise((resolve, reject) => { socket.addEventListener('open', resolve, { once: true }); socket.addEventListener('error', reject, { once: true }); });
  let sequence = 0;
  const pending = new Map();
  socket.addEventListener('message', ({ data }) => {
    const message = JSON.parse(data);
    const entry = pending.get(message.id);
    if (!entry) return;
    pending.delete(message.id); clearTimeout(entry.timer);
    message.error ? entry.reject(new Error('ブラウザ操作に失敗しました。')) : entry.resolve(message.result);
  });
  return { close: () => socket.close(), send(method, params = {}, sessionId) {
    const id = ++sequence;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => { pending.delete(id); reject(new Error('ブラウザ操作が期限を超えました。')); }, 20000);
      pending.set(id, { resolve, reject, timer });
      socket.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }));
    });
  } };
}

if (process.platform !== 'win32') throw new Error('この検証はWindowsを対象とします。');
const fixtureRoot = path.join(root, 'tests-node', '.ataraxia-test-fixtures');
await mkdir(fixtureRoot, { recursive: true });
const workspace = await createOwnedWorkspace(await realpath(fixtureRoot), randomUUID().replaceAll('-', ''));
let server, desktopWorkspace;
try {
  const common = { env: { APPDATA: workspace.path }, platform: 'win32', homeDirectory: 'C:\\Users\\test',
    stdout: { write() {} }, stderr: { write() {} } };
  const config = path.join(root, 'config.json');
  await runAtaraxiaCli({ ...common, args: ['new', 'Empty session', '--project', 'Synthetic', '--config', config] });
  const source = path.join(workspace.path, 'import.json');
  await writeFile(source, JSON.stringify({ artifact_type: 'conversation', entries: [
    { kind: 'user_query', body: 'Synthetic question', timestamp: '2026-12-10T00:00:00.000Z' },
    { kind: 'assistant_report', body: 'Synthetic answer', timestamp: '2026-12-10T00:00:01.000Z' },
  ] }));
  const imported = await runAtaraxiaCli({ ...common, args: ['import', source, '--project', 'Synthetic', '--config', config] });
  const conversationPath = path.join(workspace.path, 'Ataraxia', 'projects', 'Synthetic', 'sessions', imported.session_id, 'conversation.json');
  const conversation = JSON.parse(await readFile(conversationPath, 'utf8'));
  conversation.entries[1].workflow_result = { task: { roles: [], workflow: { stages: [] } }, state: { history: [
    { role: 'reviewer', status: 'complete', result: { role_text: 'Synthetic review' } },
    { role: 'reporter', status: 'complete', result: { role_text: 'Synthetic report', response_text: 'Synthetic answer' } },
  ] } };
  await writeFile(conversationPath, JSON.stringify(conversation));
  desktopWorkspace = await createDesktopWorkspace();
  const userDataRoot = path.join(desktopWorkspace.directory, 'user-data');
  await cp(path.join(workspace.path, 'Ataraxia', 'projects'), path.join(userDataRoot, 'projects'), { recursive: true, force: false, errorOnExist: true });
  await copyFile(config, path.join(userDataRoot, 'config.json'));
  const ports = await createLocalWebReadRuntime({ userDataRoot, repositoryRoot: root });
  const session = (await ports.listSessions('Synthetic')).find(({ id }) => id === imported.session_id);
  assert.ok(session);
  const probeCase = { project: 'Synthetic', emptyTitle: 'Empty session', sessionTitle: session.title };
  server = await serveLocalWeb(['--user-data-root', userDataRoot]);
  const url = new URL(server.url);
  const token = new URLSearchParams(url.hash.slice(1)).get('token');
  assert.equal((await fetch(url.origin + '/api/projects')).status, 401);
  assert.equal((await fetch(url.origin + '/api/sessions?project=Other', { headers: { Authorization: 'Bearer ' + token } })).status, 404);
  assert.equal((await fetch(url.origin + '/api/projects', { headers: { Authorization: 'Bearer ' + token, Origin: 'https://invalid.example' } })).status, 403);
  const browser = launch(edge, ['--headless=new', '--remote-debugging-port=0', '--remote-debugging-address=127.0.0.1',
    '--user-data-dir=' + path.join(workspace.path, 'edge-profile'), '--no-first-run', '--no-default-browser-check',
    '--disable-background-networking', '--disable-component-update', '--disable-sync',
    '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1', 'about:blank']);
  const [, endpoint] = await waitForOutput(browser, browser.child.stderr, /DevTools listening on (ws:\/\/127\.0\.0\.1:\d+\/devtools\/browser\/[^\s]+)/u);
  const cdp = await connectCdp(endpoint);
  try {
    const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true });
    await cdp.send('Page.enable', {}, sessionId);
    await cdp.send('Page.navigate', { url: server.url }, sessionId);
    const expression = `(async () => { if (document.readyState !== 'complete') await new Promise(r => window.addEventListener('load', r, { once: true })); return await (${probe.toString()})(${JSON.stringify(probeCase)}); })()`;
    const result = await cdp.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }, sessionId);
    assert.ok(!result.exceptionDetails, 'Edge閲覧検証失敗');
    assert.deepEqual(result.result.value, expected);
    await server.close();
    server = undefined;
    let executions = 0;
    const application = createLocalWebRequestApplication({ now: Date.now,
      authorize: async ({ project, session: id }) => project === 'Synthetic' && id === imported.session_id,
      run: ({ request, signal }) => {
        executions++;
        if (request === 'synthetic complete') return Promise.resolve({ complete: true });
        return new Promise((resolve, reject) => signal.addEventListener('abort', () => reject(signal.reason), { once: true }));
      } });
    server = await serveLocalWeb(['--user-data-root', userDataRoot, '--enable-requests'], {
      createRequestRuntime: async () => ({ application, dispose: () => application.dispose() }),
    });
    await cdp.send('Page.navigate', { url: server.url }, sessionId);
    const requestExpression = `(async () => { if (document.readyState !== 'complete') await new Promise(r => window.addEventListener('load', r, { once: true })); return await (${probe.probeRequests.toString()})(${JSON.stringify(probeCase)}); })()`;
    const requestResult = await cdp.send('Runtime.evaluate', { expression: requestExpression, awaitPromise: true, returnByValue: true }, sessionId);
    assert.ok(!requestResult.exceptionDetails, 'Edge依頼検証失敗');
    assert.equal(requestResult.result.value, true);
    assert.equal(executions, 2);
  } finally {
    try { await cdp.send('Browser.close'); } finally { cdp.close(); }
    await browser.ended;
  }
  const electron = launch(electronExecutable, [root, '--ataraxia-gui-smoke', desktopWorkspace.id, '--ataraxia-local-web-compare'], {
    ...process.env, ATARAXIA_LOCAL_WEB_COMPARE_CASE: JSON.stringify({ project: 'Synthetic', sessionId: imported.session_id }),
  });
  const [, result] = await waitForOutput(electron, electron.child.stdout, /LOCAL_WEB_DESKTOP_RESULT:(\{[^\r\n]+\})/u, 60000);
  assert.deepEqual(JSON.parse(result), expected);
  assert.equal((await electron.ended).code, 0);
  console.log('Windows Edge・Electronの合成閲覧、空状態、取得失敗、回答選択、アクセス制限を確認しました。');
} finally {
  for (const child of children) child.kill();
  if (children.size) await Promise.race([
    Promise.all([...children].map((child) => new Promise((resolve) => child.once('exit', resolve)))),
    new Promise((resolve) => setTimeout(resolve, 5000)),
  ]);
  const stopped = children.size === 0;
  if (server) await server.close();
  if (!stopped) console.error('子プロセス終了を確認できないため所有領域を保持します。', workspace.path, desktopWorkspace?.directory);
  else {
    if (desktopWorkspace) await removeDesktopWorkspace(desktopWorkspace);
    assert.equal(await removeOwnedWorkspace(workspace, true), true);
  }
}
