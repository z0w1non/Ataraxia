import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('GUI smoke switches sessions through visible buttons and verifies isolated unsent drafts', async () => {
  const source = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  assert.ok(/sessionDraftIsolation/u.test(source), 'Sessionごとの下書き隔離をGUI smokeへ含めてください');
  assert.ok(/sessionDraftIsolation:\s*conversationResult\.sessionDraftIsolation/u.test(source),
    '下書き隔離の結果をGUIスモーク結果へ公開してください');
  assert.ok(/sessionDraftIsolation:\s*checks\.sessionDraftIsolation/u.test(source),
    '下書き隔離を合否判定へ含めてください');
  assert.ok(/button\.click\(\)/u.test(source) && /dispatchEvent\(new Event\('input'/u.test(source),
    '表示Session button選択とComposer inputイベントで下書き経路を再現してください');
  assert.ok(source.includes('sessionSwitchStartResult?.alternateSessionId')
    && source.includes('findSessionButtonById'), 'chooser候補名ではなく実在SessionのIDで切替えてください');
  assert.ok(!source.includes("selectDraftSession('Other ZIP smoke')"), '未取込候補名を実Sessionとして選択しないでください');
  const report = await readFile(new URL('./gui-smoke-report.js', import.meta.url), 'utf8');
  assert.ok(/sessionDraftIsolation/u.test(report), '集約レポートに下書き隔離の結果を残してください');
});
