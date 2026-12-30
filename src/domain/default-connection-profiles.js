export function includeMissingBackendProfiles(settings, defaultConnectionProfiles) {
  if (!Array.isArray(settings.connection_profiles)) return settings;
  const profiles = structuredClone(settings.connection_profiles);
  for (const defaults of defaultConnectionProfiles) {
    if (profiles.some(profile => profile.id === defaults.id)) continue;
    if (profiles.length >= 64) break;
    let id = defaults.id;
    for (let suffix = 2; profiles.some(profile => profile.id === id); suffix++) id = defaults.id + '-' + suffix;
    profiles.push({ ...structuredClone(defaults), id });
  }
  return { ...settings, connection_profiles: profiles };
}

export function resolveProfileBackend(profile) {
  if (!['unconfigured', 'llama-cpp', 'koboldcpp', 'external'].includes(profile?.local_backend)) {
    throw new TypeError('Model profile backend is required.');
  }
  return profile.local_backend;
}

export function resolveLocalBackend(profile) {
  const backend = resolveProfileBackend(profile);
  return ['koboldcpp', 'llama-cpp'].includes(backend) ? backend : null;
}

export function resolveEmbeddingProfile(profiles, activeId) {
  const active = profiles.find(profile => profile.id === activeId);
  if (active?.local_backend !== 'unconfigured' && active?.embedding_model_id) return active;
  return null;
}
