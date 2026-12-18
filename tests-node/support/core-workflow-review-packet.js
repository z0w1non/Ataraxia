import { createHash } from 'node:crypto';
import { coreWorkflowReviewPayload } from '../../src/domain/core-workflow-benchmark.js';
import { isWorkflowWorkRoleId } from '../../src/domain/workflow-model.js';

const normalize = (value) => typeof value === 'string'
  ? value.normalize('NFKC').trim().replace(/\s+/gu, ' ').toLowerCase() : '';

// 語の一致はレビューの手掛かりであり、意味的な独立性の判定ではない。
function lexicalUnits(text) {
  const parts = normalize(text).match(/[a-z0-9]+|[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]+/gu) ?? [];
  const units = new Set();
  for (const part of parts) {
    if (/^[a-z0-9]+$/u.test(part) || [...part].length === 1) units.add(part);
    else {
      const chars = [...part];
      for (let i = 0; i < chars.length - 1; i += 1) units.add(chars[i] + chars[i + 1]);
    }
  }
  return units;
}

function compareDevelopmentGoals(goal, development) {
  const query = lexicalUnits(goal);
  const matches = development.map(({ benchmark, id, goal: reference }) => {
    const units = lexicalUnits(reference);
    const shared = [...query].filter((unit) => units.has(unit)).sort();
    const unionSize = new Set([...query, ...units]).size;
    return { benchmark, id, goal: reference, similarity: unionSize ? shared.length / unionSize : 0, shared_units: shared };
  }).filter((match) => match.shared_units.length)
    .sort((a, b) => b.similarity - a.similarity || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)).slice(0, 5);
  return { method: 'normalized_word_and_character_bigram_jaccard', compared_count: development.length,
    independent_review_verified: false, matches };
}

// 候補の固定内容をレビューに渡す。承認記録や保留集合は作成しない。
export function createCoreWorkflowReviewPacket(corpus, draft, { availableRoles } = {}) {
  if (!Array.isArray(corpus) || draft?.schema_version !== 1 || !Array.isArray(draft.cases) || !draft.cases.length) {
    throw new TypeError('Invalid Core review candidate draft.');
  }
  if (!Array.isArray(availableRoles) || !availableRoles.length || availableRoles.some((id) => !isWorkflowWorkRoleId(id))
      || new Set(availableRoles).size !== availableRoles.length) {
    throw new TypeError('Invalid Core review available work roles.');
  }
  const workRoles = new Set(availableRoles);
  const development = corpus.flatMap(({ name, benchmark }) => benchmark.cases
    .filter(({ split }) => split === 'development').map((item) => ({ benchmark: name, ...item })));
  const existing = corpus.flatMap(({ benchmark }) => benchmark.cases);
  const ids = new Set(existing.map(({ id }) => normalize(id)));
  const goals = new Set(existing.map(({ goal }) => normalize(goal)));
  const categories = new Set(development.map(({ semantic_category }) => normalize(semantic_category)).filter(Boolean));
  const candidates = draft.cases.map((item) => {
    if (!item || ['id', 'author', 'semantic_category', 'language', 'intent', 'goal'].some((key) => !normalize(item[key]))
        || !Array.isArray(item.expected_roles) || !item.expected_roles.length || item.expected_roles.some((role) => !workRoles.has(role))
        || new Set(item.expected_roles.map(normalize)).size !== item.expected_roles.length
        || (item.hint_roles !== undefined && (!Array.isArray(item.hint_roles)
          || item.hint_roles.some((role) => !workRoles.has(role))
          || new Set(item.hint_roles).size !== item.hint_roles.length))
        || (item.split !== undefined && item.split !== 'draft') || item.independent_review !== undefined) {
      throw new TypeError('Invalid Core review candidate.');
    }
    if (ids.has(normalize(item.id)) || goals.has(normalize(item.goal)) || categories.has(normalize(item.semantic_category))) {
      throw new TypeError('Core review candidate overlaps an existing case or development category.');
    }
    ids.add(normalize(item.id));
    goals.add(normalize(item.goal));
    const proposed = { ...structuredClone(item), split: 'held_out' };
    return { proposed_case: proposed, case_sha256: createHash('sha256').update(coreWorkflowReviewPayload(proposed)).digest('hex'),
      lexical_comparison: compareDevelopmentGoals(item.goal, development) };
  });
  return { schema_version: 1, status: 'unreviewed', candidates,
    uncategorized_development_count: development.filter(({ semantic_category }) => !normalize(semantic_category)).length,
    development_reference: development.map(({ benchmark, id, goal, intent, semantic_category }) => ({
      benchmark, id, goal, intent, semantic_category: semantic_category ?? null,
    })),
    review_instructions: '開発ケース全体と意味を照合し、期待ロールと言語を確認する。独立レビュー完了後にのみ承認を記録する。',
  };
}
