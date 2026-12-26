import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

test('profile削除中はcancelとEscapeを抑止し、実GUI smokeで状態を観測する', async () => {
  const [projectUi, main] = await Promise.all([
    readFile(path.join(root, 'src/electron/project-ui.js'), 'utf8'),
    readFile(path.join(root, 'src/electron/main.js'), 'utf8'),
  ]);
  const profiles = await readFile(path.join(root, 'src/electron/gui-smoke-model-profiles.js'), 'utf8');
  assert.ok(/modelProfileDeleteDialog\.addEventListener\('cancel',[\s\S]*?if \(modelProfileDeleteConfirm\.disabled\) event\.preventDefault\(\)/u.test(projectUi));
  assert.ok(/modelProfileDeleteConfirm\.disabled = true;\s*modelProfileDeleteCancel\.disabled = true;[\s\S]*?finally \{\s*modelProfileDeleteConfirm\.disabled = false;\s*modelProfileDeleteCancel\.disabled = false;/u.test(projectUi));
  assert.ok(/modelProfileDeleteStatus\.textContent = translate\('接続profileを削除しています。'\)/u.test(projectUi));
  assert.ok(/setPersistentOperationFeedback\(modelProfileDeleteStatus, translate\('接続profileを削除できませんでした。最後のprofileは削除できません。'\)\)/u.test(projectUi));
  assert.ok(!/catch \{\s*modelProfileDeleteDialog\.close\('failed'\)/u.test(projectUi));
  assert.ok(/const deleteBusyEscapeBlocked = deleteDialog\.open && deleteCancel\.disabled\s*&& deleteStatus\.textContent === messages\.deleting\s*&& deleteEscapeEvent\.defaultPrevented;/u.test(profiles));
  assert.ok(/modelProfileDeleteBusyEscapeBlocked: modelSettingsResult\.deleteBusyEscapeBlocked/u.test(main));
});
