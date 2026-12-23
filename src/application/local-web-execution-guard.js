const denied = () => Object.assign(new Error('Web実行ではファイル変更とコマンドを許可していません。'),
  { code: 'LOCAL_WEB_OPERATION_FORBIDDEN' });

export function checkLocalWebModel(config) {
  let address;
  try { address = new URL(config?.api_server); } catch { throw denied(); }
  if (address.protocol !== 'http:' || address.hostname !== '127.0.0.1'
      || address.username || address.password || address.search || address.hash || address.pathname !== '/') throw denied();
}

// Webからの依頼には変更・コマンドの承認経路がないため、実行直前まで拒否を維持する。
export function createLocalWebExecutionGuard({ validateStageResult }) {
  if (typeof validateStageResult !== 'function') throw new TypeError('検証Portが必要です。');
  return Object.freeze({
    validateStageResult: async (input) => {
      if (!Array.isArray(input?.result?.file_changes) || !Array.isArray(input.result.commands)
          || input.result.file_changes.length || input.result.commands.length) throw denied();
      return validateStageResult(input);
    },
    commitStageResult: async ({ validation, signal } = {}) => {
      signal?.throwIfAborted();
      if (!Array.isArray(validation?.plan) || validation.plan.length
          || !Array.isArray(validation.commands) || validation.commands.length) throw denied();
      return { files_changed: [], file_operations: [], commands_run: [] };
    },
  });
}
