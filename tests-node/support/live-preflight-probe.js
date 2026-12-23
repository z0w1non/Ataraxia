import { createNodeWorkflowPreflight } from '../../src/platform/node-workflow-preflight-adapter.js';

// 所有するローカルモデルのトークナイザーを使い、生成せず接続を観測する。
export async function evaluateLivePreflight({ workspacePath, toolPath, config, countTokens,
  createPreflight = createNodeWorkflowPreflight } = {}) {
  if (typeof countTokens !== 'function') throw new TypeError('A local tokenizer is required.');
  const preflight = createPreflight({ workspacePath, toolPath, requiredBytes: 1024,
    observeConnection: async () => {
      const count = await countTokens(config, 'synthetic preflight');
      return Number.isSafeInteger(count) && count > 0 ? 'available' : 'unknown';
    } });
  return preflight([
    { id: 'model_connection', kind: 'connection', required: true },
    { id: 'tool_file', kind: 'tool', required: true },
    { id: 'workspace_capacity', kind: 'capacity', required: true },
  ]);
}
