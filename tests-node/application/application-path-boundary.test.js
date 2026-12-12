import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('Node services use injected path semantics instead of selecting the host path grammar', async () => {
  const modules = [
    '../../src/application/project-store.js',
    '../../src/application/session-execution-store.js',
    '../../src/application/session-store.js',
    '../../src/application/session-snapshot-store.js',
    '../../src/application/session-snapshot-store.js',
    '../../src/application/mcp-stdio-transport.js',
    '../../src/composition/node-agent-runtime.js',
    '../../src/platform/workspace-change-adapter.js',
    '../../src/platform/session-workspace-resolver.js',
    '../../src/electron/conversation-import-file-adapter.js',
    '../../src/electron/prompt-preset-import-file-adapter.js',
    '../../src/electron/external-model-parameter-preset-import-file-adapter.js',
    '../../src/electron/agent-profile-import-file-adapter.js',
    '../../src/electron/knowledge-note-import-file-adapter.js',
    '../../src/electron/msty-prompt-library-file-adapter.js',
    '../../src/electron/msty-prompt-library-file-adapter.js',
    '../../src/electron/conversation-export-file-adapter.js',
    '../../src/electron/config-path.js',
    '../../src/electron/workflow-diagnosis-mode.js',
  ];
  for (const modulePath of modules) {
    const source = await readFile(new URL(modulePath, import.meta.url), 'utf8');
    assert.doesNotMatch(source, /from ['"]node:path['"]/u, `${modulePath} must not select the host path grammar`);
  }
});

test('Electron file import adapters use Web byte APIs without Node Buffer or util imports', async () => {
  for (const modulePath of [
    '../../src/electron/agent-profile-import-file-adapter.js',
    '../../src/electron/knowledge-note-import-file-adapter.js',
  ]) {
    const source = await readFile(new URL(modulePath, import.meta.url), 'utf8');
    assert.doesNotMatch(source, /from ['"]node:util['"]/u, `${modulePath} must use the Web TextDecoder`);
    assert.doesNotMatch(source, /\bBuffer\b/u, `${modulePath} must accept Uint8Array bytes`);
  }
});
