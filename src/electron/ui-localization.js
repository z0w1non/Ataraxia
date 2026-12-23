export function resolveUiTranslationKeys(locale, keys) {
  return keys.map((key) => {
    const value = locale?.[key];
    if (typeof value !== 'string' || !value.trim()) throw new TypeError(`Missing UI translation: ${key}`);
    return value;
  });
}

export function resolveUiLiteralTranslations(language, translations, keys) {
  if (!['ja', 'en'].includes(language)) throw new TypeError('Unsupported UI language.');
  const values = language === 'ja' ? keys : resolveUiTranslationKeys(translations, keys);
  return Object.fromEntries(keys.map((key, index) => [key, values[index]]));
}

export function formatUiTranslation(locale, key, ...arguments_) {
  const [template] = resolveUiTranslationKeys(locale, [key]);
  return template.replace(/\{(\d+)\}/gu, (_, index) => {
    if (arguments_[Number(index)] === undefined) throw new TypeError(`Missing UI argument: ${key} / ${index}`);
    return String(arguments_[Number(index)]);
  });
}

export function createLocaleTextTranslator(sourceLocale, targetLocale, literalTranslations = {}) {
  if (!sourceLocale || typeof sourceLocale !== 'object' || Array.isArray(sourceLocale)
      || !targetLocale || typeof targetLocale !== 'object' || Array.isArray(targetLocale)) {
    throw new TypeError('UI localization requires source and target dictionaries.');
  }
  const candidates = new Map();
  for (const [key, source] of Object.entries(sourceLocale)) {
    const target = targetLocale[key];
    if (typeof source !== 'string' || !source.trim() || typeof target !== 'string' || !target.trim()) continue;
    const translations = candidates.get(source.trim()) ?? new Set();
    translations.add(target.trim());
    candidates.set(source.trim(), translations);
  }
  const translations = new Map([...candidates]
    .filter(([, values]) => values.size === 1)
    .map(([source, values]) => [source, values.values().next().value]));
  for (const [source, target] of Object.entries(literalTranslations)) {
    if (typeof source === 'string' && source.trim() && typeof target === 'string' && target.trim()) {
      translations.set(source.trim(), target.trim());
    }
  }
  return (value) => {
    if (typeof value !== 'string' || !value.trim()) return value;
    const replacement = translations.get(value.trim());
    if (!replacement) return value;
    const leading = value.match(/^\s*/u)?.[0] ?? '';
    const trailing = value.match(/\s*$/u)?.[0] ?? '';
    return `${leading}${replacement}${trailing}`;
  };
}

export function createLocalizedTemplateTag(translate) {
  if (typeof translate !== 'function') throw new TypeError('UI template localization requires a translation function.');
  return (parts, ...values) => {
    if (!Array.isArray(parts) || !Array.isArray(parts.raw) || parts.length !== values.length + 1) {
      throw new TypeError('UI template localization requires a template literal.');
    }
    let source = parts[0];
    for (let index = 0; index < values.length; index += 1) source += `{${index}}${parts[index + 1]}`;
    const localized = translate(source);
    return localized.replace(/\{(\d+)\}/gu, (placeholder, index) => {
      const value = values[Number(index)];
      return value === undefined ? placeholder : String(value);
    });
  };
}

export function localizeStaticDocument(document, language, sourceLocale, targetLocale, literalTranslations = {}) {
  if (!document?.documentElement || !document.body || !['ja', 'en'].includes(language)) {
    throw new TypeError('UI localization requires a document and supported language.');
  }
  document.documentElement.lang = language;
  const translate = createLocaleTextTranslator(sourceLocale, targetLocale, literalTranslations);
  // キーを指定したテキスト専用要素は、同じ原文を持つ別の文言と区別する。
  for (const element of document.querySelectorAll('[data-i18n]')) {
    const key = element.dataset.i18n;
    const value = targetLocale[key];
    if (typeof value !== 'string' || !value.trim()) throw new TypeError(`Missing UI translation: ${key}`);
    element.textContent = value;
  }
  if (language !== 'ja') {
    const walker = document.createTreeWalker(document.body, 4);
    let node = walker.nextNode();
    while (node) {
      node.data = translate(node.data);
      node = walker.nextNode();
    }
    for (const element of document.querySelectorAll('[placeholder], [title], [data-tooltip], [aria-label]')) {
      for (const attribute of ['placeholder', 'title', 'data-tooltip', 'aria-label']) {
        if (element.hasAttribute(attribute)) element.setAttribute(attribute, translate(element.getAttribute(attribute)));
      }
    }
  }
  return Object.freeze({ language, translate });
}
