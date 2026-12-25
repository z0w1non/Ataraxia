import { createBackendLifecycleApplication } from './backend-lifecycle-application.js';

// 既存サービスが起動取消、準備確認、子プロセス所有権を管理する。
// 互換入口は既存の信頼済み呼出元だけに接続し、新しい起動経路を公開しない。
export function createKoboldCppBackendLifecycle({ processApplication, inspectInstallation, inspectInstallationState, authorize, mode = 'managed' } = {}) {
  if (!['managed', 'configured'].includes(mode) || typeof inspectInstallation !== 'function'
      || (inspectInstallationState !== undefined && typeof inspectInstallationState !== 'function')
      || ['getStatus', 'start', 'stop'].some((name) => typeof processApplication?.[name] !== 'function')) {
    throw new TypeError('KoboldCpp process service and installation inspection are required.');
  }
  const service = {
    getStatus: () => processApplication.getStatus(),
    inspect: async (_descriptor, { signal } = {}) => {
      signal?.throwIfAborted();
      const state = inspectInstallationState ? await inspectInstallationState({ signal }) : null;
      const installation = state ? state.installation : await inspectInstallation();
      if (installation && processApplication.getStatus().state === 'running') {
        if (typeof processApplication.inspectRunning !== 'function') throw new Error('Backend inspection is unavailable.');
        await processApplication.inspectRunning({ signal });
      }
      signal?.throwIfAborted();
      return { condition: state?.condition ?? (installation ? 'available' : 'uninstalled'),
        version: typeof installation?.releaseTag === 'string' ? installation.releaseTag : null,
        storageRef: mode === 'configured' ? 'koboldcpp-configured-installation' : 'koboldcpp-installation' };
    },
    start: () => processApplication.start(),
    stop: () => processApplication.stop(),
  };
  const id = 'koboldcpp';
  const lifecycle = createBackendLifecycleApplication({ authorize, entries: [{
    descriptor: { id, mode, capabilities: ['text'], version: null,
      storageRef: mode === 'configured' ? 'koboldcpp-configured-installation' : 'koboldcpp-installation' },
    service,
  }] });
  return Object.freeze({
    getStatus: service.getStatus,
    getOwnedEndpoint: () => processApplication.getOwnedEndpoint?.() ?? null,
    beginGeneration: () => lifecycle.beginGeneration(id),
    start: () => lifecycle.start(id),
    stop: () => lifecycle.stop(id),
    restart: () => lifecycle.restart(id),
    recover: () => lifecycle.recover(id),
    getLifecycleStatus: () => lifecycle.status(id),
    inspect: () => lifecycle.inspect(id),
  });
}
