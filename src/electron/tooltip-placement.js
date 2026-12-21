export function resolveTooltipPlacement(target, tooltip, viewport) {
  const gap = 10;
  const margin = 8;
  const { width, height } = tooltip;
  if (![target?.left, target?.right, target?.top, target?.bottom, width, height, viewport?.width, viewport?.height]
    .every(Number.isFinite) || width <= 0 || height <= 0) return null;
  const maxLeft = viewport.width - width - margin;
  const maxTop = viewport.height - height - margin;
  if (maxLeft < margin || maxTop < margin) return null;
  const clamp = (value, max) => Math.max(margin, Math.min(value, max));
  const positions = [
    { left: target.right + gap, top: clamp(target.top, maxTop) },
    { left: target.left - width - gap, top: clamp(target.top, maxTop) },
    { left: clamp(target.left, maxLeft), top: target.bottom + gap },
    { left: clamp(target.left, maxLeft), top: target.top - height - gap },
  ];
  return positions.find(({ left, top }) => left >= margin && left <= maxLeft && top >= margin && top <= maxTop
    && (left + width <= target.left || left >= target.right || top + height <= target.top || top >= target.bottom)) ?? null;
}
