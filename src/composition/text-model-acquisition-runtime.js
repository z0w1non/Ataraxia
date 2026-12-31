import { freemem } from 'node:os';
import { randomUUID } from 'node:crypto';
import { createTextModelAcquisition } from '../application/text-model-acquisition.js';
import { curatedTextModels } from '../domain/curated-text-models.js';
import { createHuggingFaceTextModelMetadata } from '../platform/huggingface-text-model-metadata.js';
import { createDefaultModelDownloadPort } from '../platform/default-model-download.js';
import { prepareResumableTextModelStage, isInstalledTextModel } from '../platform/resumable-text-model-stage.js';
import { checkTextModelStorageCapacity } from '../platform/text-model-storage-capacity.js';

export function createTextModelAcquisitionRuntime({ getDirectory, readGpuInventory, recovery, onRecoveredInstalled }) {
  return createTextModelAcquisition({ getDirectory, createId: randomUUID, catalog: curatedTextModels,
    recovery, onRecoveredInstalled,
    isInstalled: isInstalledTextModel,
    inspect: createHuggingFaceTextModelMetadata(), download: createDefaultModelDownloadPort({ prepareStage: prepareResumableTextModelStage }),
    checkSpace: checkTextModelStorageCapacity,
    async observeResources() {
      let devices = [];
      try { devices = (await readGpuInventory()).devices ?? []; } catch { /* 未検出として扱う。 */ }
      const best = devices.filter(device => Number.isSafeInteger(device.free_bytes))
        .sort((a, b) => b.free_bytes - a.free_bytes)[0];
      const name = best?.name ?? devices[0]?.name ?? '';
      const familyOf = value => {
        const match = /RTX\s*([2345])\d{3}/iu.exec(value ?? '');
        return match ? 'RTX ' + match[1] + '0' : 'unknown';
      };
      const gpus = [...new Set(devices.map(device => familyOf(device.name)))].filter(family => family !== 'unknown')
        .map(family => ({ family, freeVram: Math.max(...devices.filter(device => familyOf(device.name) === family
          && Number.isSafeInteger(device.free_bytes)).map(device => device.free_bytes), -1) }));
      return { freeVram: best?.free_bytes ?? null, freeRam: freemem(),
        gpuFamily: familyOf(name), gpus: gpus.map(gpu => ({ ...gpu, freeVram: gpu.freeVram < 0 ? null : gpu.freeVram })) };
    },
  });
}
