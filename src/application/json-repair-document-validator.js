import { validateAgentProfileCatalog } from '../domain/agent-profile.js';
import { validateConversation } from '../domain/conversation-model.js';
import { validateJsonRepairSettingsDocument } from '../domain/json-repair-document.js';
import { validateJsonRepairRecord } from '../domain/json-repair-records.js';
import { validatePersonalMemoryCatalog } from '../domain/personal-memory.js';
import { validateCommandPolicy } from '../domain/command-policy.js';
import { createJsonRepairSeed } from '../domain/json-repair-seeds.js';

const object = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);

export function createJsonRepairDocumentValidator({ templateSeeds, validateParameters, pathApi } = {}) {
  if (!templateSeeds || typeof templateSeeds !== 'object' || typeof validateParameters !== 'function'
      || typeof pathApi?.basename !== 'function' || typeof pathApi?.dirname !== 'function') {
    throw new TypeError('JSON repair document validation requires template, model parameter, and path adapters.');
  }

  return function validateRepairDocument(kind, value, filePath = '') {
    if (!object(value)) return false;
    try {
      if (kind === 'conversation') return validateConversation(value) !== false;
      if (kind === 'agent_profiles') return validateAgentProfileCatalog(value) !== false;
      if (kind === 'personal_memories') return validatePersonalMemoryCatalog(value) !== false;
      if (kind === 'harness') { validateCommandPolicy(value); return true; }
      if (['model_parameter_presets', 'task', 'session', 'state', 'project'].includes(kind)) {
        const recordIdentity = kind === 'session'
          ? { expectedSessionId: pathApi.basename(pathApi.dirname(filePath)) }
          : kind === 'task'
            ? { expectedTaskName: pathApi.basename(filePath).replace(/\.task\.json$/iu, '') }
            : {};
        return validateJsonRepairRecord(kind, value, recordIdentity, { validateParameters });
      }
      if (kind === 'config' || kind === 'kobold_settings') {
        const seed = createJsonRepairSeed(kind, { templateSeed: templateSeeds[kind] });
        return validateJsonRepairSettingsDocument(kind, value, seed, { validateParameters });
      }
      return false;
    } catch { return false; }
  };
}
