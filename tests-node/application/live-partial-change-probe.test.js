import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { evaluateLivePartialChanges } from '../support/live-partial-change-probe.js';

test('部分差分実測は同じ成果を実アダプターで確認し使用量だけを記録する', async () => {
  const config = JSON.parse(await readFile(new URL('../../config.json', import.meta.url), 'utf8'));
  const result = await evaluateLivePartialChanges({ contracts: config.role_contracts,
    resolveSystemPrompt: async () => 'Synthetic executor', config: { json_retry_limit: 0 },
    sendCompletion: async (_config, request) => {
      const input = JSON.parse(request.messages.find((message) => message.role === 'user').content);
      const lines = input.workspace_files[0].content.split(/\r?\n/u);
      const partial = input.constraints[0].startsWith('Use retain');
      const updated = [...lines]; updated[100] = 'updated line';
      const operations = partial ? [{ op: 'retain', count: 100, lines: [] },
        { op: 'delete', count: 0, lines: [lines[100]] }, { op: 'insert', count: 0, lines: [updated[100]] },
        { op: 'retain', count: 99, lines: [] }] : [{ op: 'replace', count: 0, lines: updated }];
      const output = { file_changes: [{ path: 'a.txt', action: 'modify', base_hash: input.workspace_files[0].sha256, operations }],
        commands: [], status: 'completed', role_text: '変更しました。', result: '変更済み。' };
      return { choices: [{ message: { content: JSON.stringify(output) }, finish_reason: 'stop' }],
        usage: { prompt_tokens: 20, completion_tokens: 10 } };
    } });
  assert.equal(result.runs.length, 6);
  assert.equal(result.success, true, JSON.stringify(result.runs));
  assert.ok(result.runs.every((run) => run.calls === 1 && run.usage[0].output_tokens === 10));
});
