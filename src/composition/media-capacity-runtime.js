import { createMediaCapacityApplication } from '../application/media-capacity-application.js';
import { createMediaCapacityExecutionApplication } from '../application/media-capacity-execution-application.js';
import { createNodeMediaCapacityAdapter } from '../platform/node-media-capacity-adapter.js';
import { createElectronMediaGpuInventory, createApprovedNvidiaCapacityQuery } from '../platform/electron-media-gpu-inventory.js';

// Query execution is optional and must be explicitly supplied through the approved runner.
export function createMediaCapacityObservation({ getGPUInfo, nvidiaQuery, queryNvidia, observationPorts = {} } = {}) {
  if (nvidiaQuery !== undefined && queryNvidia !== undefined) throw new TypeError('Specify one GPU query port.');
  if (nvidiaQuery !== undefined) queryNvidia = createApprovedNvidiaCapacityQuery(nvidiaQuery);
  const readGpuInventory = createElectronMediaGpuInventory({ getGPUInfo, queryNvidia });
  return createNodeMediaCapacityAdapter({ ...observationPorts, readGpuInventory });
}

export function createMediaCapacityRuntime(options = {}) {
  return createMediaCapacityApplication({
    observe: createMediaCapacityObservation(options)
  });
}

export function createMediaCapacityExecutionRuntime({ operations, ...options } = {}) {
  return createMediaCapacityExecutionApplication({
    checkCapacity: createMediaCapacityRuntime(options), operations
  });
}
