import { normalizeSessionPriority, normalizeSessionStatus } from './session-classification.js';
import { normalizeSessionTags } from './session-tags.js';

const object = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const idPattern = /^[A-Za-z0-9][A-Za-z0-9_.-]{0,127}$/u;
const commandIdPattern = /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/u;
const statuses = new Set(['running', 'complete', 'failed']);

function validSession(value, expectedId) {
  if (value.schema_version !== 1 || value.artifact_type !== 'session' || value.id !== expectedId
      || !/^session-[A-Za-z0-9][A-Za-z0-9_.-]{0,127}$/u.test(expectedId)
      || value.task_file !== `${expectedId}.task.json` || typeof value.title !== 'string'
      || typeof value.title_generated !== 'boolean' || typeof value.title_source !== 'string' || !value.title_source.trim()
      || typeof value.created_at !== 'string' || !Number.isFinite(Date.parse(value.created_at))
      || typeof value.updated_at !== 'string' || !Number.isFinite(Date.parse(value.updated_at))
      || typeof value.pinned !== 'boolean' || typeof value.archived !== 'boolean' || typeof value.unread !== 'boolean'
      || !Array.isArray(value.tags)) return false;
  try {
    normalizeSessionStatus(value.status ?? '');
    normalizeSessionPriority(value.priority ?? '');
    return JSON.stringify(normalizeSessionTags(value.tags)) === JSON.stringify(value.tags);
  } catch { return false; }
}

function validTask(value, expectedName) {
  if (value.name !== expectedName || typeof value.goal !== 'string' || typeof value.context !== 'string'
      || !Array.isArray(value.constraints) || value.constraints.some((entry) => typeof entry !== 'string')
      || typeof value.working_directory !== 'string' || !value.working_directory.trim()
      || !Array.isArray(value.roles) || !object(value.workflow) || !Array.isArray(value.workflow.stages)
      || typeof value.workflow.terminal_state !== 'string' || !value.workflow.terminal_state.trim()) return false;
  if (value.approved_command_ids !== undefined) {
    if (!Array.isArray(value.approved_command_ids) || value.approved_command_ids.length > 64
        || value.approved_command_ids.some((id) => typeof id !== 'string' || !commandIdPattern.test(id))
        || new Set(value.approved_command_ids).size !== value.approved_command_ids.length) return false;
  }
  if (value.approved_command_policy_hashes !== undefined) {
    if (!object(value.approved_command_policy_hashes)
        || Object.entries(value.approved_command_policy_hashes).some(([id, hash]) => !commandIdPattern.test(id)
          || typeof hash !== 'string' || !/^[a-f0-9]{64}$/iu.test(hash))) return false;
  }
  const stageIds = new Set();
  for (const stage of value.workflow.stages) {
    if (!object(stage) || typeof stage.id !== 'string' || !idPattern.test(stage.id) || stageIds.has(stage.id)
        || typeof stage.role !== 'string' || !idPattern.test(stage.role)) return false;
    stageIds.add(stage.id);
  }
  const roleIds = new Set();
  for (const role of value.roles) {
    if (!object(role) || typeof role.id !== 'string' || !idPattern.test(role.id) || roleIds.has(role.id)) return false;
    roleIds.add(role.id);
    if (Object.hasOwn(role, 'system_prompt') && typeof role.system_prompt !== 'string') return false;
    if (Object.hasOwn(role, 'output_schema') && !object(role.output_schema)) return false;
  }
  return true;
}

function validState(value) {
  if (!Number.isSafeInteger(value.cycle) || value.cycle < 0 || typeof value.phase !== 'string' || !value.phase.trim()
      || !Array.isArray(value.history) || !object(value.results)) return false;
  return value.history.every((entry) => object(entry) && typeof entry.timestamp === 'string'
    && Number.isFinite(Date.parse(entry.timestamp)) && Number.isSafeInteger(entry.cycle) && entry.cycle >= 0
    && typeof entry.phase === 'string' && !!entry.phase.trim() && typeof entry.role === 'string' && !!entry.role.trim()
    && statuses.has(entry.status) && (!Object.hasOwn(entry, 'result') || entry.result === null || object(entry.result))
    && (!Object.hasOwn(entry, 'files_changed') || Array.isArray(entry.files_changed))
    && (!Object.hasOwn(entry, 'commands_run') || Array.isArray(entry.commands_run))
    && (!Object.hasOwn(entry, 'error_code') || typeof entry.error_code === 'string'));
}

function validPresets(value, validateParameters) {
  if (value.schema_version !== 1 || typeof value.active_preset_id !== 'string'
      || !Array.isArray(value.presets) || value.presets.length > 256
      || !Array.isArray(value.overrides) || value.overrides.length > 256 || typeof validateParameters !== 'function') return false;
  const ids = new Set(); const names = new Set();
  for (const preset of value.presets) {
    if (!object(preset) || typeof preset.id !== 'string' || !idPattern.test(preset.id)
        || typeof preset.name !== 'string' || !preset.name.trim() || preset.name.length > 64
        || !object(preset.request_parameters) || ids.has(preset.id.toLocaleLowerCase('en-US'))
        || names.has(preset.name.trim().toLocaleLowerCase('en-US'))) return false;
    try { validateParameters(preset.request_parameters); } catch { return false; }
    ids.add(preset.id.toLocaleLowerCase('en-US')); names.add(preset.name.trim().toLocaleLowerCase('en-US'));
  }
  const overrideIds = new Set();
  for (const override of value.overrides) {
    if (!object(override) || typeof override.id !== 'string' || !idPattern.test(override.id)
        || overrideIds.has(override.id.toLocaleLowerCase('en-US'))
        || (override.name !== undefined && (typeof override.name !== 'string' || !override.name.trim() || override.name.length > 64))
        || (override.request_parameters !== undefined && !object(override.request_parameters))) return false;
    if (override.request_parameters) {
      try { validateParameters(override.request_parameters); } catch { return false; }
    }
    overrideIds.add(override.id.toLocaleLowerCase('en-US'));
  }
  return true;
}

export function validateJsonRepairRecord(kind, value, { expectedSessionId, expectedTaskName } = {}, { validateParameters } = {}) {
  if (!object(value)) return false;
  if (kind === 'session') return validSession(value, expectedSessionId);
  if (kind === 'task') return validTask(value, expectedTaskName);
  if (kind === 'state') return validState(value);
  if (kind === 'model_parameter_presets') return validPresets(value, validateParameters);
  if (kind === 'project') return value.schema_version === 1 && value.artifact_type === 'project'
    && (!Object.hasOwn(value, 'common_prompt') || typeof value.common_prompt === 'string')
    && (!Object.hasOwn(value, 'core_workflow_enabled') || typeof value.core_workflow_enabled === 'boolean')
    && (!Object.hasOwn(value, 'streaming_enabled') || typeof value.streaming_enabled === 'boolean');
  return false;
}
