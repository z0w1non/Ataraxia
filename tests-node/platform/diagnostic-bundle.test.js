import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { lstat, mkdir, mkdtemp, readFile, readdir, realpath, rm, writeFile, utimes } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { collectDiagnosticBundle } from '../../src/platform/diagnostic-bundle.js';
import { createNodePathAdapter } from '../../src/platform/node-path-adapter.js';

async function createOwnedTestDirectory(prefix) {
  const ownerId = randomUUID();
  const root = await mkdtemp(path.join(os.tmpdir(), `${prefix}${ownerId}-`));
  await writeFile(path.join(root, '.ataraxia-test-owner'), ownerId, { encoding: 'utf8', flag: 'wx' });
  return { root, async cleanup() {
    const tempRoot = await realpath(os.tmpdir());
    const actualRoot = await realpath(root);
    const rootInfo = await lstat(root);
    if (!rootInfo.isDirectory() || rootInfo.isSymbolicLink()
        || !actualRoot.startsWith(`${tempRoot}${path.sep}`)
        || await readFile(path.join(actualRoot, '.ataraxia-test-owner'), 'utf8') !== ownerId) {
      throw new Error('Refusing to clean a test directory without its matching owner marker.');
    }
    const assertNoLinks = async (directory) => {
      for (const entry of await readdir(directory, { withFileTypes: true })) {
        const entryPath = path.join(directory, entry.name);
        const info = await lstat(entryPath);
        if (info.isSymbolicLink()) throw new Error('Refusing to clean a test directory containing a symbolic link.');
        if (info.isDirectory()) await assertNoLinks(entryPath);
      }
    };
    await assertNoLinks(actualRoot);
    await rm(actualRoot, { recursive: true, force: false });
  } };
}

function readStoredZip(bytes) {
  const entries = new Map(); let offset = 0;
  while (bytes.readUInt32LE(offset) === 0x04034b50) {
    const size = bytes.readUInt32LE(offset + 22); const nameLength = bytes.readUInt16LE(offset + 26); const extraLength = bytes.readUInt16LE(offset + 28);
    const name = bytes.toString('utf8', offset + 30, offset + 30 + nameLength); const start = offset + 30 + nameLength + extraLength;
    entries.set(name, bytes.subarray(start, start + size)); offset = start + size;
  }
  return entries;
}

test('直近の許可ログだけをSHA-256一覧付きZIPへ回収する', async () => {
  const { root, cleanup } = await createOwnedTestDirectory('ataraxia-diagnostics-');
  const logs = path.join(root, 'logs'); await mkdir(logs);
  const basePaths = createNodePathAdapter({ platform: process.platform });
  const pathCalls = [];
  const pathApi = Object.freeze(Object.fromEntries(['resolve', 'join', 'dirname'].map((operation) => [operation,
    (...segments) => { pathCalls.push(operation); return basePaths.pathApi[operation](...segments); }] )));
  try {
    const startup = '{"event":"application-bootstrap-failed"}\n';
    await writeFile(path.join(logs, 'ataraxia-startup.jsonl'), startup);
    await writeFile(path.join(logs, 'gui-error-app.log'), 'legacy error');
    await writeFile(path.join(logs, 'settings.json'), 'private setting');
    await writeFile(path.join(logs, 'gui-error-old.log'), 'old');
    const old = new Date('2020-01-01T00:00:00Z'); await utimes(path.join(logs, 'gui-error-old.log'), old, old);
    const output = await collectDiagnosticBundle({ logDirectory: logs, outputPath: path.join(root, 'bundle.zip'),
      now: () => new Date('2026-12-07T00:00:00Z'), pathApi });
    assert.deepEqual(new Set(pathCalls), new Set(['resolve', 'join', 'dirname']));
    const bytes = await readFile(output);
    assert.equal(bytes.readUInt32LE(0), 0x04034b50);
    const entries = readStoredZip(bytes);
    assert.deepEqual([...entries.keys()], ['diagnostics-manifest.json', 'ataraxia-startup.jsonl', 'gui-error-app.log']);
    assert.match(entries.get('ataraxia-startup.jsonl').toString('utf8'), /application-bootstrap-failed/u);
    const manifest = JSON.parse(entries.get('diagnostics-manifest.json').toString('utf8'));
    assert.equal(manifest.node_version, process.version);
    assert.deepEqual(manifest.included_logs.map((item) => item.name), ['ataraxia-startup.jsonl', 'gui-error-app.log']);
    assert.equal(manifest.included_logs[0].sha256, createHash('sha256').update(startup).digest('hex'));
    await assert.rejects(collectDiagnosticBundle({ logDirectory: logs, outputPath: output }), { code: 'EEXIST' });
  } finally { await cleanup(); }
});

test('同時刻ログのZIP順はホストlocaleに左右されない', async () => {
  const { root, cleanup } = await createOwnedTestDirectory('ataraxia-diagnostics-');
  const logs = path.join(root, 'logs'); await mkdir(logs);
  try {
    const timestamp = new Date('2026-12-07T00:00:00.000Z');
    const names = ['gui-error-Z.log', 'gui-error-a.log', 'gui-error-ä.log'];
    for (const name of names) {
      const file = path.join(logs, name);
      await writeFile(file, name, { encoding: 'utf8' });
      await utimes(file, timestamp, timestamp);
    }
    const output = await collectDiagnosticBundle({ logDirectory: logs, outputPath: path.join(root, 'bundle.zip'), now: () => timestamp });
    const entries = readStoredZip(await readFile(output));
    assert.deepEqual([...entries.keys()], ['diagnostics-manifest.json', 'gui-error-Z.log', 'gui-error-a.log', 'gui-error-ä.log']);
  } finally { await cleanup(); }
});

test('ログがない場合と期間指定不正を拒否する', async () => {
  const { root, cleanup } = await createOwnedTestDirectory('ataraxia-diagnostics-');
  const logs = path.join(root, 'logs'); await mkdir(logs);
  try {
    await assert.rejects(collectDiagnosticBundle({ logDirectory: logs }), /No Ataraxia diagnostic logs/u);
    await assert.rejects(collectDiagnosticBundle({ logDirectory: logs, sinceDays: 0 }), RangeError);
  } finally { await cleanup(); }
});

test('シンボリックリンクのログを回収対象から除外する', async () => {
  const { root, cleanup } = await createOwnedTestDirectory('ataraxia-diagnostics-');
  const logs = path.join(root, 'logs'); await mkdir(logs);
  try {
    const enumerated = [];
    await assert.rejects(collectDiagnosticBundle({ logDirectory: logs, readDirectory: async (directory, options) => {
      enumerated.push({ directory, options });
      return [{ name: 'gui-error-linked.log', isSymbolicLink: () => true, isFile: () => false }];
    } }), /No Ataraxia diagnostic logs/u);
    assert.deepEqual(enumerated, [{ directory: logs, options: { withFileTypes: true } }]);
  } finally { await cleanup(); }
});
