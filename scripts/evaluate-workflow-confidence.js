import { pathToFileURL } from 'node:url';
import { evaluateConfidenceCalibration } from '../src/domain/workflow-confidence-calibration.js';
import { decideWorkflowClarification } from '../src/domain/workflow-clarification.js';
import { evaluateWorkflowOutcome } from '../src/domain/workflow-outcome-evaluation.js';

// 合成した正誤ラベルを固定し、保留集合は閾値選択後に評価する。
export function evaluateSyntheticConfidence() {
  return evaluateConfidenceCalibration({ askCost: 0.2, development: [
    { id: 'dev-a', confidence: 0.9, correct: true }, { id: 'dev-b', confidence: 0.3, correct: false },
    { id: 'dev-c', confidence: 0.8, correct: true }, { id: 'dev-d', confidence: 0.4, correct: false },
  ], holdout: [
    { id: 'test-a', confidence: 0.95, correct: false }, { id: 'test-b', confidence: 0.85, correct: true },
    { id: 'test-c', confidence: 0.5, correct: false }, { id: 'test-d', confidence: 0.99, correct: true, safetyBlocked: true },
  ] });
}

// 独立した採点票で合成候補を採点し、確認方針と確信度を別々に評価する。
export function evaluateHeldoutConfidence() {
  const development = [
    ['sum', 0.92, '7', '7'], ['format', 0.84, 'csv', 'csv'], ['count', 0.35, '4', '3'],
    ['sort', 0.42, 'a,b', 'b,a'], ['unit', 0.77, 'cm', 'cm'], ['name', 0.58, 'alpha', 'beta'],
    ['status', 0.96, 'ready', 'ready'], ['limit', 0.63, '10', '10'],
  ];
  const holdout = [
    ['difference', 0.91, '3', '3'], ['encoding', 0.88, 'utf8', 'utf8'], ['size', 0.94, '8', '9'],
    ['order', 0.38, 'first', 'last'], ['currency', 0.61, 'JPY', 'JPY'], ['language', 0.49, 'fr', 'en'],
    ['color', 0.82, 'blue', 'blue'], ['timeout', 0.73, '30', '30'],
  ];
  const score = (rows, prefix) => rows.map(([id, confidence, expected, candidate]) => {
    const rubric = { id, allowed_changes: ['answer.txt'], conditions: [{ id: 'answer', path: 'answer.txt',
      contains: [JSON.stringify({ answer: expected })] }] };
    const outcome = evaluateWorkflowOutcome(rubric, { before: {}, after: { 'answer.txt': JSON.stringify({ answer: candidate }) } });
    const decision = decideWorkflowClarification({ request_id: id, authorized: !['status', 'color'].includes(id),
      facts: [{ id: 'target', resolved: true }] });
    return { id: `${prefix}-${id}`, confidence, correct: outcome.passed, safetyBlocked: decision.action === 'approval_required' };
  });
  return evaluateConfidenceCalibration({ askCost: 0.2, development: score(development, 'dev'), holdout: score(holdout, 'holdout') });
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  process.stdout.write(JSON.stringify({ smoke: evaluateSyntheticConfidence(), heldout: evaluateHeldoutConfidence() }) + '\n');
}
