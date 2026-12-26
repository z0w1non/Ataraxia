const states = new Set(['候補', '承認済み', '実施中', '検証済み']);
const validId = (id) => typeof id === 'string' && /^DEV-\d{3,}$/u.test(id);
const text = (value) => typeof value === 'string' && Boolean(value.trim());
const changeScopes = new Set(['テスト基盤', '開発検証', '会話', 'ワークフロー', '計画選択']);
const isChangeScope = (resource) => resource.startsWith('file:') || changeScopes.has(resource);

// 同じ変更範囲は統合時の照合対象にする。実行資源の共有は排他のまま扱う。
function resourcesOverlap(left, right) {
  const testFile = (value) => /^file:(?:scripts\/(?:test-|audit-test-|trace-test-)|tests-node\/test-infrastructure\/)/u.test(value);
  return left === right || (left === 'テスト基盤' && testFile(right)) || (right === 'テスト基盤' && testFile(left));
}

// 未完了の選択条件は開発計画に置き、完了・対象外の条件は履歴から読む。
export function parseWorkSelectionRules(markdown, archive = '') {
  const blocks = [...markdown.matchAll(/<!-- development-work-selection -->\s*```json\s*([\s\S]*?)\s*```/gu)];
  if (blocks.length !== 1) throw new Error('作業選択条件の定義が一意に存在しません。');
  const current = JSON.parse(blocks[0][1]);
  if (!archive) return current;
  const past = [...archive.matchAll(/<!-- archived-development-work-selection -->\s*```json\s*([\s\S]*?)\s*```/gu)];
  if (past.length !== 1) throw new Error('履歴の作業選択条件が一意に存在しません。');
  const previous = JSON.parse(past[0][1]);
  if (Object.keys(previous).some(id => Object.hasOwn(current, id))) throw new Error('作業選択条件が重複しています。');
  return { ...current, ...previous };
}

function validate(items, rules) {
  if (!Array.isArray(items) || !rules || typeof rules !== 'object' || Array.isArray(rules)) throw new TypeError('作業選択条件が不正です。');
  const byId = new Map(items.map((item) => [item.id, item]));
  if (byId.size !== items.length || items.some((item) => !validId(item.id))) throw new Error('計画IDが不正または重複しています。');
  for (const item of items) {
    if (!['完了', '対象外'].includes(item.state) && !Object.hasOwn(rules, item.id)) throw new Error('選択条件がありません: ' + item.id);
  }
  for (const [id, rule] of Object.entries(rules)) {
    if (!byId.has(id) || !rule || !Number.isSafeInteger(rule.priority) || rule.priority < 0
        || typeof rule.parallel !== 'boolean' || !Array.isArray(rule.requires)
        || !Array.isArray(rule.resources) || rule.resources.some((value) => !text(value))
        || !['remaining', 'environment', 'resume', 'scope'].every((key) => text(rule[key]))) {
      throw new Error('選択条件が不正です: ' + id);
    }
    const seen = new Set();
    if (rule.verificationResources !== undefined && (!Array.isArray(rule.verificationResources)
        || rule.verificationResources.some((resource) => !text(resource) || isChangeScope(resource)))) {
      throw new Error('検証資源が不正です: ' + id);
    }
    if (rule.serialReason !== undefined && !text(rule.serialReason)) throw new Error('直列化理由が不正です: ' + id);
    if (rule.decisionRequired !== undefined && typeof rule.decisionRequired !== 'boolean') throw new Error('判断条件が不正です: ' + id);
    if (rule.verificationAfter !== undefined && (!Array.isArray(rule.verificationAfter)
        || new Set(rule.verificationAfter).size !== rule.verificationAfter.length
        || rule.verificationAfter.some((dependency) => dependency === id || !byId.has(dependency)))) {
      throw new Error('検証の先行条件が不正です: ' + id);
    }
    for (const requirement of rule.requires) {
      if (!requirement || !byId.has(requirement.id) || seen.has(requirement.id)
          || (requirement.complete === true) === text(requirement.evidence)) throw new Error('先行条件が不正です: ' + id);
      seen.add(requirement.id);
    }
  }
  const visiting = new Set(), visited = new Set();
  function visit(id) {
    if (visiting.has(id)) throw new Error('先行条件が循環しています: ' + id);
    if (visited.has(id)) return;
    visiting.add(id);
    for (const dependency of rules[id]?.requires ?? []) visit(dependency.id);
    visiting.delete(id);
    visited.add(id);
  }
  for (const id of Object.keys(rules)) visit(id);
  return byId;
}

