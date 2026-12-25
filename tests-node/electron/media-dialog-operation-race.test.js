import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import { setPersistentOperationFeedback } from '../../src/electron/operation-toast.js';

const source = await readFile(new URL('../../src/electron/project-ui.js', import.meta.url), 'utf8');
function deferred() {
  let resolve;
  const promise = new Promise((accept) => { resolve = accept; });
  return { promise, resolve };
}

function harness() {
  const functions = ['invalidateWorkspaceMediaOperation', 'runWorkspaceMediaTool'].map((name) => {
    const match = source.match(new RegExp(`(?:async )?function ${name}\\([^\\n]*\\) \\{[\\s\\S]*?\\n\\}`, 'u'))?.[0];
    assert.ok(match, `${name} を実Rendererから取得できること`);
    return match;
  });
  const picks = [], captions = [], captionStarted = [deferred(), deferred()];
  const context = { sessionSelectionRevision: 0, selectedSession: { projectName: 'p', id: 's' },
    mediaCaptionRun: { disabled: false }, mediaTranscriptionRun: { disabled: false }, mediaCaptionPrompt: { value: 'x' },
    mediaTranscriptionLanguage: { value: 'ja' }, mediaToolResult: { value: '' }, mediaToolInsert: {}, mediaToolDiscard: {},
    mediaToolStatus: {}, setPersistentOperationFeedback, translate: (text) => text, formatUi: (strings) => strings.join(''),
    window: { ataraxia: { media: {
      pickWorkspaceFile() { const item = deferred(); picks.push(item); return item.promise; },
      captionImage() { const item = deferred(); captions.push(item); captionStarted[captions.length - 1]?.resolve(); return item.promise; },
    } } } };
  const operations = vm.runInNewContext(`let workspaceMediaOperationRevision = 0; ${functions.join('\n')};
    ({ run: runWorkspaceMediaTool, invalidate: invalidateWorkspaceMediaOperation });`, context);
  return { context, picks, captions, captionStarted, ...operations };
}

test('メディア画面を閉じた後の遅延結果は再表示した操作を上書きしない', async () => {
  const ui = harness();
  const old = ui.run('image');
  ui.picks[0].resolve({ path: 'old.png' });
  await ui.captionStarted[0].promise;
  ui.invalidate();
  const current = ui.run('image');
  ui.picks[1].resolve({ path: 'new.png' });
  await ui.captionStarted[1].promise;
  ui.captions[0].resolve({ caption: 'old', image_path: 'old.png' });
  await old;
  assert.equal(ui.context.mediaToolResult.value, '');
  assert.equal(ui.context.mediaCaptionRun.disabled, true);
  ui.captions[1].resolve({ caption: 'new', image_path: 'new.png' });
  await current;
  assert.equal(ui.context.mediaToolResult.value, 'new');
  assert.equal(ui.context.mediaCaptionRun.disabled, false);
});

test('ファイル選択待ちの取消後は生成を開始しない', async () => {
  const ui = harness();
  const old = ui.run('image');
  ui.invalidate();
  ui.picks[0].resolve({ path: 'old.png' });
  await old;
  assert.equal(ui.captions.length, 0);
  assert.equal(ui.context.mediaToolResult.value, '');
});
