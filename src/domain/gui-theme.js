const paletteKeys = Object.freeze([
  'app_background', 'surface', 'panel', 'drawer', 'primary_text', 'secondary_text', 'border',
  'accent', 'accent_text', 'icon', 'icon_hover', 'accent_icon_hover', 'accent_pressed',
]);
const selections = new Set(['system', 'light', 'dark']);

function channelLuminance(value) {
  const channel = Number.parseInt(value, 16) / 255;
  return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
}

function luminance(color) {
  const channels = color.slice(1).match(/.{2}/g).map(channelLuminance);
  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
}

function contrast(left, right) {
  const values = [luminance(left), luminance(right)].sort((a, b) => b - a);
  return (values[0] + 0.05) / (values[1] + 0.05);
}

export function validateGuiThemeCatalog(catalog) {
  if (!catalog || typeof catalog !== 'object' || Array.isArray(catalog)
      || catalog.schema_version !== 1 || !catalog.themes || typeof catalog.themes !== 'object'
      || Array.isArray(catalog.themes) || Object.keys(catalog.themes).length !== 2
      || !Object.hasOwn(catalog.themes, 'light') || !Object.hasOwn(catalog.themes, 'dark')) {
    throw new TypeError('GUI theme catalog schema or light/dark palettes are invalid.');
  }
  const themes = {};
  for (const name of ['light', 'dark']) {
    const palette = catalog.themes[name];
    if (!palette || typeof palette !== 'object' || Array.isArray(palette)
        || Object.keys(palette).length !== paletteKeys.length
        || paletteKeys.some((key) => !Object.hasOwn(palette, key))) {
      throw new TypeError(`GUI theme ${name} must contain the exact palette keys.`);
    }
    for (const key of paletteKeys) {
      if (typeof palette[key] !== 'string' || !/^#[0-9a-f]{6}$/i.test(palette[key])) {
        throw new TypeError(`GUI theme ${name} color ${key} is invalid.`);
      }
    }
    if (contrast(palette.primary_text, palette.app_background) < 7
        || contrast(palette.primary_text, palette.surface) < 4.5
        || contrast(palette.secondary_text, palette.surface) < 4.5) {
      throw new RangeError(`GUI theme ${name} text contrast is below the required ratio.`);
    }
    if (contrast(palette.secondary_text, palette.panel) < 4.5) {
      throw new RangeError(`GUI theme ${name} disabled control text contrast is below the required ratio.`);
    }
    const focusSurfaces = ['app_background', 'surface', 'panel', 'drawer'];
    if (focusSurfaces.some((background) => contrast(palette.accent, palette[background]) < 3)) {
      throw new RangeError(`GUI theme ${name} focus indicator contrast is below the required ratio.`);
    }
    if (['accent', 'accent_icon_hover', 'accent_pressed'].some((background) => contrast(palette.accent_text, palette[background]) < 4.5)
        || palette.accent_pressed === palette.accent || palette.accent_pressed === palette.accent_icon_hover) {
      throw new RangeError(`GUI theme ${name} accent button states must be distinct and readable.`);
    }
    if (['surface', 'icon_hover', 'panel'].some((background) => contrast(palette.primary_text, palette[background]) < 4.5)) {
      throw new RangeError(`GUI theme ${name} button text contrast is below the required ratio.`);
    }
    const boundaryBackgrounds = ['app_background', 'surface', 'panel', 'drawer'];
    if (boundaryBackgrounds.some((background) => contrast(palette.border, palette[background]) < 3)) {
      throw new RangeError(`GUI theme ${name} boundary contrast is below the required ratio.`);
    }
    themes[name] = Object.freeze({ ...palette });
  }
  return Object.freeze({ schema_version: 1, themes: Object.freeze(themes) });
}

export function resolveGuiTheme(catalog, selection, systemDark) {
  const validated = validateGuiThemeCatalog(catalog);
  if (!selections.has(selection) || typeof systemDark !== 'boolean') {
    throw new TypeError('GUI theme selection or system theme state is invalid.');
  }
  const resolved = selection === 'system' ? (systemDark ? 'dark' : 'light') : selection;
  return Object.freeze({ selection, resolved, palette: validated.themes[resolved] });
}
