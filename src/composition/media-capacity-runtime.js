import { createMediaCapacityApplication } from '../application/media-capacity-application.js';
import { createNodeMediaCapacityAdapter } from '../platform/node-media-capacity-adapter.js';
import { createElectronMediaGpuInventory, createApprovedNvidiaCapacityQuery } from '../platform/electron-media-gpu-inventory.js';

// Query execution is optional and must be explicitly supplied through the approved runner.
export function createMediaCapacityRuntime({ getGPUInfo, nvidiaQuery, observationPorts = {} } = {}) {
  const queryNvidia = nvidiaQuery === undefined ? undefined : createApprovedNvidiaCapacityQuery(nvidiaQuery);
  const readGpuInventory = createElectronMediaGpuInventory({ getGPUInfo, queryNvidia });
  return createMediaCapacityApplication({
    observe: createNodeMediaCapacityAdapter({ ...observationPorts, readGpuInventory })
  });
}
