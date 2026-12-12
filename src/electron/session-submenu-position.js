export function resolveSessionSubmenuPosition(anchorRect, popupRect, viewport, { gap = 8, margin = 8 } = {}) {
  const placeRight = anchorRect.right + gap + popupRect.width <= viewport.width - margin;
  const proposedLeft = placeRight
    ? anchorRect.right + gap
    : anchorRect.left - popupRect.width - gap;
  const left = Math.max(margin, Math.min(proposedLeft, viewport.width - popupRect.width - margin));
  const top = Math.max(margin, Math.min(anchorRect.top, viewport.height - popupRect.height - margin));
  return { left, top, side: placeRight ? 'right' : 'left' };
}
