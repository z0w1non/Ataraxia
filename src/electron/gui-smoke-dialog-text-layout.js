export function assessDialogTextSamples(samples, expectedIds) {
  if (!Array.isArray(samples) || !Array.isArray(expectedIds) || !expectedIds.length
      || new Set(expectedIds).size !== expectedIds.length) return false;
  return expectedIds.every((id) => typeof id === 'string' && id.length > 0
    && samples.some((sample) => sample.dialogId === id))
    && samples.every(({ textLayout }) => Number.isInteger(textLayout?.textCount) && textLayout.textCount >= 0
      && Array.isArray(textLayout.overlaps) && textLayout.overlaps.length === 0
      && Array.isArray(textLayout.controlOverlaps) && textLayout.controlOverlaps.length === 0);
}

export function assessDialogScrollTextSamples(samples, expectedIds) {
  if (!Array.isArray(samples) || !Array.isArray(expectedIds) || !expectedIds.length
      || samples.length !== expectedIds.length || new Set(expectedIds).size !== expectedIds.length
      || !expectedIds.every((id) => typeof id === 'string' && id.length && samples.filter((sample) => sample.dialogId === id).length === 1)) return false;
  return samples.every(({ containers }) => Array.isArray(containers) && containers.every(({ clientHeight, scrollHeight, positions }) => {
    if (!Number.isFinite(clientHeight) || clientHeight <= 0 || !Number.isFinite(scrollHeight) || scrollHeight <= clientHeight
        || !Array.isArray(positions) || positions.length < 2) return false;
    const maximum = scrollHeight - clientHeight;
    return Math.abs(positions[0].top) <= 1 && Math.abs(positions.at(-1).top - maximum) <= 1
      && positions.every(({ top, layout }, index) => Number.isFinite(top) && top >= 0 && top <= maximum + 1
        && (index === 0 || (top > positions[index - 1].top && top - positions[index - 1].top <= clientHeight + 1))
        && Number.isInteger(layout?.textCount) && layout.textCount >= 0 && Array.isArray(layout.overlaps)
        && layout.overlaps.length === 0 && Array.isArray(layout.controlOverlaps) && layout.controlOverlaps.length === 0);
  }));
}

export async function inspectDialogScrollTextLayout(dialog, inspect) {
  const elements = [dialog, ...dialog.querySelectorAll('*')].filter((element) => {
    const style = getComputedStyle(element);
    return !element.matches('textarea, select, input') && element.clientHeight > 0
      && element.scrollHeight > element.clientHeight + 1 && /(auto|scroll)/u.test(style.overflowY)
      && element.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true });
  });
  const originals = [dialog, ...dialog.querySelectorAll('*')].filter((element) => element.scrollTop || element.scrollLeft
    || elements.includes(element)).map((element) => ({ element, top: element.scrollTop, left: element.scrollLeft }));
  const frame = () => new Promise((resolve) => requestAnimationFrame(resolve));
  const containers = [];
  try {
    for (const element of elements) {
      element.scrollIntoView({ block: 'nearest', behavior: 'instant' });
      const clientHeight = element.clientHeight;
      const scrollHeight = element.scrollHeight;
      const maximum = scrollHeight - clientHeight;
      const step = Math.max(1, Math.floor(clientHeight * 0.75));
      if (Math.ceil(maximum / step) > 1000) throw new Error('Dialog scroll audit exceeds its measurement limit.');
      const positions = [];
      for (let requested = 0; ; requested = Math.min(maximum, requested + step)) {
        element.scrollTo({ top: requested, behavior: 'instant' });
        await frame();
        positions.push({ top: element.scrollTop, layout: inspect(dialog, true) });
        if (requested === maximum) break;
      }
      containers.push({ clientHeight, scrollHeight, positions });
    }
  } finally {
    for (const { element, top, left } of originals.reverse()) element.scrollTo({ top, left, behavior: 'instant' });
  }
  return { dialogId: dialog.id, containers };
}

