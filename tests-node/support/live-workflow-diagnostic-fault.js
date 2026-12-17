// 実モデル評価の証拠保存を検証するための、明示的な一回の障害注入。
export function createDiagnosticCompletionPort(send, failRole = '', onFault = () => {}) {
  if (failRole && failRole !== 'verifier') throw new RangeError('Unsupported diagnostic role.');
  let injected = false;
  return async (...args) => {
    const name = args[1]?.response_format?.json_schema?.name;
    if (!injected && failRole === 'verifier' && name === 'verifier_response') {
      injected = true;
      await onFault();
      throw Object.assign(new Error('Diagnostic verifier failure.'), { code: 'DIAGNOSTIC_INJECTED_FAILURE' });
    }
    return send(...args);
  };
}
