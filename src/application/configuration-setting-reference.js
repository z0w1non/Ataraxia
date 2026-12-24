import { searchConfigurationSettingReferences } from '../domain/configuration-setting-reference.js';

export function createConfigurationSettingReferenceApplication({ getCatalog, getCurrent, getDefaults } = {}) {
  if ([getCatalog, getCurrent, getDefaults].some((port) => typeof port !== 'function')) {
    throw new TypeError('Configuration setting reference requires catalog and read ports.');
  }
  return Object.freeze({
    async search(query, limit) {
      if (typeof query !== 'string' || query.length > 512) {
        return searchConfigurationSettingReferences({ catalog: [], query, limit });
      }
      if (!query.trim()) return [];
      const catalog = await getCatalog();
      const preliminary = searchConfigurationSettingReferences({ catalog, query, limit });
      if (!preliminary.length) return [];
      const [current, defaults] = await Promise.all([getCurrent(), getDefaults()]);
      return searchConfigurationSettingReferences({ catalog, query, current, defaults, limit });
    },
  });
}
