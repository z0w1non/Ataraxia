import { validateCommandPolicy } from '../domain/command-policy.js';

export function createCommandPolicyApplication({ settings, saveSettings } = {}) {
  if (!settings || typeof settings !== 'object' || Array.isArray(settings)
      || typeof saveSettings !== 'function') {
    throw new TypeError('Command policy application requires current settings and a save port.');
  }
  const currentSettings = settings;
  validateCommandPolicy(currentSettings);

  function getAllowedCommands() {
    return structuredClone(currentSettings.allowed_commands);
  }

  async function updateAllowedCommands(rules) {
    const candidate = validateCommandPolicy({ ...currentSettings, allowed_commands: structuredClone(rules) });
    await saveSettings(candidate);
    currentSettings.allowed_commands = structuredClone(candidate.allowed_commands);
    return { allowed_commands: getAllowedCommands() };
  }

  return Object.freeze({ getAllowedCommands, updateAllowedCommands });
}
