import { readFileSync } from 'node:fs';
export { formatUiTranslation } from '../../src/electron/ui-localization.js';

export const localeData = {
  targetLocale: JSON.parse(readFileSync(new URL('../../locales/en.json', import.meta.url), 'utf8').replace(/^\uFEFF/u, '')),
};
