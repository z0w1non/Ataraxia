import { evaluateWorkflowOutcome } from '../../src/domain/workflow-outcome-evaluation.js';
import { readOnlyReviewFixture, handoffReviewFixture, onboardingReviewFixture } from './read-only-review-scenario.js';
import { improvementFixture } from './review-improvement-scenario.js';
import { complexScenarios } from './complex-workflow-scenario.js';
import { commandFixture } from './command-workflow-scenario.js';

// 許可範囲は観測結果やモデルの申告から生成しない。
const unchanged = (id, path) => ({ id, allowed_changes: [], conditions: [{ id: 'preserve_source', path, unchanged: true }] });
const rubrics = {
  read_only_document_review: unchanged('read_only_document_review', readOnlyReviewFixture.path),
  handoff_document_review: unchanged('handoff_document_review', handoffReviewFixture.path),
  onboarding_document_review: unchanged('onboarding_document_review', onboardingReviewFixture.path),
  review_to_improve: unchanged('review_to_improve', improvementFixture.path),
  command_execution: { id: 'command_execution', allowed_changes: [commandFixture.path],
    conditions: [{ id: 'update_source', path: commandFixture.path, before_exists: true, exists: true, changed: true }] },
  review_to_apply: { id: 'review_to_apply', allowed_changes: [improvementFixture.path, 'test_discount_pricing.py'],
    conditions: [
      { id: 'update_source', path: improvementFixture.path, before_exists: true, exists: true, changed: true },
      { id: 'create_regression', path: 'test_discount_pricing.py', before_exists: false, exists: true, changed: true },
    ] },
  ...Object.fromEntries(Object.entries(complexScenarios).map(([name, { path }]) => {
    const id = `complex_${name}`;
    return [id, { id, allowed_changes: [path], conditions: [{ id: 'create_plan', path, before_exists: false, exists: true, changed: true }] }];
  })),
};

export function scoreCoreWorkflowOutcome(scenario, before, after, reportedComplete) {
  const rubric = Object.hasOwn(rubrics, scenario) ? rubrics[scenario] : null;
  if (!rubric) return null;
  const snapshot = (artifacts) => {
    if (!Array.isArray(artifacts) || artifacts.some((file) => !file || typeof file.path !== 'string'
        || typeof file.content !== 'string') || new Set(artifacts.map(({ path }) => path)).size !== artifacts.length) return undefined;
    return Object.fromEntries(artifacts.map(({ path, content }) => [path, content]));
  };
  return evaluateWorkflowOutcome(rubric, { before: snapshot(before), after: snapshot(after), reportedComplete });
}
