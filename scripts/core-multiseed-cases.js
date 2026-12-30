import { createHash } from 'node:crypto';
import path from 'node:path';
import { isFinalAnswerRole } from '../src/domain/workflow-model.js';

export const sha256 = value => createHash('sha256').update(value).digest('hex');

// 評価専用のロール別温度を検証し、モデル内ロール設定として適用する。
export function parseEvaluationRoleTemperatures(text, roleIds) {
  if (text === undefined) return {};
  const value = JSON.parse(text);
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new TypeError('Invalid role temperatures.');
  for (const [role, temperature] of Object.entries(value)) {
    if (role === 'core' || !roleIds.includes(role) || !Number.isFinite(temperature) || temperature < 0 || temperature > 2) {
      throw new TypeError('Invalid role temperature: ' + role);
    }
  }
  return Object.fromEntries(Object.entries(value).sort(([a], [b]) => a.localeCompare(b)));
}

export function withEvaluationRoleTemperatures(profiles, modelId, temperatures) {
  if (!Object.keys(temperatures).length) return profiles;
  const next = structuredClone(profiles ?? {});
  next.models ??= {};
  const model = next.models[modelId] ??= {};
  model.roles ??= {};
  for (const [role, temperature] of Object.entries(temperatures)) {
    model.roles[role] = { ...model.roles[role], temperature };
  }
  return next;
}

// Core実行経路の相対依存をたどり、途中の変更も評価条件の変化として検出する。
export async function fingerprintCoreSources({ roots, readSource, collectSpecifiers }) {
  const pending = [...roots], hashes = new Map();
  while (pending.length) {
    const file = pending.pop();
    if (hashes.has(file)) continue;
    const source = Buffer.from(await readSource(file));
    hashes.set(file, sha256(source));
    for (const specifier of collectSpecifiers(source.toString('utf8'))) {
      const target = path.posix.normalize(path.posix.join(path.posix.dirname(file), specifier));
      if (!target.startsWith('src/') || !target.endsWith('.js')) throw new Error('Untracked Core source dependency.');
      pending.push(target);
    }
  }
  return sha256(JSON.stringify([...hashes].sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0)));
}

// 同一意図の言語違いも残し、意図と分割をまたいで選ぶ。
export function selectCoreCases(benchmark, suite = 'pilot') {
  if (!['probe', 'smoke', 'pilot', 'development', 'held_out', 'all'].includes(suite) || !Array.isArray(benchmark?.cases)) {
    throw new TypeError('Invalid Core evaluation suite.');
  }
  const cases = benchmark.cases.filter(item => suite === 'all'
    || (['probe', 'pilot', 'smoke'].includes(suite) ? item.split === 'development' : item.split === suite));
  if (suite === 'probe') return cases.slice(0, 1);
  if (suite !== 'pilot' && suite !== 'smoke') return cases;
  const seen = new Set();
  return cases.filter(item => {
    const key = [item.split, item.intent, item.language].join(':');
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export function scoreCoreRoles(expected, roles) {
  if (!Array.isArray(expected) || !Array.isArray(roles) || roles.some(role => typeof role !== 'string')) {
    return { exact: false, missing: null, unexpected: null };
  }
  const remaining = [...expected];
  let unexpected = 0;
  for (const role of roles) {
    const index = remaining.indexOf(role);
    if (index < 0) unexpected++;
    else remaining.splice(index, 1);
  }
  return { exact: roles.length === expected.length && roles.every((role, i) => role === expected[i]),
    missing: remaining.length, unexpected };
}

// 保存された段階の遷移をたどり、履歴や最終回答段階を除いて実際の作業列を得る。
export function getInstalledCoreRoles(task) {
  if (task?.workflow?.core_configured !== true || !Array.isArray(task.workflow.stages)) return null;
  const stages = new Map(task.workflow.stages.map(stage => [stage.id, stage]));
  if (stages.size !== task.workflow.stages.length) return null;
  let stage = stages.get('Core');
  if (stage?.role !== 'core') return null;
  const seen = new Set(['Core']);
  const roles = [];
  while (stage) {
    stage = stages.get(stage.default_next);
    if (!stage || seen.has(stage.id)) return null;
    seen.add(stage.id);
    if (isFinalAnswerRole(stage.role)) return stage.default_next === task.workflow.terminal_state ? roles : null;
    if (typeof stage.role !== 'string') return null;
    roles.push(stage.role);
  }
  return null;
}

// 欠測・起動失敗を成功に数えず、同一モデル・依頼の全シード一致を別集計する。
export function summarizeCoreTrials(rows, seeds) {
  if (!Array.isArray(seeds) || seeds.length < 2 || new Set(seeds).size !== seeds.length) throw new TypeError('Distinct seeds required.');
  const groups = new Map(), seen = new Set();
  for (const row of rows) {
    const key = [row.model_sha256, row.case_id].join(':');
    const trial = key + ':' + row.seed;
    if (!seeds.includes(row.seed) || seen.has(trial)) throw new TypeError('Invalid or duplicate Core trial.');
    seen.add(trial);
    const group = groups.get(key) ?? [];
    group.push(row);
    groups.set(key, group);
  }
  const values = [...groups.values()];
  return { groups: values.length, stable_exact: values.filter(group => group.length === seeds.length
    && group.every(row => row.installed?.exact === true)).length,
    trials: rows.length, installed_exact: rows.filter(row => row.installed?.exact === true).length,
    raw_exact: rows.filter(row => row.raw?.exact === true).length,
    not_installed: rows.filter(row => !row.installed).length,
    incomplete_groups: values.filter(group => group.length !== seeds.length).length };
}
