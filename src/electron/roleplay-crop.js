export function squareCropRect(width, height, { x = 0.5, y = 0.5, scale = 1 } = {}) {
  if (![width, height, x, y, scale].every(Number.isFinite) || width < 1 || height < 1 || scale <= 0) {
    throw new RangeError('Invalid crop dimensions.');
  }
  const size = Math.max(1, Math.round(Math.min(width, height) * Math.min(1, scale)));
  const clamp = (value, maximum) => Math.max(0, Math.min(maximum, Math.round(value)));
  return { x: clamp(x * width - size / 2, width - size), y: clamp(y * height - size / 2, height - size), size };
}

export function moveSquareCrop(rect, dx, dy, width, height) {
  const clamp = (value, maximum) => Math.max(0, Math.min(maximum, Math.round(value)));
  return { x: clamp(rect.x + dx, width - rect.size), y: clamp(rect.y + dy, height - rect.size), size: rect.size };
}

export function resizeSquareCrop(rect, corner, x, y, width, height) {
  if (!['nw', 'ne', 'sw', 'se'].includes(corner)) throw new RangeError('Invalid crop corner.');
  const west = corner.includes('w');
  const north = corner.includes('n');
  const anchorX = west ? rect.x + rect.size : rect.x;
  const anchorY = north ? rect.y + rect.size : rect.y;
  const limit = Math.min(west ? anchorX : width - anchorX, north ? anchorY : height - anchorY);
  const desired = Math.max((west ? -1 : 1) * (x - anchorX), (north ? -1 : 1) * (y - anchorY));
  const size = Math.max(1, Math.min(limit, Math.round(desired)));
  return { x: west ? anchorX - size : anchorX, y: north ? anchorY - size : anchorY, size };
}
