import { win32, posix } from 'node:path';
import process from 'node:process';
import { createKoboldCppBackendLifecycle } from '../application/koboldcpp-backend-lifecycle.js';
import { createKoboldCppProcessApplication } from '../application/koboldcpp-process-application.js';
import { createKoboldCppProcessPort } from '../platform/koboldcpp-process-port.js';

// Explicitly configured installations are never downloaded or repaired by this runtime.
export function createKoboldCppConfiguredBackendRuntime({ inspectInstallation, getSettings, getModelDirectory,
  authorize, writeLog, processPort = createKoboldCppProcessPort(),
  pathApi = process.platform === 'win32' ? win32 : posix } = {}) {
  if (![inspectInstallation, getSettings, getModelDirectory, authorize, writeLog,
    processPort?.ensurePortAvailable, processPort?.startProcess, processPort?.waitUntilReady,
    processPort?.stopProcess, pathApi?.isAbsolute].every(port => typeof port === 'function')) {
    throw new TypeError('Configured backend ports are required.');
  }
  const inspect = async () => {
    const installation = await inspectInstallation();
    if (!installation) return null;
    if (typeof installation.executablePath !== 'string' || !pathApi.isAbsolute(installation.executablePath)) {
      throw new TypeError('Configured executable must have an absolute path.');
    }
    return installation;
  };
  const processApplication = createKoboldCppProcessApplication({ getInstallation: inspect, getSettings,
    getModelDirectory, writeLog, pathApi, ensurePortAvailable: processPort.ensurePortAvailable,
    startProcess: processPort.startProcess, waitUntilReady: processPort.waitUntilReady, stopProcess: processPort.stopProcess });
  return createKoboldCppBackendLifecycle({ processApplication, inspectInstallation: inspect, authorize, mode: 'configured' });
}
