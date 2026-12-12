import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('visible Electron smoke gates narration start/stop or an explicit no-voice state', async () => {
  const runner = await readFile(new URL('../run-electron-gui-smoke.js', import.meta.url), 'utf8');
  const pageSmoke = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  const acceptance = await readFile(new URL('../../src/electron/gui-smoke-conversation-checks.js', import.meta.url), 'utf8');
  const projectUi = await readFile(new URL('../../src/electron/project-ui.js', import.meta.url), 'utf8');
  const englishStatic = JSON.parse(await readFile(new URL('../../locales/electron-ui-static-en.json', import.meta.url), 'utf8'));
  assert.ok(acceptance.includes('export function isNarrationSmokeAccepted')
    && acceptance.includes('voiceCount > 0') && acceptance.includes('narrationUnavailableShown === true'),
  '共有acceptanceが音声ありの開始/停止と音声なしの明示表示を分岐して判定してください');
  assert.match(pageSmoke, /narrationUnavailableMessages[\s\S]{0,800}narrationUnavailableShown/u);
  assert.match(pageSmoke, /narrationStarted[\s\S]{0,800}narrationStopped/u);
  assert.ok(projectUi.includes("translate('最終回答を読み上げています。')")
    && pageSmoke.includes("'最終回答を読み上げています。'"),
  'smokeはProject UIが実際に表示する読み上げ開始statusを受け入れてください');
  assert.equal(englishStatic['最終回答を読み上げています。'], 'Reading the final answer aloud.');
  assert.ok(projectUi.includes("translate('読み上げを利用できません。')")
    && pageSmoke.includes("'読み上げを利用できません。'"),
  'smokeはProject UIが実際に表示する音声利用不可statusを受け入れてください');
  assert.equal(englishStatic['読み上げを利用できません。'], 'Text to speech is unavailable.');
  assert.ok(/narrationUnavailableShown:\s*conversationResult\.narrationUnavailableShown/u.test(pageSmoke),
    '音声なし時の明示表示結果をMainからsmoke runnerへシリアライズしてください');
  assert.ok(/summary\.checks\.failed\.length\s*>\s*0/u.test(runner),
    '音声なしの明示案内を含め、正規化されたGUI outcome checkをsource runnerの必須gateにしてください');
});
