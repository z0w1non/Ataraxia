import { mergeApplicationConfig } from './configuration-settings.js';

function isRecord(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function mergeRecords(base, override) {
  const result = structuredClone(base);
  for (const [key, value] of Object.entries(override)) {
    result[key] = isRecord(value) && isRecord(result[key])
      ? mergeRecords(result[key], value) : structuredClone(value);
  }
  return result;
}

export function migrateKoboldCppConfig({ defaults, savedConfiguration = {}, legacySettings } = {}) {
  if (!isRecord(defaults) || !isRecord(defaults.koboldcpp) || !isRecord(savedConfiguration)) {
    throw new TypeError('KoboldCpp configuration migration requires application defaults and saved configuration.');
  }
  const hasIntegratedSettings = Object.hasOwn(savedConfiguration, 'koboldcpp')
    && isRecord(savedConfiguration.koboldcpp);
  const importedLegacySettings = !hasIntegratedSettings && isRecord(legacySettings);
  const sourceSettings = hasIntegratedSettings ? savedConfiguration.koboldcpp
    : importedLegacySettings ? legacySettings : {};
  const hasLegacyPresetData = Object.hasOwn(sourceSettings, 'parameter_presets')
    || Object.hasOwn(sourceSettings, 'active_parameter_preset_id');
  const legacyModelParameterPresetData = hasLegacyPresetData
    ? { presets: Object.hasOwn(sourceSettings, 'parameter_presets')
      ? structuredClone(sourceSettings.parameter_presets) : [],
    ...(typeof sourceSettings.active_parameter_preset_id === 'string'
      ? { active_preset_id: sourceSettings.active_parameter_preset_id } : {}) }
    : null;
  const integratedSettings = structuredClone(sourceSettings);
  delete integratedSettings.parameter_presets;
  delete integratedSettings.active_parameter_preset_id;
  const configuration = mergeApplicationConfig(defaults, savedConfiguration);
  configuration.koboldcpp = mergeRecords(defaults.koboldcpp, integratedSettings);
  const hasLegacyPath = Object.hasOwn(savedConfiguration, 'koboldcpp_settings_path');
  const hasLegacyPresentationSettings = ['gui_theme', 'gui_font_scale', 'gui_conversation_width', 'gui_reduce_motion',
    'gui_auto_scroll', 'web_search', 'mcp_servers', 'openapi_servers'].some((key) => Object.hasOwn(savedConfiguration, key));
  const removedLegacyPath = typeof savedConfiguration.koboldcpp_settings_path === 'string'
    ? savedConfiguration.koboldcpp_settings_path : null;
  delete configuration.koboldcpp_settings_path;
  return Object.freeze({ configuration, importedLegacySettings, removedLegacyPath,
    legacyModelParameterPresetData,
    needsPersist: importedLegacySettings || hasLegacyPath || hasLegacyPresentationSettings || legacyModelParameterPresetData !== null });
}

