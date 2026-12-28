import { randomUUID } from 'node:crypto';
import { createImageWorkflowCatalog } from '../src/application/image-workflow-catalog.js';
import { createComfyImageWorkflow } from '../src/domain/comfy-image-workflow.js';

// 評価専用のメモリ内カタログで、各編集方式の旧版と新版を明示的に選択する。
export function createSdxlEditEvaluationWorkflows(checkpoint) {
  let state = { revision: 0, entries: [] };
  const catalog = createImageWorkflowCatalog({ createId: randomUUID, now: () => new Date().toISOString(),
    hasModel: async id => id === 'sdxl-base-1', store: {
      read: async () => structuredClone(state),
      save: async (entries, revision) => {
        if (revision !== state.revision) throw new Error('Workflow revision changed.');
        state = { entries: structuredClone(entries), revision: revision + 1 };
      }
    } });
  const definitions = new Map();
  async function resolve(request, version) {
    if (![1, 2].includes(version)) throw new TypeError('Invalid evaluation workflow version.');
    const mode = request.edit?.mode ?? 'text';
    let id = definitions.get(mode);
    if (!id) {
      const graph = createComfyImageWorkflow(request, { checkpoint, outputPrefix: 'ataraxia-1234567890123456',
        referenceName: 'ataraxia-input-12345678-1234-4234-8234-123456789abc.png' });
      const input = { name: 'Evaluation ' + mode, modelId: request.modelId, automatic: false, graph };
      const first = await catalog.save(input);
      const secondGraph = structuredClone(graph);
      Object.assign(secondGraph['5'].inputs, { sampler_name: 'dpmpp_2m', scheduler: 'karras' });
      await catalog.save({ ...input, graph: secondGraph }, { id: first.id, version: 1 });
      id = first.id;
      definitions.set(mode, id);
    }
    return catalog.resolve({ id, version, modelId: request.modelId, edit: request.edit });
  }
  return Object.assign(resolve, { resolveSelection: selection => catalog.resolve(selection) });
}