// スクロール領域の外に隠れた部分を除いて、描画される文字と操作欄を比較する。
export function inspectDialogTextLayout(dialog, diagnostics = false) {
  const header = dialog.querySelector?.('.ui-dialog-header');
  const stickyHeader = header && getComputedStyle(header).position === 'sticky'
    ? header.getBoundingClientRect() : null;
  const clip = (rect, parent) => {
    const result = { left: Math.max(0, rect.left), right: Math.min(innerWidth, rect.right),
      top: Math.max(0, rect.top), bottom: Math.min(innerHeight, rect.bottom) };
    for (let element = parent; element; element = element.parentElement) {
      const style = getComputedStyle(element);
      const bounds = element.getBoundingClientRect();
      if (/(auto|scroll|hidden|clip)/u.test(style.overflowX)) {
        result.left = Math.max(result.left, bounds.left + element.clientLeft);
        result.right = Math.min(result.right, bounds.left + element.clientLeft + element.clientWidth);
      }
      if (/(auto|scroll|hidden|clip)/u.test(style.overflowY)) {
        result.top = Math.max(result.top, bounds.top + element.clientTop);
        result.bottom = Math.min(result.bottom, bounds.top + element.clientTop + element.clientHeight);
      }
      if (element === dialog) break;
    }
    return result;
  };
  const visibleRects = (rect, parent) => {
    const clipped = clip(rect, parent);
    if (clipped.right <= clipped.left || clipped.bottom <= clipped.top) return [];
    if (!stickyHeader || parent?.closest?.('.ui-dialog-header')
        || clipped.left >= stickyHeader.right || clipped.right <= stickyHeader.left
        || clipped.top >= stickyHeader.bottom || clipped.bottom <= stickyHeader.top) return [clipped];
    const intersection = { left: Math.max(clipped.left, stickyHeader.left), right: Math.min(clipped.right, stickyHeader.right),
      top: Math.max(clipped.top, stickyHeader.top), bottom: Math.min(clipped.bottom, stickyHeader.bottom) };
    return [
      { ...clipped, bottom: intersection.top }, { ...clipped, top: intersection.bottom },
      { left: clipped.left, right: intersection.left, top: intersection.top, bottom: intersection.bottom },
      { left: intersection.right, right: clipped.right, top: intersection.top, bottom: intersection.bottom },
    ].filter((part) => part.right > part.left && part.bottom > part.top);
  };
  const intersects = (a, b) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1
    && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1;
  // 閉じた details の内容にはレイアウト矩形が残る場合がある。summary だけを表示対象とする。
  const hiddenByDisclosure = (element) => {
    for (let ancestor = element; ancestor; ancestor = ancestor.parentElement) {
      if (ancestor.tagName !== 'DETAILS' || ancestor.open) continue;
      const summary = ancestor.querySelector(':scope > summary');
      if (!summary?.contains(element)) return true;
    }
    return false;
  };
  // 通知はモーダル内に移動しても独立したポップオーバーとして描画される。
  const inNotification = (element) => Boolean(element?.closest?.('#operation-toast-container:popover-open'));
  const texts = [];
  const walker = document.createTreeWalker(dialog, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const node = walker.currentNode;
    const value = node.textContent;
    const parent = node.parentElement;
    if (!value.trim() || inNotification(parent) || hiddenByDisclosure(parent) || !parent?.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })
        || parent.closest('svg, [aria-hidden="true"], [role="tooltip"], script, style, select, textarea')) continue;
    const range = document.createRange();
    range.setStart(node, value.length - value.trimStart().length);
    range.setEnd(node, value.trimEnd().length);
    const rects = [...range.getClientRects()].flatMap((rect) => visibleRects(rect, parent));
    if (rects.length) texts.push({ parent, rects, owner: parent.id || parent.tagName.toLowerCase() });
  }
  const overlaps = [];
  const controlOverlaps = [];
  const overlapGeometry = [];
  for (let first = 0; first < texts.length; first++) {
    for (let second = first + 1; second < texts.length; second++) {
      if (texts[first].rects.some((a) => texts[second].rects.some((b) => intersects(a, b)))) {
        overlaps.push([texts[first].owner, texts[second].owner]);
      }
    }
  }
  for (const control of dialog.querySelectorAll('button, input, select, textarea, [role="button"]')) {
    if (inNotification(control) || hiddenByDisclosure(control) || !control.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) continue;
    const rects = visibleRects(control.getBoundingClientRect(), control.parentElement);
    for (const text of texts) {
      if (control.contains(text.parent) || text.parent.closest('label')?.contains(control)) continue;
      const textRect = text.rects.find((candidate) => rects.some((rect) => intersects(rect, candidate)));
      if (textRect) {
        controlOverlaps.push([control.id || control.tagName.toLowerCase(), text.owner]);
        if (diagnostics && overlapGeometry.length < 8) {
          const rect = rects.find(candidate => intersects(candidate, textRect));
          const box = value => Object.fromEntries(['left', 'right', 'top', 'bottom'].map(key => [key, Math.round(value[key])]));
          const ancestry = element => {
            const path = [];
            for (let node = element; node && path.length < 5; node = node.parentElement) {
              path.push([node.tagName?.toLowerCase(), node.id || undefined,
                typeof node.className === 'string' ? node.className.split(/\s+/u).filter(Boolean).slice(0, 3).join(' ') : undefined]);
            }
            return path;
          };
          const x = (Math.max(rect.left, textRect.left) + Math.min(rect.right, textRect.right)) / 2;
          const y = (Math.max(rect.top, textRect.top) + Math.min(rect.bottom, textRect.bottom)) / 2;
          overlapGeometry.push({ control: control.id || control.tagName.toLowerCase(), text: text.owner,
            controlRect: box(rect), textRect: box(textRect), ...(typeof document.elementFromPoint === 'function' ? {
              controlContext: ancestry(control), textContext: ancestry(text.parent),
              frontContext: ancestry(document.elementFromPoint(x, y))
            } : {}) });
        }
      }
    }
  }
  return { textCount: texts.length, overlaps, controlOverlaps,
    ...(diagnostics && overlapGeometry.length ? { overlapGeometry } : {}) };
}
