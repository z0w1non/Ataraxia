export function resolveSessionSubmenuPosition(anchorRect, popupRect, viewport, { gap = 8, margin = 8 } = {}) {
  const placeRight = anchorRect.right + gap + popupRect.width <= viewport.width - margin;
  const proposedLeft = placeRight
    ? anchorRect.right + gap
    : anchorRect.left - popupRect.width - gap;
  const left = Math.max(margin, Math.min(proposedLeft, viewport.width - popupRect.width - margin));
  const top = Math.max(margin, Math.min(anchorRect.top, viewport.height - popupRect.height - margin));
  return { left, top, side: placeRight ? 'right' : 'left' };
}

export function resolveContextMenuPosition(point, popupRect, viewport, { margin = 8 } = {}) {
  return {
    left: Math.max(margin, Math.min(point.x, viewport.width - popupRect.width - margin)),
    top: Math.max(margin, Math.min(point.y, viewport.height - popupRect.height - margin)),
  };
}

export function resolveAnchoredContextMenuPosition(anchor, popupRect, viewport, { margin = 8 } = {}) {
  const below = anchor.bottom;
  const above = anchor.top - popupRect.height;
  const y = below + popupRect.height <= viewport.height - margin ? below : above >= margin ? above : below;
  return resolveContextMenuPosition({ x: anchor.left, y }, popupRect, viewport, { margin });
}
