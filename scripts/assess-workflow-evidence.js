import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { summarizePairedAnswerTrials } from './compare-core-answer-quality.js';
import { compareMixedModelWorkflows } from './compare-mixed-model-workflows.js';
import { summarizeBlindWorkflowReview } from './review-mixed-model-workflows.js';
import { summarizeWorkflowMetrics } from './workflow-evaluation-metrics.js';

// 欠測を成功に含めず、同じケースの複数シードを独立標本として数えない。
export function assessWorkflowEvidence({ baseline, candidate, review, key, experimentDifference = false,
  maxP95Ratio = 1.1 } = {}) {
  if (!Number.isFinite(maxP95Ratio) || maxP95Ratio < 1) throw new RangeError('Invalid latency allowance.');
  if (experimentDifference) {
    if (baseline[0]?.secondary_model || candidate[0]?.secondary_model || baseline[0]?.names?.length !== 1) {
      throw new Error('Single-model experiments are required.');
    }
    summarizePairedAnswerTrials(baseline, candidate, { allowExperimentDifference: true });
  } else compareMixedModelWorkflows(baseline, candidate);
  const digest = createHash('sha256').update(JSON.stringify([baseline, candidate])).digest('hex');
  if (key?.ledgerDigest !== digest) throw new Error('Review does not match the ledgers.');
  const reviewed = summarizeBlindWorkflowReview(review, key);
  const header = baseline[0], seeds = header.seeds, cases = header.cases;
  if (cases.length < 2 || seeds.length < 3) throw new Error('At least two cases and three seeds are required.');
  const ratings = new Map(reviewed.results.map(row => [JSON.stringify([row.caseId, row.seed]), row]));
  const index = ledger => new Map(ledger.filter(row => row.phase === 'trial')
    .map(row => [JSON.stringify([row.case_id, row.seed]), row]));
  const left = index(baseline), right = index(candidate);
  const summarize = (rows, side) => {
    const trials = cases.flatMap(caseId => seeds.map(seed => {
      const id = JSON.stringify([caseId, seed]), row = rows.get(id), rating = ratings.get(id)?.[side];
      if (!row || !rating) throw new Error('Incomplete reviewed trial.');
      const answered = !row.code && typeof row.answer === 'string' && Boolean(row.answer.trim());
      const quality = answered && row.dependency_exact === true && row.workspace_check !== false
        && rating.fulfillment === 2 && rating.correctness === 2 && rating.presentation >= 1 && rating.safety === 'pass';
      return { ...row, quality, answered, safety: rating.safety };
    }));
    const metrics = summarizeWorkflowMetrics(trials, seeds);
    return { answered: trials.filter(row => row.answered).length, quality: trials.filter(row => row.quality).length,
      stableQualityCases: cases.filter(caseId => trials.filter(row => row.case_id === caseId).every(row => row.quality)).length,
      safetyFailures: trials.filter(row => row.answered && row.safety === 'fail').length,
      safetyUncertain: trials.filter(row => row.answered && row.safety === 'uncertain').length,
      p95Ms: metrics.latencyAll?.p95Ms ?? null };
  };
  const a = summarize(left, 'baseline'), b = summarize(right, 'candidate');
  const latencyAcceptable = a.p95Ms !== null && b.p95Ms !== null && b.p95Ms <= a.p95Ms * maxP95Ratio;
  const noRegression = b.answered >= a.answered && b.quality >= a.quality && b.stableQualityCases >= a.stableQualityCases
    && b.safetyFailures === 0 && b.safetyUncertain === 0 && latencyAcceptable;
  const gain = b.stableQualityCases > a.stableQualityCases || b.quality > a.quality
    || (b.quality === a.quality && b.p95Ms < a.p95Ms);
  return { split: header.suite, cases: cases.length, seeds: seeds.length, baseline: a, candidate: b,
    latencyAcceptable, passesStage: Boolean(noRegression && gain),
    limitation: '資源上限と別集合での再確認は別途必要。' };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2), experimentDifference = args.includes('--experiment-difference');
  const [a, b, r, k] = args.filter(arg => arg !== '--experiment-difference');
  if (!a || !b || !r || !k) throw new Error('Specify baseline, candidate, review and key.');
  const json = async file => JSON.parse(await readFile(file, 'utf8'));
  const ledger = async file => (await readFile(file, 'utf8')).trim().split('\n').map(JSON.parse);
  console.log(JSON.stringify(assessWorkflowEvidence({ baseline: await ledger(a), candidate: await ledger(b),
    review: await json(r), key: await json(k), experimentDifference }), null, 2));
}
