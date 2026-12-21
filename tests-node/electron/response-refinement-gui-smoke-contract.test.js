import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';

const renderer = await readFile(new URL('../../src/electron/project-ui.js', import.meta.url), 'utf8');

function deferred() {
  let resolve, reject;
  const promise = new Promise((accept, decline) => { resolve = accept; reject = decline; });
  return { promise, resolve, reject };
}

test('改訂取消の応答が遅れても再開したダイアログを閉じない', async () => {
  const cancel = renderer.match(/async function cancelResponseRefinement\(\) \{[\s\S]*?\n\}/u)?.[0];
  assert.ok(cancel);
  const pending = deferred();
  const dialog = { open: true, close() { this.open = false; } };
  let resets = 0;
  const sandbox = { pendingResponseRefinement: { preview: { id: 'old' } }, responseRefinementDialog: dialog,
    resetResponseRefinementDialog() { resets++; },
    window: { ataraxia: { conversation: { cancelRefinement: () => pending.promise } } } };
  vm.runInNewContext(`${cancel}\nglobalThis.cancel = cancelResponseRefinement;`, sandbox);
  const closing = sandbox.cancel();
  assert.equal(dialog.open, false);
  assert.equal(resets, 1);
  dialog.open = true;
  sandbox.pendingResponseRefinement = { source: { sessionId: 'new' } };
  pending.resolve(true);
  await closing;
  assert.equal(dialog.open, true);
  assert.equal(resets, 1);
});

test('同じSessionで改訂を開き直した場合も古い候補と失敗を反映しない', async () => {
  const generate = renderer.match(/responseRefinementGenerate\.addEventListener\('click',\s*(async \(\) => \{[\s\S]*?\n\})\);/u)?.[1];
  assert.ok(generate);
  for (const outcome of ['resolve', 'reject']) {
    const pending = deferred();
    const cancelled = [];
    const sandbox = { pendingResponseRefinement: { source: { projectName: 'Alpha', sessionId: 'a' } },
      selectedSession: { projectName: 'Alpha', id: 'a' }, responseRefinementGenerate: { disabled: false },
      responseRefinementAccept: { disabled: false }, responseRefinementStatus: { textContent: '' },
      responseRefinementInstruction: { value: 'instruction', reportValidity: () => true },
      responseRefinementTemplate: { value: 'template' }, responseRefinementText: { value: '', focus() {} },
      responseRefinementPreview: { hidden: true }, translate: (value) => value,
      formatUi: () => 'generated', window: { ataraxia: { conversation: {
        previewRefinement: () => pending.promise, async cancelRefinement(value) { cancelled.push(value); },
      } } } };
    vm.runInNewContext(`globalThis.generate = ${generate};`, sandbox);
    const old = sandbox.generate();
    const current = { source: { projectName: 'Alpha', sessionId: 'a' } };
    sandbox.pendingResponseRefinement = current;
    sandbox.responseRefinementStatus.textContent = 'new';
    if (outcome === 'resolve') pending.resolve({ revision: 'old' });
    else pending.reject(new Error('synthetic failure'));
    await old;
    assert.equal(current.preview, undefined);
    assert.equal(sandbox.responseRefinementStatus.textContent, 'new');
    assert.equal(sandbox.responseRefinementText.value, '');
    assert.equal(cancelled.length, outcome === 'resolve' ? 1 : 0);
  }
});

test('古い改訂保存の応答は再開した編集を閉じず操作状態も変えない', async () => {
  const accept = renderer.match(/responseRefinementAccept\.addEventListener\('click',\s*(async \(\) => \{[\s\S]*?\n\})\);/u)?.[1];
  assert.ok(accept);
  for (const outcome of ['resolve', 'reject']) {
    const pending = deferred();
    const dialog = { open: true, close() { this.open = false; } };
    const sandbox = { pendingResponseRefinement: { preview: {}, source: { projectName: 'Alpha', sessionId: 'a' } },
      selectedSession: { projectName: 'Alpha', id: 'a' }, responseRefinementDialog: dialog,
      responseRefinementAccept: { disabled: false }, responseRefinementCancel: { disabled: false },
      responseRefinementText: { value: 'edited', reportValidity: () => true }, responseRefinementStatus: { textContent: '' },
      translate: (value) => value, window: { ataraxia: { conversation: { acceptRefinement: () => pending.promise } } } };
    vm.runInNewContext(`globalThis.accept = ${accept};`, sandbox);
    const old = sandbox.accept();
    const current = { source: { projectName: 'Alpha', sessionId: 'a' } };
    sandbox.pendingResponseRefinement = current;
    sandbox.responseRefinementStatus.textContent = 'new';
    sandbox.responseRefinementCancel.disabled = true;
    if (outcome === 'resolve') pending.resolve({ entries: [] });
    else pending.reject(new Error('synthetic failure'));
    await old;
    assert.equal(sandbox.pendingResponseRefinement, current);
    assert.equal(dialog.open, true);
    assert.equal(sandbox.responseRefinementStatus.textContent, 'new');
    assert.equal(sandbox.responseRefinementCancel.disabled, true);
  }
});

test('GUI smoke checks refined candidate snapshot on the Reporter continuation it edited', async () => {
  const source = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  const gate = source.match(/checks\.responseRefinementSnapshotReferencePersisted\s*=\s*([^;]+);/u)?.[1] ?? '';
  assert.match(gate, /persistedSmokeOperationCandidates\.some/u,
    'Snapshot acceptance must inspect the same continuation request used for response refinement.');
  const published = source.match(/responseRefinementSnapshotReferencePersisted:\s*([^,\n]+)/u)?.[1] ?? '';
  assert.match(published, /persistedSmokeOperationCandidates/u,
    'The reported GUI result must preserve the audited continuation candidate reference.');
});
