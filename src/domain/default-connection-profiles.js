export function includeMissingBackendProfiles(settings, defaultConnectionProfiles) {
  if (!Array.isArray(settings.connection_profiles)) return settings;
  const profiles = structuredClone(settings.connection_profiles);
  for (const defaults of defaultConnectionProfiles) {
    if (profiles.some(profile => resolveLocalBackend(profile) === resolveLocalBackend(defaults))) continue;
    if (profiles.length >= 64) break;
    let id = defaults.id;
    for (let suffix = 2; profiles.some(profile => profile.id === id); suffix++) id = defaults.id + '-' + suffix;
    profiles.push({ ...structuredClone(defaults), id });
  }
  return { ...settings, connection_profiles: profiles };
}

// 種別を持たない旧プロファイルだけ従来の契約から移行する。
export function resolveProfileBackend(profile) {
  if (profile?.local_backend !== undefined) return profile.local_backend;
  if (profile?.protocol === 'koboldcpp') return 'koboldcpp';
  if (profile?.protocol === 'openai-chat-completions' && profile.token_count_request_format === 'llama-cpp') return 'llama-cpp';
  return 'external';
}

export function resolveLocalBackend(profile) {
  const backend = resolveProfileBackend(profile);
  return ['koboldcpp', 'llama-cpp'].includes(backend) ? backend : null;
}
