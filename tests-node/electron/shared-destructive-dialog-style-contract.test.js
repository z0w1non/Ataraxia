import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

test('破壊的な確認dialogは対象説明と共有の寸法・backdrop規則を使う', async () => {
  const [html, css, main] = await Promise.all([
    readFile(path.join(root, 'src/electron/index.html'), 'utf8'),
    readFile(path.join(root, 'src/electron/styles.css'), 'utf8'),
    readFile(path.join(root, 'src/electron/main.js'), 'utf8'),
  ]);
  assert.match(html, /<dialog id="model-profile-delete-dialog" class="confirmation-dialog ui-dialog"[^>]*aria-describedby="model-profile-delete-message model-profile-delete-status"/u);
  assert.match(html, /<dialog id="model-parameter-preset-delete-dialog" class="confirmation-dialog ui-dialog"/u);
  assert.match(css, /#mcp-tool-confirmation-dialog,\s*\.confirmation-dialog,[\s\S]*?\{[^}]*width:\s*min\(36rem,\s*calc\(100vw\s*-\s*3rem\)\)/u);
  const sharedRule = css.match(/(?:^|\n)dialog\.ui-dialog\s*\{([^}]*)\}/u)?.[1] ?? '';
  assert.match(sharedRule, /padding:\s*var\(--control-dialog-padding\)/u);
  assert.match(css, /dialog\.ui-dialog::backdrop\s*\{[^}]*background:\s*var\(--dialog-backdrop\)/u);
  assert.doesNotMatch(css, /#model-profile-delete-dialog,\s*\n#model-parameter-preset-delete-dialog,/u);
  assert.match(main, /const inspectConfirmationLayout = \(dialog, cancel, confirm\) =>/u);
  assert.match(main, /valid: dialog\.open[\s\S]*?contains\(cancelBounds\) && contains\(confirmBounds\)/u);
  assert.match(main, /modelParameterPresetDeleteDialogLayoutValid: modelSettingsResult\.presetDeleteDialogLayoutValid/u);
  assert.match(main, /modelProfileDeleteDialogLayoutValid: checks\.modelProfileDeleteDialogLayoutValid/u);
});
