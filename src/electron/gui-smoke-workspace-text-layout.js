export function assessWorkspaceTextLayout(sample) {
  return ['projects', 'conversation'].every((surface) => sample?.[surface]?.visible === true
    && Number.isInteger(sample[surface].textCount) && sample[surface].textCount > 0
    && Array.isArray(sample[surface].overlaps) && sample[surface].overlaps.length === 0
    && Array.isArray(sample[surface].controlOverlaps) && sample[surface].controlOverlaps.length === 0);
}

export function assessWorkspaceTextSamples(samples) {
  return Array.isArray(samples) && ['regular', 'minimum', 'zoom-main', 'zoom-main-max-conversation-text'].every((name) => {
    const matches = samples.filter((sample) => sample.name === name);
    return matches.length === 1 && assessWorkspaceTextLayout(matches[0].workspaceTextLayout);
  });
}

// Chromium内で実際の文字領域を測定する。
export function inspectWorkspaceTextLayout(overlaps) {
  const visibleTextRect = (rect, parent) => {
    let { left, right, top, bottom } = rect;
    for (let element = parent; element; element = element.parentElement) {
      const style = getComputedStyle(element);
      const bounds = element.getBoundingClientRect();
      if (['hidden', 'clip', 'auto', 'scroll'].includes(style.overflowX)) {
        left = Math.max(left, bounds.left); right = Math.min(right, bounds.right);
      }
      if (['hidden', 'clip', 'auto', 'scroll'].includes(style.overflowY)) {
        top = Math.max(top, bounds.top); bottom = Math.min(bottom, bounds.bottom);
      }
    }
    return { left, right, top, bottom, width: right - left, height: bottom - top };
  };
  const inspect = (selector) => {
    const root = document.querySelector(selector);
    const visible = Boolean(root && !root.hidden && root.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }));
    if (!visible) return { visible, textCount: 0, overlaps: [], controlOverlaps: [] };
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const texts = [];
    while (walker.nextNode()) {
      const node = walker.currentNode;
      const value = node.textContent;
      const parent = node.parentElement;
      if (!value.trim() || !parent?.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })
          || parent.closest('svg, [aria-hidden="true"], dialog:not([open]), [popover], script, style, select, textarea')) continue;
      const range = document.createRange();
      range.setStart(node, value.length - value.trimStart().length);
      range.setEnd(node, value.trimEnd().length);
      const rects = [...range.getClientRects()].map((rect) => visibleTextRect(rect, parent))
        .filter((rect) => rect.width > 0 && rect.height > 0);
      if (rects.length) texts.push({ owner: parent.id || parent.tagName.toLowerCase(), parent, rects });
    }
    const intersections = [];
    for (let first = 0; first < texts.length; first++) {
      for (let second = first + 1; second < texts.length; second++) {
        if (texts[first].rects.some((a) => texts[second].rects.some((b) => overlaps(a, b)))) {
          intersections.push([texts[first].owner, texts[second].owner]);
        }
      }
    }
    const controlOverlaps = [];
    for (const control of root.querySelectorAll('button, input, select, textarea, summary')) {
      if (!control.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }) || control.closest('[popover]')) continue;
      const rect = control.getBoundingClientRect();
      if (!rect.width || !rect.height) continue;
      for (const text of texts) {
        if (control.contains(text.parent) || text.parent.closest('label')?.contains(control)) continue;
        if (text.rects.some((textRect) => overlaps(rect, textRect))) {
          controlOverlaps.push([control.id || control.tagName.toLowerCase(), text.owner]);
        }
      }
    }
    return { visible, textCount: texts.length, overlaps: intersections, controlOverlaps };
  };
  return { projects: inspect('#project-sidebar'), conversation: inspect('#conversation-panel') };
}
