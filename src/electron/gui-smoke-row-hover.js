const requiredProjectFlags = ['baselineHidden', 'hovered', 'rowChanged', 'childTransparent',
  'actionShown', 'actionTransparent', 'hiddenAfterLeave', 'geometryStable'];
const requiredSessionFlags = ['baselineHidden', 'hovered', 'buttonChanged',
  'actionShown', 'actionTransparent', 'hiddenAfterLeave', 'geometryStable'];

export function equalRowHoverRectangles(before, after) {
  return Array.isArray(before) && before.length > 0 && Array.isArray(after) && before.length === after.length
    && before.every((rect, index) => ['x', 'y', 'width', 'height'].every((key) =>
      Number.isFinite(rect?.[key]) && Number.isFinite(after[index]?.[key])
        && Math.abs(rect[key] - after[index][key]) <= 1));
}

export function assessRowHoverEvidence(evidence) {
  return evidence?.focusUnchanged === true
    && requiredProjectFlags.every((key) => evidence?.project?.[key] === true)
    && requiredSessionFlags.every((key) => evidence?.session?.[key] === true);
}

// Chromium の入力イベントを受けた実際の DOM と描画状態を読み取る。
async function readRowHoverState({ kind, projectName, sessionId, prepare }) {
  const project = [...document.querySelectorAll('#project-list > li[data-project-name]')]
    .find((element) => element.dataset.projectName === projectName);
  const target = kind === 'project' ? project?.querySelector('[data-project-accordion]')
    : [...(project?.querySelectorAll('[data-session-select]') ?? [])]
      .find((element) => element.dataset.sessionId === sessionId);
  const owner = kind === 'project' ? project?.querySelector('.project-row') : target;
  const action = kind === 'project' ? owner?.querySelector('[data-project-actions-trigger]')
    : target?.closest('li')?.querySelector('[data-session-actions-trigger]');
  if (!target || !owner || !action) throw new Error('Row hover target missing: ' + kind);
  if (prepare) {
    if (project.contains(document.activeElement)) document.activeElement.blur();
    window.__ataraxiaRowHoverFocus = document.activeElement;
    target.scrollIntoView({ block: 'center', inline: 'nearest' });
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  }
  const rect = target.getBoundingClientRect();
  const x = Math.round(rect.left + rect.width / 2);
  const y = Math.round(rect.top + rect.height / 2);
  const hit = document.elementFromPoint(x, y);
  const actionStyle = getComputedStyle(action);
  const rectangles = [owner, target, action].map((element) => {
    const { x, y, width, height } = element.getBoundingClientRect();
    return { x, y, width, height };
  });
  return { x, y, awayX: Math.max(1, innerWidth - 3), awayY: Math.max(1, innerHeight - 3),
    rectangles,
    hit: hit === target || target.contains(hit), hovered: owner.matches(':hover') && target.matches(':hover'),
    background: getComputedStyle(owner).backgroundColor, childBackground: getComputedStyle(target).backgroundColor,
    actionBackground: actionStyle.backgroundColor, actionOpacity: Number(actionStyle.opacity),
    actionPointer: actionStyle.pointerEvents, focusUnchanged: document.activeElement === window.__ataraxiaRowHoverFocus,
    documentFocused: document.hasFocus() };
}

export async function inspectRowHover(webContents, projectName, sessionId) {
  const read = (kind, prepare = false) => webContents.executeJavaScript(
    `(${readRowHoverState.toString()})(${JSON.stringify({ kind, projectName, sessionId, prepare })})`, true);
  const move = (x, y) => webContents.sendInputEvent({ type: 'mouseMove', x, y });
  const waitFor = async (kind, predicate) => {
    let state;
    const deadline = Date.now() + 3000;
    do {
      state = await read(kind);
      if (predicate(state)) return state;
      await new Promise((resolve) => setTimeout(resolve, 25));
    } while (Date.now() < deadline);
    return state;
  };
  const transparent = (color) => color === 'transparent' || color === 'rgba(0, 0, 0, 0)';
  const hidden = (state) => !state.hovered && state.actionOpacity === 0 && state.actionPointer === 'none';
  const evidence = {};
  for (const kind of ['project', 'session']) {
    const target = await read(kind, true);
    move(target.awayX, target.awayY);
    const before = await waitFor(kind, hidden);
    move(target.x, target.y);
    const during = await waitFor(kind, (state) => state.hovered && state.actionOpacity >= 0.99);
    move(target.awayX, target.awayY);
    const after = await waitFor(kind, hidden);
    evidence[kind] = { baselineHidden: hidden(before), hovered: during.hovered && during.hit && during.documentFocused,
      geometryStable: equalRowHoverRectangles(before.rectangles, during.rectangles)
        && equalRowHoverRectangles(before.rectangles, after.rectangles),
      [kind === 'project' ? 'rowChanged' : 'buttonChanged']: before.background !== during.background,
      ...(kind === 'project' ? { childTransparent: transparent(during.childBackground) } : {}),
      actionShown: during.actionOpacity >= 0.99 && during.actionPointer !== 'none',
      actionTransparent: transparent(during.actionBackground), hiddenAfterLeave: hidden(after),
      focusUnchanged: [target, before, during, after].every((state) => state.focusUnchanged) };
  }
  evidence.focusUnchanged = evidence.project.focusUnchanged && evidence.session.focusUnchanged;
  return evidence;
}
