import { performance } from 'node:perf_hooks';
import path from 'node:path';
import { createMemoryWorkspace } from '../../scripts/evaluate-workspace-partial-change.js';
import { hashUtf8Sha256 as hashText } from '../../src/platform/node-sha256.js';
import { createRoleExecutionApplication, summarizeModelCompletion } from '../../src/application/role-execution-application.js';

// 同一の合成変更を実ロールと変更アダプターで比較する。結果に本文は保存しない。
export async function evaluateLivePartialChanges({ contracts, resolveSystemPrompt, sendCompletion, countTokens, config }) {
  const definition = contracts.generic_agent.roles.find((role) => role.id === 'executor');
  const lines = Array.from({ length: 200 }, (_, index) => 'line ' + index);
  const before = lines.join('\r\n');
  const after = lines.map((line, index) => index === 100 ? 'updated line' : line).join('\r\n');
  const runs = [];
  for (let repetition = 1; repetition <= 3; repetition++) {
    for (const mode of repetition % 2 ? ['full', 'partial'] : ['partial', 'full']) {
      const outputSchema = structuredClone(contracts.schemas[definition.output_schema_ref]);
      const changes = outputSchema.properties.file_changes;
      changes.minItems = 1; changes.maxItems = 1;
      const change = changes.items.properties;
      change.path.enum = ['a.txt']; change.action.enum = ['modify']; change.base_hash.enum = [hashText(before)];
      const operations = change.operations.items;
      operations.anyOf = operations.anyOf.filter((option) => mode === 'full'
        ? option.properties.op.enum.includes('replace') : !option.properties.op.enum.includes('replace'));
      if (mode === 'full') { change.operations.minItems = 1; change.operations.maxItems = 1; }
      outputSchema.properties.commands.maxItems = 0;
      const role = { ...definition, input_schema: contracts.schemas[definition.input_schema_ref], output_schema: outputSchema };
      const calls = [];
      const start = performance.now();
      const workspace = createMemoryWorkspace({ 'a.txt': before });
      const execute = createRoleExecutionApplication({ resolveSystemPrompt, countTokens, monotonicNow: () => performance.now(), sendCompletion: async (...args) => {
        const response = await sendCompletion(...args);
        const { prompt_tokens, completion_tokens, finish_reason } = summarizeModelCompletion(response);
        calls.push({ input_tokens: prompt_tokens, output_tokens: completion_tokens, finish_reason });
        return response;
      } });
      const input = { goal: 'Change only line 101 of a.txt from "line 100" to "updated line".',
        context: '', constraints: [mode === 'full'
          ? 'Use one replace operation containing all 200 resulting lines.'
          : 'Use retain count 100, delete the exact line "line 100", insert "updated line", then retain count 99. Preserve all other lines.'],
        cycle: 1, phase: 'Implement', phase_data: null, latest_stage: '', results: {}, workspace_root: workspace.root,
        workspace_files: [{ path: 'a.txt', sha256: hashText(before), byte_length: Buffer.byteLength(before),
          content_available: true, content: before }], workspace_media: [], allowed_commands: [], context_summary: null,
        required_artifact_headings: [], required_artifact_paths: ['a.txt'],
        required_artifact_actions: [{ path: 'a.txt', action: 'modify' }], required_artifact_max_lines: 0,
        required_artifact_bullet_labels: [], required_artifact_bullet_count: 0, required_artifact_bullets_per_heading: 0 };
      let success = false, errorCode = null;
      try {
        await execute({ role, input, config, phase: 'Implement', validateResult: async (result) => {
          const operations = result.file_changes?.[0]?.operations;
          const validMode = Array.isArray(operations) && (mode === 'full'
            ? operations.length === 1 && operations[0].op === 'replace'
            : operations.some((operation) => operation.op === 'retain') && !operations.some((operation) => operation.op === 'replace'));
          if (!validMode || result.file_changes.length !== 1 || result.commands?.length) {
            throw Object.assign(new Error('Requested change mode was not used.'), { code: 'PROBE_MODE_MISMATCH' });
          }
          const plan = await workspace.adapter.prepareChanges(workspace.root, result.file_changes);
          if (plan.length !== 1 || plan[0].afterBytes?.toString('utf8') !== after) {
            throw Object.assign(new Error('The resulting file differs from the expected change.'), { code: 'PROBE_RESULT_MISMATCH' });
          }
          await workspace.adapter.commitChanges(workspace.root, plan);
        } });
        success = workspace.files.get(path.join(workspace.root, 'a.txt'))?.toString() === after;
      } catch (error) {
        errorCode = typeof error?.code === 'string' ? error.code : 'PROBE_FAILED';
      }
      runs.push({ mode, repetition, success, error_code: errorCode, elapsed_ms: Math.round(performance.now() - start),
        calls: calls.length, retries: Math.max(0, calls.length - 1), usage: calls });
    }
  }
  return { runs, success: runs.every((run) => run.success) };
}
