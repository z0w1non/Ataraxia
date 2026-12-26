const clamp = (value, low, high) => Math.min(high, Math.max(low, value));

export const defaultBackgroundView = () => ({ x: 0.5, y: 0.5, scale: 1, playing: true, autoSelect: false });

export function calculateBackgroundViewport({ width, height, mediaWidth, mediaHeight, scale = 1, x = 0.5, y = 0.5 }) {
  if (![width, height, mediaWidth, mediaHeight, scale, x, y].every(Number.isFinite)
      || Math.min(width, height, mediaWidth, mediaHeight) <= 0 || scale < 1 || scale > 4) {
    throw new RangeError('Invalid background viewport.');
  }
  const factor = Math.max(width / mediaWidth, height / mediaHeight) * scale;
  const renderedWidth = mediaWidth * factor, renderedHeight = mediaHeight * factor;
  const overflowX = Math.max(0, renderedWidth - width), overflowY = Math.max(0, renderedHeight - height);
  const left = -overflowX * clamp(x, 0, 1), top = -overflowY * clamp(y, 0, 1);
  return { width: renderedWidth, height: renderedHeight, left, top, overflowX, overflowY,
    x: overflowX ? -left / overflowX : 0.5, y: overflowY ? -top / overflowY : 0.5 };
}

export function moveBackgroundViewport(viewport, dx, dy) {
  if (![dx, dy].every(Number.isFinite)) throw new RangeError('Invalid background movement.');
  return { x: viewport.overflowX ? clamp(viewport.x - dx / viewport.overflowX, 0, 1) : 0.5,
    y: viewport.overflowY ? clamp(viewport.y - dy / viewport.overflowY, 0, 1) : 0.5 };
}

export function resolveBackgroundSelection(global, project, session) {
  for (const [scope, value] of [['session', session], ['project', project], ['global', global]]) {
    if (value !== undefined && value !== null) {
      if (typeof value.image !== 'string' || !/^(?:[a-f0-9]{64})?$/u.test(value.image)
          || ![value.x, value.y, value.scale].every(Number.isFinite)
          || value.x < 0 || value.x > 1 || value.y < 0 || value.y > 1 || value.scale < 1 || value.scale > 4
          || typeof value.playing !== 'boolean' || (value.autoSelect !== undefined && typeof value.autoSelect !== 'boolean')) throw new TypeError('Invalid background selection.');
      return { scope, value: structuredClone(value) };
    }
  }
  return { scope: 'global', value: { image: '', x: 0.5, y: 0.5, scale: 1, playing: true } };
}
