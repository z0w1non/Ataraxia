import { evaluateWorkspaceRetrieval } from './workspace-retrieval-evaluation.js';
import { findWorkspaceReferenceChunksHybrid } from './workspace-reference-retrieval.js';

// 埋め込みポートを注入し、実際の統合順位と引用を共通の指標で評価する。
export async function evaluateHybridWorkspaceRetrieval({ cases, files, k, hashText, embed,
  minimumSimilarity = 0.15, semanticRequired = false } = {}) {
  if (typeof embed !== 'function') throw new TypeError('An embedding port is required.');
  return evaluateWorkspaceRetrieval({ cases, files, k, hashText,
    retrieve: (query, sources, maximumResults) => findWorkspaceReferenceChunksHybrid(sources, query, {
      hashText, embed, maximumResults, maximumBytes: 262_144, minimumSimilarity, semanticRequired,
    }) });
}