function explain(id, byId, rules, running, verifying = []) {
  const item = byId.get(id), rule = rules[id];
  if (!item) throw new Error('未知の計画IDです: ' + id);
  const reasons = [];
  const integrationRisks = [];
  if (!states.has(item.state)) reasons.push('状態: ' + item.state);
  if (rule?.decisionRequired) reasons.push('明示判断待ち');
  for (const requirement of rule?.requires ?? []) {
    const prior = byId.get(requirement.id);
    const satisfied = requirement.complete === true ? prior.state === '完了'
      : prior.state !== '対象外' && prior.evidence.includes(requirement.evidence);
    if (!satisfied) reasons.push('先行条件: ' + requirement.id + (requirement.complete ? ' の完了' : ' の成果 ' + requirement.evidence));
  }
  for (const active of running) {
    if (active === id) { reasons.push('実行中: ' + active); continue; }
    const other = rules[active];
    const shared = rule?.resources.filter((resource) => other?.resources.some((candidate) => resourcesOverlap(resource, candidate))) ?? [];
    const scopes = shared.filter(isChangeScope);
    const exclusive = shared.filter((resource) => !isChangeScope(resource));
    if (scopes.length) integrationRisks.push({ with: active, resources: scopes });
    if (exclusive.length) reasons.push('実行資源が競合: ' + active + ' (' + exclusive.join('、') + ')');
    if (rule?.serialReason || other?.serialReason) reasons.push('直列化: ' + active + ' (' + (rule?.serialReason ?? other.serialReason) + ')');
  }
  const verificationPending = (rule?.verificationAfter ?? []).filter((dependency) => byId.get(dependency).state !== '完了');
  const verificationConflicts = [];
  const requested = rule?.verificationResources ?? rule?.resources.filter((resource) => !isChangeScope(resource)) ?? [];
  for (const active of new Set([...running, ...verifying])) {
    if (active === id) continue;
    const other = rules[active];
    const held = other?.resources.filter((resource) => !isChangeScope(resource)) ?? [];
    const occupied = verifying.includes(active) ? [...held, ...(other?.verificationResources ?? [])] : held;
    const shared = requested.filter((resource) => occupied.includes(resource));
    if (shared.length) verificationConflicts.push({ with: active, resources: shared });
  }
  return { id, available: reasons.length === 0 && Boolean(rule), reasons, ...(rule ?? {}), integrationRisks, verificationPending, verificationConflicts };
}

function validateRunning(running, byId) {
  if (!Array.isArray(running) || new Set(running).size !== running.length
      || running.some((id) => !byId.has(id))) throw new Error('実行中IDが不正です。');
}

export function explainWork(items, rules, id, { running = [], verifying = [] } = {}) {
  const byId = validate(items, rules);
  validateRunning(running, byId);
  validateRunning(verifying, byId);
  return explain(id, byId, rules, running, verifying);
}

export function selectAvailableWork(items, rules, limit, { running = [], verifying = [] } = {}) {
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > 50) throw new TypeError('件数は1〜50を指定してください。');
  const byId = validate(items, rules);
  validateRunning(running, byId);
  validateRunning(verifying, byId);
  return items.filter((item) => explain(item.id, byId, rules, running, verifying).available)
    .sort((a, b) => rules[a.id].priority - rules[b.id].priority || items.indexOf(a) - items.indexOf(b))
    .slice(0, limit);
}
