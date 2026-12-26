import { createBackendLifecycleApplication } from '../application/backend-lifecycle-application.js';
import { createComfyUiProcessPort } from '../platform/comfyui-process-port.js';
import { createComfyUiWorkspace } from '../platform/comfyui-workspace.js';

export function createComfyUiRuntime({ installer, workspace, authorize, processPorts = {} } = {}) {
  if (typeof installer?.inspect !== 'function' || typeof authorize !== 'function') throw new TypeError('ComfyUI runtime ports are required.');
  const port = createComfyUiProcessPort({ ...processPorts,
    inspectInstallation: options => installer.inspect('comfyui-nvidia', options),
    prepareWorkspace: createComfyUiWorkspace(workspace) });
  const lifecycle = createBackendLifecycleApplication({ authorize, timeoutMs: 180000, entries: [{
    descriptor: { id: 'comfyui-nvidia', mode: 'managed', capabilities: ['image'], version: null, storageRef: 'comfyui-nvidia' }, port
  }] });
  return Object.freeze({
    lifecycle,
    async ensure({ signal } = {}) {
      signal?.throwIfAborted();
      await lifecycle.start('comfyui-nvidia');
      signal?.throwIfAborted();
      const connection = port.getConnection();
      if (!connection || !await port.verifyConnection(connection, { signal })) throw new Error('ComfyUI listener is unavailable.');
      return connection;
    },
    verifyConnection: connection => port.verifyConnection(connection)
  });
}
