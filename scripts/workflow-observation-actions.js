import { createHash } from 'node:crypto';
import { isSafeWorkspaceReferencePath } from '../src/domain/workspace-reference-retrieval.js';

const hash = (value) => createHash('sha256').update(value).digest('hex');

// 合成評価用の逐次読取経路。実ファイルの読取境界は注入したポートが検証する。
export async function evaluateObservedWorkflowActions({ allowedPaths, maxReads, read, next, signal } = {}) {
  if (!Array.isArray(allowedPaths) || allowedPaths.length > 256 || !allowedPaths.every(isSafeWorkspaceReferencePath)
      || !Number.isSafeInteger(maxReads) || maxReads < 0 || maxReads > 128 || typeof read !== 'function'
      || typeof next !== 'function') throw new TypeError('Invalid observed workflow evaluation.');
  const allowed = new Set(allowedPaths);
  const seen = new Set();
  const observations = [];
  const finish = (status) => ({ status, observations: observations.map(({ source_id }) => ({ source_id })) });
  for (;;) {
    if (signal?.aborted) return finish('cancelled');
    let action;
    try { action = await next(structuredClone(observations)); }
    catch { return finish(signal?.aborted ? 'cancelled' : 'decision_failed'); }
    if (signal?.aborted) return finish('cancelled');
    if (action?.type === 'finish') return finish('complete');
    if (action?.type === 'write') return finish('approval_required');
    if (action?.type !== 'read' || !isSafeWorkspaceReferencePath(action.path) || !allowed.has(action.path)) return finish('denied');
    if (seen.has(action.path)) return finish('duplicate');
    if (seen.size >= maxReads) return finish('budget_exhausted');
    seen.add(action.path);
    let text;
    try { text = await read(action.path, { signal }); }
    catch (error) {
      return finish(signal?.aborted ? 'cancelled' : ['EACCES', 'EPERM', 'READ_DENIED'].includes(error?.code) ? 'denied' : 'read_failed');
    }
    if (signal?.aborted) return finish('cancelled');
    if (typeof text !== 'string' || Buffer.byteLength(text, 'utf8') > 262_144) return finish('read_failed');
    const source_id = hash(JSON.stringify([action.path, hash(text)]));
    observations.push({ path: action.path, text, source_id });
  }
}
