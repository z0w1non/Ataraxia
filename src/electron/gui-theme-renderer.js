export function applyGuiTheme(document, theme) {
  if (!document?.documentElement?.style || !theme?.palette || !['light', 'dark'].includes(theme.resolved)) {
    throw new TypeError('Renderer GUI theme payload is invalid.');
  }
  const entries = Object.entries(theme.palette);
  for (const [key, color] of entries) {
    if (!/^[a-z]+(?:_[a-z]+)*$/.test(key) || typeof color !== 'string' || !/^#[0-9a-f]{6}$/i.test(color)) {
      throw new TypeError('Renderer GUI theme palette contains an invalid value.');
    }
  }
  for (const [key, color] of entries) {
    document.documentElement.style.setProperty(`--${key.replaceAll('_', '-')}`, color);
  }
  document.documentElement.style.colorScheme = theme.resolved;
  document.documentElement.dataset.theme = theme.resolved;
}
