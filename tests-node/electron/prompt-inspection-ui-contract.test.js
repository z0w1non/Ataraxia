import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { inspectPromptInspection } from '../../src/electron/gui-smoke-conversation-checks.js';

test('プロンプト確認を閉じても有効化設定を変更せず一時内容を破棄する', async () => {
  const previous = globalThis.document;
  const dialog = { open: false };
  const output = { readOnly: true, value: 'completion_request synthetic' };
  const toggle = { checked: true };
  const open = { hidden: false, click() { dialog.open = true; } };
  const close = { click() { dialog.open = false; output.value = ''; open.hidden = true; } };
  const controls = { '#prompt-inspection-open': open, '#prompt-inspection-dialog': dialog,
    '#prompt-inspection-output': output, '#prompt-inspection-close': close, '#prompt-inspection-enabled': toggle };
  globalThis.document = { querySelector: (selector) => controls[selector] };
  try {
    let waits = 0;
    assert.equal((await inspectPromptInspection('synthetic', async (predicate, options) => {
      waits++;
      assert.equal(options.characterData, false);
      return Boolean(predicate());
    })).passed, true);
    assert.equal(waits, 2);
    assert.equal(toggle.checked, true);
  } finally { globalThis.document = previous; }
});

const [html, renderer, preload, smoke] = await Promise.all([
  readFile(new URL('../../src/electron/index.html', import.meta.url), 'utf8'),
  readFile(new URL('../../src/electron/project-ui.js', import.meta.url), 'utf8'),
  readFile(new URL('../../src/electron/preload.cjs', import.meta.url), 'utf8'),
  readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8'),
]);

test('Prompt Inspection is an explicit one-run option with a temporary read-only dialog', () => {
  assert.match(html, /id="prompt-inspection-enabled"[^>]*type="checkbox"/u);
  assert.match(html, /id="prompt-inspection-open"[^>]*hidden/u);
  assert.match(html, /<dialog id="prompt-inspection-dialog"[\s\S]*?id="prompt-inspection-output"[^>]*readonly/u);
  assert.match(renderer, /const capturePromptInspection = promptInspectionEnabled\.checked/u);
  assert.match(renderer, /runWorkflow\([\s\S]*?capturePromptInspection,/u);
  assert.match(renderer, /result\.prompt_inspection\.text/u);
  assert.match(renderer, /function clearPromptInspection\(/u);
  assert.match(renderer, /clearPromptInspection\(\)/u);
  assert.match(preload, /capturePromptInspection/u);
  const smokeRole = smoke.match(/function createGuiSmokeRole\(\) \{[\s\S]*?\n\}/u)?.[0];
  assert.ok(smokeRole, 'GUI smoke role adapter exists');
  assert.match(smokeRole, /onPromptInspectionEvent/u);
  assert.match(smokeRole, /event_kind: 'role_input'/u);
  assert.match(smokeRole, /event_kind: 'completion_request'/u);
  assert.match(smoke, /__ataraxiaGuiSmokeSetChecked\('#prompt-inspection-enabled', true\);[\s\S]{0,180}submit\.click\(\)/u,
    '通常の合成依頼の送信でPrompt Inspectionを有効にしてください');
  assert.match(smoke, /promptInspectionOperation/u);
  assert.match(smoke, /promptInspectionEnabledForRun && promptInspectionResult\.passed/u);
  assert.match(smoke, /inspectionToggle\.click\(\)[\s\S]{0,300}submit\.click\(\)/u);
  assert.match(smoke, /if \(!promptInspection\.passed\) throw/u);
  assert.match(smoke, /promptInspectionOperation:\s*conversationResult\.promptInspectionOperation === true/u,
    'Prompt InspectionをWindows GUI smokeの必須gateへ集計してください');
});
