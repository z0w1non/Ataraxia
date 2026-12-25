import { createBackendLifecycleApplication } from '../application/backend-lifecycle-application.js';
import { createKoboldCppExternalBackendPort } from '../platform/koboldcpp-external-backend-port.js';

// 明示構成された接続だけを登録する。プロセス制御は公開しない。
export function createKoboldCppExternalBackendRuntime({ id, mode, endpoint, authorize, fetchImpl,
  timeoutMs, maxResponseBytes } = {}) {
  const port = createKoboldCppExternalBackendPort({ mode, endpoint, fetchImpl, timeoutMs, maxResponseBytes });
  const lifecycle = createBackendLifecycleApplication({ authorize, entries: [{
    descriptor: { id, mode, capabilities: ['text'], version: null, storageRef: null }, port,
  }] });
  return Object.freeze({
    status: () => lifecycle.status(id),
    inspect: () => lifecycle.inspect(id),
    connect: options => lifecycle.connect(id, options),
    disconnect: () => lifecycle.disconnect(id),
    beginGeneration: () => lifecycle.beginGeneration(id),
  });
}
