const themeChanges = new WeakMap();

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
  const root = document.documentElement;
  const frame = document.defaultView?.requestAnimationFrame?.bind(document.defaultView);
  if (frame) {
    const change = {};
    themeChanges.set(document, change);
    root.dataset.themeChanging = 'true';
    frame(() => frame(() => {
      if (themeChanges.get(document) === change) {
        delete root.dataset.themeChanging;
        themeChanges.delete(document);
      }
    }));
  }
  for (const [key, color] of entries) {
    document.documentElement.style.setProperty(`--${key.replaceAll('_', '-')}`, color);
  }
  document.documentElement.style.colorScheme = theme.resolved;
  document.documentElement.dataset.theme = theme.resolved;
}
