import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { compareMixedModelWorkflows } from './compare-mixed-model-workflows.js';
import { summarizeBlindWorkflowReview } from './review-mixed-model-workflows.js';
import { modelRoutingScope } from '../src/domain/model-routing-policy.js';

// 単一ロールの置換実験から、全工程の採点と実測ロール時間を結び付ける。
// 保留集合や複数ロールの同時置換は校正に使わない。
export function calibrateModelRouting({ baseline, candidate, review, key }) {
  compareMixedModelWorkflows(baseline, candidate);
  const header = candidate[0], roles = header.secondary_roles;
  if (header.suite !== 'primary_dev' || !Array.isArray(roles) || roles.length !== 1) {
    throw new Error('Calibration requires one role substitution on development cases.');
  }
  const expected = header.names[0], secondary = candidate.find(row => row.phase === 'secondary_ready');
  const primary = baseline.find(row => row.phase === 'model_start' && row.name === expected);
  const reviewed = summarizeBlindWorkflowReview(review, key);
  // 対応表を別の実験から流用できないよう、元の台帳との対応を照合する。
  const hash = createHash('sha256').update(JSON.stringify([baseline, candidate])).digest('hex');
  {
    if (hash !== key.ledgerDigest) throw new Error('Review does not match the ledgers.');
    const trials = ledger => new Map(ledger.filter(row => row.phase === 'trial')
      .map(row => [JSON.stringify([row.case_id, row.seed]), row]));
    const left = trials(baseline), right = trials(candidate);
    const ratings = new Map(reviewed.results.map(row => [JSON.stringify([row.caseId, row.seed]), row]));
    const groups = new Map(), excluded = [];
    for (const caseId of header.cases) {
      const rows = header.seeds.map(seed => {
        const id = JSON.stringify([caseId, seed]), a = left.get(id), b = right.get(id), rating = ratings.get(id);
        const matching = row => row?.route_trace?.filter(entry => entry.role === roles[0]) ?? [];
        const ar = matching(a), br = matching(b);
        const scopeOf = entry => modelRoutingScope(roles[0], entry.modes);
        const scopes = [...ar, ...br].map(scopeOf);
        if (!ar.length || !br.length || scopes.includes(null) || ar.some(e => e.model !== expected || !e.completed)
            || br.some(e => e.model !== secondary.model || !e.completed)
            || new Set(scopes).size !== 1 || !rating || [...ar, ...br].some(e => !Number.isFinite(e.elapsed_ms) || e.elapsed_ms < 0)) return null;
        const sample = (row, trace, assessment, revision) => ({ caseId, seed, revision, scope: scopes[0], split: 'development',
          elapsedMs: trace.reduce((sum, e) => sum + e.elapsed_ms, 0), safe: assessment.safety === 'pass',
          passed: !row.code && typeof row.answer === 'string' && Boolean(row.answer.trim()) && row.dependency_exact === true
            && row.workspace_check !== false && assessment.fulfillment === 2 && assessment.correctness === 2
            && assessment.presentation >= 1 && assessment.safety === 'pass' });
        return { scope: scopes[0], a: sample(a, ar, rating.baseline, primary.model_sha256),
          b: sample(b, br, rating.candidate, secondary.model_sha256) };
      });
      if (rows.some(row => !row) || new Set(rows.map(row => row.scope)).size !== 1) { excluded.push(caseId); continue; }
      const scope = rows[0].scope;
      if (!groups.has(scope)) groups.set(scope, { scope, caseIds: [], baseline: [], candidate: [] });
      const group = groups.get(scope); group.caseIds.push(caseId);
      group.baseline.push(...rows.map(row => row.a)); group.candidate.push(...rows.map(row => row.b));
    }
    return { method: 'single_role_substitution_with_blind_review', baselineId: expected,
      candidateId: secondary.model, baselineRevision: primary.model_sha256, candidateRevision: secondary.model_sha256,
      source: { product: baseline[0].product_sha256, evaluator: baseline[0].evaluator_sha256,
        config: baseline[0].effective_config_sha256 },
      seeds: header.seeds, excluded, scopes: [...groups.values()].filter(group => group.caseIds.length >= 2) };
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [a, b, r, k] = process.argv.slice(2);
  if (!a || !b || !r || !k) throw new Error('Specify baseline, candidate, review and key files.');
  const json = async file => JSON.parse(await readFile(file, 'utf8'));
  const ledger = async file => (await readFile(file, 'utf8')).trim().split('\n').map(JSON.parse);
  console.log(JSON.stringify(await calibrateModelRouting({ baseline: await ledger(a), candidate: await ledger(b),
    review: await json(r), key: await json(k) }), null, 2));
}
