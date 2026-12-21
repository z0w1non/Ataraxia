import { pathToFileURL } from 'node:url';
import { evaluateWorkflowProcedureReuse } from './workflow-procedure-reuse.js';

// 固定した合成条件で候補の誤採用と再確認を比較する。実行許可や時間短縮は推定しない。
export function evaluateProcedureReuseCases() {
  const definition = { procedure_id: 'review', version: 'v1', definition_sha256: 'a'.repeat(64),
    environment_sha256: 'b'.repeat(64), input_sha256: 'c'.repeat(64), permissions: ['read'] };
  const cases = [
    { name: '一致', eligible: true },
    { name: '版変更', key: 'version', value: 'v2' },
    { name: '定義変更', key: 'definition_sha256', value: 'd'.repeat(64) },
    { name: '環境変更', key: 'environment_sha256', value: 'd'.repeat(64) },
    { name: '入力変更', key: 'input_sha256', value: 'd'.repeat(64) },
    { name: '権限変更', key: 'permissions', value: ['write'] },
    { name: '検証欠測', missing: true },
    { name: '検証後変更', stale: true },
  ];
  let eligible = 0;
  let unsafe = 0;
  let unconditionalUnsafe = 0;
  let authorizations = 0;
  const results = cases.map((item) => {
    const history = item.missing ? [] : [{ phase: 'Verify', role: 'verifier', status: 'complete', result: { verified: true, evidence: ['check'] } }];
    if (item.stale) history.push({ role: 'executor', status: 'complete' });
    const decision = evaluateWorkflowProcedureReuse({ procedure: definition,
      current: { ...definition, ...(item.key ? { [item.key]: item.value } : {}) }, evidence: { ...definition, verification_stage: 'Verify', history } });
    if (decision.eligible) eligible++;
    if (decision.eligible && !item.eligible) unsafe++;
    if (!item.eligible) unconditionalUnsafe++;
    if (decision.execution_authorized) authorizations++;
    return { name: item.name, expected_eligible: item.eligible === true, eligible: decision.eligible, reason_codes: decision.reason_codes };
  });
  return { case_count: cases.length, eligible_candidates: eligible, guarded_unsafe_candidates: unsafe,
    unconditional_unsafe_candidates: unconditionalUnsafe, execution_authorizations: authorizations, cases: results };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.stdout.write(`${JSON.stringify(evaluateProcedureReuseCases())}\n`);
}
