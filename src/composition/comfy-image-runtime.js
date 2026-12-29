import { randomUUID } from 'node:crypto';
import { createComfyImageGeneration } from '../application/comfy-image-generation.js';
import { createMediaCapacityGate } from '../application/managed-asset-installation.js';
import { createComfyImageHttpPort } from '../platform/comfy-image-http-port.js';
import { validateGeneratedPng } from '../platform/validate-generated-png.js';

// 接続は所有バックエンドの照合を通し、生成直前の容量判定を共有する。
export function createComfyImageRuntime({ resolveModel, planCapacity, checkCapacity, backendConnection, artifacts, fetchImpl, createId = randomUUID, authorizeOrigin } = {}) {
  return createComfyImageGeneration({ resolveModel, planCapacity, artifacts, createId, authorizeOrigin,
    validateImage: validateGeneratedPng, executePhase: createMediaCapacityGate({ checkCapacity }),
    backend: createComfyImageHttpPort({ ...backendConnection, fetchImpl }) });
}
