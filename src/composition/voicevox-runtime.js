import { createBackendLifecycleApplication } from '../application/backend-lifecycle-application.js';
import { createVoicevoxProcessPort } from '../platform/voicevox-process-port.js';

export function createManagedVoicevoxRuntime({ installer, processPorts = {} } = {}) {
  if (typeof installer?.inspect !== 'function') throw new TypeError('VOICEVOX installer is required.');
  const port = createVoicevoxProcessPort({ ...processPorts, inspectInstallation: options => installer.inspect('voicevox-cpu', options) });
  const lifecycle = createBackendLifecycleApplication({ authorize: async () => true, timeoutMs: 180000, entries: [{
    descriptor: { id: 'voicevox-cpu', mode: 'managed', capabilities: ['speech'], version: null, storageRef: 'voicevox-cpu' }, port
  }] });
  return Object.freeze({
    async origin({ signal } = {}) {
      signal?.throwIfAborted();
      await lifecycle.start('voicevox-cpu');
      signal?.throwIfAborted();
      const connection = port.getConnection();
      if (!connection || !await port.verifyConnection(connection, { signal })) throw new Error('VOICEVOX listener is unavailable.');
      return 'http://127.0.0.1:' + connection.port;
    },
    close: () => lifecycle.stop('voicevox-cpu')
  });
}

// 呼び出しごとに所有する待受先を確認してから既存の HTTP ポートへ渡す。
export function createManagedVoicevoxPort(runtime, createHttpPort) {
  if (typeof runtime?.origin !== 'function' || typeof createHttpPort !== 'function') throw new TypeError('VOICEVOX ports are required.');
  return async (...args) => {
    const options = args.at(-1);
    const origin = await runtime.origin({ signal: options?.signal });
    return createHttpPort({ origin })(...args);
  };
}
