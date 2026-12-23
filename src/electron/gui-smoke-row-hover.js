import { waitForGuiSmokeState } from './gui-smoke-state-wait.js';

const requiredProjectFlags = ['baselineHidden', 'hovered', 'rowChanged', 'childTransparent',
  'actionShown', 'actionTransparent', 'hiddenAfterLeave', 'geometryStable'];
const requiredSessionFlags = ['baselineHidden', 'hovered', 'rowChanged', 'childTransparent',
  'actionShown', 'actionTransparent', 'hiddenAfterLeave', 'geometryStable'];

// インポート結果の識別子だけを読み、依頼と回答の組を確認する。
export async function inspectImportedSessionHoverTarget(importedId, readConversation) {
  const empty = { expectedSessionId: '', requestMatchCount: 0, responseMatchCount: 0, expectedPairCount: 0 };
  if (typeof importedId !== 'string' || !importedId.trim()) return empty;
  try {
    const conversation = await readConversation(importedId);
    const entries = Array.isArray(conversation?.entries) ? conversation.entries : [];
    const request = entries.some((entry) => entry?.kind === 'user_query' && entry.body === 'Question from synthetic ChatGPT ZIP');
    const response = entries.some((entry) => entry?.kind === 'assistant_report' && entry.body === 'Answer from synthetic ChatGPT ZIP');
    return { expectedSessionId: request && response ? importedId : '', requestMatchCount: Number(request),
      responseMatchCount: Number(response), expectedPairCount: Number(request && response) };
  } catch {
    return { ...empty, readFailed: true };
  }
}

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
export async function readRowHoverState({ kind, projectName, sessionId, prepare }) {
  const project = [...document.querySelectorAll('#project-list > li[data-project-name]')]
    .find((element) => element.dataset.projectName === projectName);
  const target = kind === 'project' ? project?.querySelector('[data-project-accordion]')
    : [...(project?.querySelectorAll('[data-session-select]') ?? [])]
      .find((element) => element.dataset.sessionId === sessionId);
  const owner = kind === 'project' ? project?.querySelector('.project-row') : target?.closest('.session-row');
  const action = kind === 'project' ? owner?.querySelector('[data-project-actions-trigger]')
    : target?.closest('li')?.querySelector('[data-session-actions-trigger]');
  if (!target || !owner || !action) throw new Error('Row hover target missing: ' + kind);
  if (prepare) {
    if (project.contains(document.activeElement)) document.activeElement.blur();
    window.__ataraxiaRowHoverFocus = document.activeElement;
    const ready = () => {
      const bounds = target.getBoundingClientRect();
      if (!(bounds.width > 0 && bounds.height > 0 && bounds.left >= 0 && bounds.top >= 0
          && bounds.right <= innerWidth && bounds.bottom <= innerHeight)) return false;
      const hit = document.elementFromPoint(Math.round(bounds.left + bounds.width / 2),
        Math.round(bounds.top + bounds.height / 2));
      return hit === target || target.contains(hit);
    };
    // 既に操作可能な行ではスクロールと描画待機を省く。
    if (!ready()) {
      target.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' });
      await new Promise((resolve, reject) => {
        let frame;
        const deadline = setTimeout(() => {
          cancelAnimationFrame(frame);
          reject(new Error('行ホバー対象の表示待機が期限を超えました。'));
        }, 3000);
        const check = () => {
          if (ready()) { clearTimeout(deadline); resolve(); }
          else frame = requestAnimationFrame(check);
        };
        frame = requestAnimationFrame(check);
      });
    }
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

const transparent = (color) => color === 'transparent' || color === 'rgba(0, 0, 0, 0)';
const hidden = (state) => Boolean(state && !state.hovered && state.actionOpacity === 0 && state.actionPointer === 'none');

export function assessSelectedRowEvidence(evidence) {
  const valid = (row) => row?.selected === true && typeof row.background === 'string' && !transparent(row.background)
    && transparent(row.childBackground) && row.owner && row.action
    && ['left', 'right', 'top', 'bottom'].every((key) => Number.isFinite(row.owner[key]) && Number.isFinite(row.action[key]))
    && row.owner.right > row.owner.left && row.owner.bottom > row.owner.top
    && row.action.left >= row.owner.left - 1 && row.action.right <= row.owner.right + 1
    && row.action.right >= row.owner.right - 12 && row.action.right > row.action.left
    && row.action.top >= row.owner.top - 1 && row.action.bottom <= row.owner.bottom + 1
    && row.action.bottom > row.action.top;
  return Boolean(valid(evidence?.project) && valid(evidence?.recent));
}

export function assessSelectedRecentHover(row) {
  return assessSelectedRowEvidence({ project: row, recent: row }) && row.hovered === true && row.actionHit === true;
}

// 選択済みの共有行について、操作領域を含む実際の背景と矩形を取得する。
export function readSelectedRowEvidence(projectName, sessionId) {
  const project = [...document.querySelectorAll('#project-list > li[data-project-name]')]
    .find((row) => row.dataset.projectName === projectName);
  const selected = [...(project?.querySelectorAll('[data-session-select]') ?? [])]
    .find((button) => button.dataset.sessionId === sessionId);
  const recent = [...document.querySelectorAll('#recent-session-list [data-recent-session-select]')]
    .find((button) => button.dataset.recentSessionSelect === sessionId && button.dataset.projectName === projectName);
  const read = (button) => {
    const owner = button?.closest('.session-row');
    const action = owner?.querySelector('[data-session-actions-trigger]');
    if (!owner || !action || !button) return null;
    const rect = (element) => {
      const { left, right, top, bottom } = element.getBoundingClientRect();
      return { left, right, top, bottom };
    };
    const actionRect = rect(action);
    const point = { x: Math.round((actionRect.left + actionRect.right) / 2), y: Math.round((actionRect.top + actionRect.bottom) / 2) };
    const hit = document.elementFromPoint(point.x, point.y);
    return { selected: button.getAttribute('aria-pressed') === 'true', background: getComputedStyle(owner).backgroundColor,
      childBackground: getComputedStyle(button).backgroundColor, owner: rect(owner), action: actionRect,
      hovered: owner.matches(':hover'), actionHit: hit === action || action.contains(hit), point };
  };
  return { project: read(selected), recent: read(recent) };
}

export function summarizeRowHoverSamples(kind, { before, during, after } = {}) {
  return { baselineHidden: hidden(before), hovered: Boolean(during?.hovered && during.hit && during.documentFocused),
    geometryStable: equalRowHoverRectangles(before?.rectangles, during?.rectangles)
      && equalRowHoverRectangles(before?.rectangles, after?.rectangles),
    rowChanged: Boolean(before && during && before.background !== during.background),
    childTransparent: transparent(during?.childBackground),
    actionShown: Boolean(during && during.actionOpacity >= 0.99 && during.actionPointer !== 'none'),
    actionTransparent: transparent(during?.actionBackground), hiddenAfterLeave: hidden(after),
    focusUnchanged: [before, during, after].every((state) => state?.focusUnchanged === true) };
}

async function readHoverSample(webContents, kind, projectName, sessionId, prepare = false) {
  return webContents.executeJavaScript(
    `(${readRowHoverState.toString()})(${JSON.stringify({ kind, projectName, sessionId, prepare })})`, true);
}

async function waitForHoverSample(webContents, kind, projectName, sessionId, predicate) {
  const result = await waitForGuiSmokeState(() => readHoverSample(webContents, kind, projectName, sessionId), predicate);
  if (!result.matched) throw new Error(`行ホバー状態の待機期限を超えました。 ${kind}: ${JSON.stringify(result.state)}`);
  return result.state;
}

// プレビューと同じポインター操作でセッション行の前・中・後を採取する。
export async function captureSessionRowHover(webContents, projectName, sessionId, stage) {
  if (stage === 'prepare') {
    const target = await readHoverSample(webContents, 'session', projectName, sessionId, true);
    webContents.sendInputEvent({ type: 'mouseMove', x: target.awayX, y: target.awayY });
    return waitForHoverSample(webContents, 'session', projectName, sessionId, hidden);
  }
  if (stage === 'during') return waitForHoverSample(webContents, 'session', projectName, sessionId,
    (state) => state.hovered && state.actionOpacity >= 0.99);
  if (stage === 'after') return waitForHoverSample(webContents, 'session', projectName, sessionId, hidden);
  throw new TypeError('行ホバーの採取段階が不正です。');
}

export async function inspectRowHover(webContents, projectName, sessionId, sessionSamples) {
  if (!sessionSamples?.before || !sessionSamples?.during || !sessionSamples?.after) {
    throw new TypeError('プレビューと共有したセッション行の標本が必要です。');
  }
  const move = (x, y) => webContents.sendInputEvent({ type: 'mouseMove', x, y });
  const evidence = { session: summarizeRowHoverSamples('session', sessionSamples) };
  const target = await readHoverSample(webContents, 'project', projectName, sessionId, true);
  move(target.awayX, target.awayY);
  const before = await waitForHoverSample(webContents, 'project', projectName, sessionId, hidden);
  move(target.x, target.y);
  const during = await waitForHoverSample(webContents, 'project', projectName, sessionId,
    (state) => state.hovered && state.actionOpacity >= 0.99);
  move(target.awayX, target.awayY);
  const after = await waitForHoverSample(webContents, 'project', projectName, sessionId, hidden);
  evidence.project = summarizeRowHoverSamples('project', { before, during, after });
  evidence.project.focusUnchanged &&= target.focusUnchanged === true;
  evidence.focusUnchanged = evidence.project.focusUnchanged && evidence.session.focusUnchanged;
  return evidence;
}
