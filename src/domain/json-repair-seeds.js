import path from 'node:path';
import { readFileSync } from 'node:fs';

export function createJsonRepairSeed(kind, filePath, { repositoryRoot, now = () => new Date() } = {}) {
  const templates = {
    config: 'configs/config.example.json',
    kobold_settings: 'configs/koboldcpp-settings.json',
    harness: 'configs/agent-harness.json',
  };
  if (templates[kind]) {
    if (typeof repositoryRoot !== 'string' || !repositoryRoot) throw new TypeError('JSON repair template root is required.');
    return JSON.parse(readFileSync(path.join(repositoryRoot, templates[kind]), 'utf8'));
  }
  const seeds = {
    model_parameter_presets: { schema_version: 1, active_preset_id: '', presets: [], overrides: [] },
    agent_profiles: { schema_version: 1, profiles: [] },
    personal_memories: { schema_version: 1, entries: [] },
    project: { schema_version: 1, artifact_type: 'project', common_prompt: '' },
    conversation: { schema_version: 1, artifact_type: 'conversation', entries: [] },
    state: { cycle: 0, phase: 'Core', history: [], results: {} },
  };
  if (kind === 'session') {
    const id = path.basename(path.dirname(filePath));
    const instant = now();
    const timestamp = (instant instanceof Date ? instant : new Date(instant)).toISOString();
    return { schema_version: 1, artifact_type: 'session', id, title: id,
      title_generated: false, title_source: 'recovered', created_at: timestamp, updated_at: timestamp,
      task_file: `${id}.task.json`, pinned: false, archived: false, unread: false, tags: [], status: '', priority: '' };
  }
  if (kind === 'task') {
    const name = path.basename(filePath).replace(/\.task\.json$/iu, '');
    return { name, goal: '', context: '', constraints: [], working_directory: 'workspace',
      approved_command_ids: [], approved_command_policy_hashes: {}, roles: [],
      workflow: { terminal_state: 'Complete', waiting_state: 'AwaitUser', replan_state: 'ReplanCore',
        max_core_replans_per_query: 2, stages: [] } };
  }
  return seeds[kind] ? structuredClone(seeds[kind]) : {};
}
