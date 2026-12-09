const INTERFACE_LOCALES = Object.freeze({ Japanese: 'ja', English: 'en' });

export function resolveInterfaceLocaleName(language) {
  const locale = INTERFACE_LOCALES[language];
  if (!locale) throw new TypeError('interface_language must be Japanese or English.');
  return locale;
}
