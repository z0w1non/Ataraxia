const MIN_TITLE_BAR_WIDTH = 160;
export const MIN_WINDOW_WIDTH = 1024;
export const MIN_WINDOW_HEIGHT = 720;
const TITLE_BAR_HEIGHT = 32;
const MAX_WINDOW_DIMENSION = 32768;

function isFiniteNumber(value) {
  return typeof value === 'number' && Number.isFinite(value);
}

function getWorkArea(display) {
  const area = display?.workArea;
  if (!area || !['x', 'y', 'width', 'height'].every((key) => isFiniteNumber(area[key]))) return undefined;
  if (area.width <= 0 || area.height <= 0) return undefined;
  return area;
}

function getSafeDefault(display, defaultBounds) {
  const area = getWorkArea(display);
  if (!area) return { bounds: { ...defaultBounds }, minWidth: MIN_WINDOW_WIDTH, minHeight: MIN_WINDOW_HEIGHT };
  const width = Math.max(1, Math.min(defaultBounds.width, area.width));
  const height = Math.max(1, Math.min(defaultBounds.height, area.height));
  return {
    bounds: { x: Math.round(area.x + (area.width - width) / 2),
      y: Math.round(area.y + (area.height - height) / 2), width: Math.round(width), height: Math.round(height) },
    minWidth: Math.min(MIN_WINDOW_WIDTH, Math.floor(area.width)),
    minHeight: Math.min(MIN_WINDOW_HEIGHT, Math.floor(area.height)),
  };
}

function isValidBounds(bounds) {
  return bounds && ['x', 'y', 'width', 'height'].every((key) => isFiniteNumber(bounds[key]))
    && Math.abs(bounds.x) <= MAX_WINDOW_DIMENSION && Math.abs(bounds.y) <= MAX_WINDOW_DIMENSION
    && bounds.width >= 1 && bounds.width <= MAX_WINDOW_DIMENSION
    && bounds.height >= 1 && bounds.height <= MAX_WINDOW_DIMENSION;
}

function getIntersection(bounds, area) {
  const left = Math.max(bounds.x, area.x);
  const top = Math.max(bounds.y, area.y);
  const right = Math.min(bounds.x + bounds.width, area.x + area.width);
  const bottom = Math.min(bounds.y + bounds.height, area.y + area.height);
  return { width: Math.max(0, right - left), height: Math.max(0, bottom - top) };
}

function hasReachableTitleBar(bounds, area) {
  const visibleTitleBarWidth = getIntersection(bounds, area).width;
  return visibleTitleBarWidth >= Math.min(MIN_TITLE_BAR_WIDTH, bounds.width)
    && bounds.y >= area.y && bounds.y < area.y + area.height - TITLE_BAR_HEIGHT;
}

function clampToWorkArea(bounds, area) {
  const width = Math.max(1, Math.min(Math.round(bounds.width), Math.floor(area.width)));
  const height = Math.max(1, Math.min(Math.round(bounds.height), Math.floor(area.height)));
  return {
    x: Math.round(Math.min(Math.max(bounds.x, area.x), area.x + area.width - width)),
    y: Math.round(Math.min(Math.max(bounds.y, area.y), area.y + area.height - height)),
    width,
    height,
  };
}

export function resolveWindowState(saved, displays, defaultBounds, primaryDisplayId) {
  if (!isValidBounds(defaultBounds)) throw new TypeError('Default Electron window bounds are invalid.');
  const validDisplays = (Array.isArray(displays) ? displays : [])
    .map((display) => ({ display, area: getWorkArea(display) })).filter(({ area }) => area);
  const primary = (primaryDisplayId === undefined ? undefined
    : validDisplays.find(({ display }) => display.id === primaryDisplayId))
    ?? validDisplays.find(({ display }) => display.isPrimary) ?? validDisplays[0];
  if (!primary) return { bounds: { ...defaultBounds }, maximized: false, minWidth: MIN_WINDOW_WIDTH, minHeight: MIN_WINDOW_HEIGHT };

  const safeDefault = getSafeDefault(primary.display, defaultBounds);
  const bounds = saved?.schema_version === 1 && isValidBounds(saved.bounds) ? saved.bounds : undefined;
  if (!bounds || typeof saved.maximized !== 'boolean') {
    return { ...safeDefault, maximized: false };
  }

  const candidates = validDisplays.map(({ display, area }) => ({ display, area, intersection: getIntersection(bounds, area) }))
    .filter(({ intersection }) => intersection.width > 0 && intersection.height > 0)
    .sort((left, right) => (right.intersection.width * right.intersection.height)
      - (left.intersection.width * left.intersection.height));
  const target = candidates.find(({ area }) => hasReachableTitleBar(bounds, area));
  if (!target) return { ...safeDefault, maximized: false };

  const { area } = target;
  const minimumWidth = Math.min(MIN_WINDOW_WIDTH, Math.floor(area.width));
  const minimumHeight = Math.min(MIN_WINDOW_HEIGHT, Math.floor(area.height));
  if (bounds.width < minimumWidth || bounds.height < minimumHeight) return { ...safeDefault, maximized: false };
  const fitted = clampToWorkArea(bounds, area);
  return { bounds: fitted, maximized: saved.maximized === true,
    minWidth: minimumWidth, minHeight: minimumHeight };
}

export function createWindowStatePersistence({ window, save, onError = () => {}, schedule = setTimeout, cancel = clearTimeout } = {}) {
  if (!window || typeof window.on !== 'function' || typeof window.getNormalBounds !== 'function'
      || typeof window.isMaximized !== 'function' || typeof save !== 'function'
      || typeof onError !== 'function'
      || typeof schedule !== 'function' || typeof cancel !== 'function') {
    throw new TypeError('Window state persistence requires a window, save operation, and timer ports.');
  }
  let timer;
  let saveQueue = Promise.resolve();
  const capture = () => ({ schema_version: 1, bounds: window.getNormalBounds(), maximized: window.isMaximized() });
  const persist = () => {
    if (timer !== undefined) cancel(timer);
    timer = undefined;
    const snapshot = capture();
    saveQueue = saveQueue.catch(() => {}).then(() => save(snapshot)).catch((error) => {
      try { onError(error); } catch {}
    });
    return saveQueue;
  };
  const scheduleSave = () => {
    if (timer !== undefined) cancel(timer);
    timer = schedule(() => { timer = undefined; void persist(); }, 250);
  };
  for (const eventName of ['move', 'resize', 'maximize', 'unmaximize']) window.on(eventName, scheduleSave);
  window.on('close', () => { void persist(); });
  return { persist };
}
