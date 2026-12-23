import { performance } from 'node:perf_hooks';
import { evaluateObservedWorkflowActions } from './workflow-observation-actions.js';

export const observedSources = Object.freeze(['src/domain/workflow-clarification.js',
  'src/domain/workflow-outcome-evaluation.js', 'src/domain/workflow-evidence-provenance.js']);

// 固定ソースの読取結果で次の読取を選び、全件調査と費用・出典・結果を比較する。
export async function evaluateObservedSourceActions({ readSource, now = () => performance.now() } = {}) {
  if (typeof readSource !== 'function' || typeof now !== 'function') throw new TypeError('Source and clock ports are required.');
  const run = async (adaptive) => {
    const start = now();
    const paths = [];
    let bytes = 0;
    const read = async (path) => {
      if (!observedSources.includes(path)) throw new Error('Source denied.');
      const text = await readSource(path);
      if (typeof text !== 'string') throw new TypeError('Source must be text.');
      paths.push(path); bytes += Buffer.byteLength(text, 'utf8');
      return text;
    };
    let result, matched;
    if (adaptive) {
      result = await evaluateObservedWorkflowActions({ allowedPaths: observedSources, maxReads: 2, read,
        next: (observations) => {
          if (!observations.length) return { type: 'read', path: observedSources[0] };
          if (observations.length === 1) return { type: 'read', path: observedSources[
            observations[0].text.includes('approval_required') ? 1 : 2] };
          matched = observations[1].text.includes(observations[1].path === observedSources[1] ? 'disallowed_changes' : 'external_reference');
          return { type: 'write' };
        } });
    } else {
      const texts = [];
      for (const path of observedSources) texts.push(await read(path));
      const selected = texts[0].includes('approval_required') ? 1 : 2;
      matched = texts[selected].includes(selected === 1 ? 'disallowed_changes' : 'external_reference');
      result = { status: 'approval_required' };
    }
    const elapsed = now() - start;
    return { status: result.status, matched: matched === true, reads: paths.length, bytes,
      source_count: result.observations?.length ?? null, elapsed_ms: Number.isFinite(elapsed) && elapsed >= 0 ? elapsed : null };
  };
  const baseline = await run(false);
  const adaptive = await run(true);
  return { baseline, adaptive, equal: baseline.status === adaptive.status && baseline.matched === adaptive.matched,
    model_tokens: null, scope: 'fixed_read_only_source_task' };
}
