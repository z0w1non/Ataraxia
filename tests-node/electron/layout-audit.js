const requiredElements = Object.freeze([
  'main', 'projectSidebar', 'projectTitle', 'projectList', 'primaryView', 'conversationPanel',
  'conversationEntries', 'composerTools', 'composer', 'submit', 'sessionSearchHelp', 'sessionSearchSyntaxDetails',
]);
const settingsElements = Object.freeze([
  'main', 'settingsPanel', 'settingsSearch', 'activeSettingsContent',
]);
const orderedElements = Object.freeze([
  'projectTitle', 'projectList', 'primaryView', 'conversationPanel', 'conversationEntries', 'composerTools', 'composer', 'submit',
]);
const workspaceGeometry = Object.freeze({ rootRemPx: 16, splitBreakpointRem: 55, mainInlineGutterRem: 3,
  projectSidebarMinimumRem: 18, projectSidebarMaximumRem: 23, workspaceGapRem: 1.25 });
const splitBreakpointWidth = workspaceGeometry.splitBreakpointRem * workspaceGeometry.rootRemPx;
const minimumPrimaryTrackWidth = (workspaceGeometry.splitBreakpointRem - workspaceGeometry.mainInlineGutterRem)
  * workspaceGeometry.rootRemPx - workspaceGeometry.projectSidebarMaximumRem * workspaceGeometry.rootRemPx
  - workspaceGeometry.workspaceGapRem * workspaceGeometry.rootRemPx;

function hasUsableProjectSidebarScrollPath(projectList, projectSidebar) {
  if (!Number.isFinite(projectList?.bottom) || !Number.isFinite(projectSidebar?.bottom)) return false;
  const clippedDistance = Math.max(0, projectList.bottom - projectSidebar.bottom);
  return projectList?.scrollContainers?.some((container) => {
    if (container?.id !== 'project-sidebar'
        || ![container.clientHeight, container.scrollHeight, container.scrollTop].every(Number.isFinite)
        || container.clientHeight <= 0 || container.scrollHeight <= container.clientHeight + 1) return false;
    const maximumScrollTop = container.scrollHeight - container.clientHeight;
    return container.scrollTop >= 0 && container.scrollTop <= maximumScrollTop + 1
      && maximumScrollTop + 1 >= clippedDistance;
  }) ?? false;
}

export function assessDialogLayoutSamples(samples, minimumWindow = { width: 900, height: 600 }) {
  if (!Array.isArray(samples) || !minimumWindow || !Number.isFinite(minimumWindow.width)
      || !Number.isFinite(minimumWindow.height)) throw new TypeError('Dialog layout samples or minimum Window size are invalid.');
  const failures = [];
  for (const name of ['regular-session-tags-dialog', 'minimum-session-tags-dialog',
    'zoom-project-delete-dialog', 'zoom-expanded-composer-dialog']) {
    const sample = samples.find((entry) => entry?.name === name);
    if (!sample) failures.push(`${name} dialog sample is missing.`);
  }
  for (const sample of samples) {
    const prefix = `${sample?.name ?? 'unnamed'} dialog layout`;
    const viewport = sample?.viewport;
    const dialog = sample?.dialog;
    if (![viewport?.width, viewport?.height, dialog?.left, dialog?.right, dialog?.top, dialog?.bottom,
      dialog?.scroll?.clientHeight, dialog?.scroll?.scrollHeight].every(Number.isFinite)) {
      failures.push(`${prefix} is missing actual viewport, dialog, or scroll measurements.`);
      continue;
    }
    if (dialog.left < -1 || dialog.top < -1 || dialog.right > viewport.width + 1 || dialog.bottom > viewport.height + 1) {
      failures.push(`${prefix} extends beyond the viewport.`);
    }
    if (dialog.scroll.clientHeight <= 0 || dialog.scroll.scrollHeight < dialog.scroll.clientHeight) {
      failures.push(`${prefix} has invalid dialog content scroll dimensions.`);
    }
    if (sample?.name === 'zoom-project-delete-dialog'
        && (sample.zoomFactor !== 2 || viewport.width !== 443 || viewport.height !== 269)) {
      failures.push(`${prefix} must capture the 200 percent zoom viewport at 443 by 269 CSS px.`);
    }
    if (sample?.name === 'zoom-project-delete-dialog'
        && (sample.cancelFocusedInitially !== true || sample.cancelledWithEscape !== true || sample.focusReturned !== true)) {
      failures.push(`${prefix} must verify initial cancel focus, Escape cancellation, and focus return.`);
    }
    if (sample?.name === 'zoom-expanded-composer-dialog'
        && (sample.zoomFactor !== 2 || viewport.width !== 443 || viewport.height !== 269)) {
      failures.push(`${prefix} must capture the 200 percent zoom viewport at 443 by 269 CSS px.`);
    }
    if (sample?.name === 'zoom-expanded-composer-dialog'
        && (sample.focusReturned !== true || sample.draftRestored !== true)) {
      failures.push(`${prefix} must close, restore focus, and preserve the original draft.`);
    }
    const operations = sample?.name === 'zoom-expanded-composer-dialog' ? ['close'] : ['cancel', 'confirm'];
    for (const operation of operations) {
      const control = sample[operation];
      if (!control?.reachable || ![control.left, control.right, control.top, control.bottom].every(Number.isFinite)) {
        failures.push(`${prefix} ${operation} operation has no measured reachable target.`);
        continue;
      }
      if (control.right - control.left < 44 || control.bottom - control.top < 44) {
        failures.push(`${prefix} ${operation} operation target is below 44 CSS px.`);
      }
      if (control.left < dialog.left - 1 || control.right > dialog.right + 1
          || control.top < dialog.top - 1 || control.bottom > dialog.bottom + 1
          || control.top < -1 || control.bottom > viewport.height + 1) {
        failures.push(`${prefix} ${operation} operation is outside the visible dialog or viewport.`);
      }
    }
    const cancel = sample.cancel;
    const confirm = sample.confirm;
    if (cancel && confirm && Number.isFinite(cancel.scrollTop) && cancel.scrollTop === confirm.scrollTop
        && cancel.left < confirm.right && cancel.right > confirm.left
        && cancel.top < confirm.bottom && cancel.bottom > confirm.top) {
      failures.push(`${prefix} operations overlap.`);
    }
  }
  return Object.freeze({ valid: failures.length === 0, failures: Object.freeze(failures), samples });
}

function reachesThroughScrollAncestors(controlRect, ancestors, axis) {
  const horizontal = axis === 'x';
  const start = horizontal ? controlRect.left : controlRect.top;
  const length = horizontal ? controlRect.width : controlRect.height;
  const clipKey = horizontal ? 'overflowX' : 'overflowY';
  const borderKey = horizontal ? 'clientLeft' : 'clientTop';
  const clientKey = horizontal ? 'clientWidth' : 'clientHeight';
  const contentKey = horizontal ? 'scrollWidth' : 'scrollHeight';
  const positionKey = horizontal ? 'scrollLeft' : 'scrollTop';
  let minimumCumulativeScroll = 0;
  let maximumCumulativeScroll = 0;

  for (const ancestor of ancestors) {
    const overflow = ancestor[clipKey];
    if (!/(auto|scroll|overlay|hidden|clip)/u.test(overflow)) continue;
    const clientSize = ancestor[clientKey];
    const contentSize = ancestor[contentKey];
    const position = ancestor[positionKey];
    const maximumScroll = contentSize - clientSize;
    const scrollRectStart = horizontal ? ancestor.rect.left : ancestor.rect.top;
    const scrollportStart = scrollRectStart + ancestor[borderKey];
    const visibleTargetSize = Math.min(44, length, clientSize);
    if (clientSize <= 0 || maximumScroll < 0 || position < 0 || position > maximumScroll + 1
        || visibleTargetSize <= 0) return false;

    const targetStartInScrollport = start - scrollportStart;
    const requiredMinimumCumulativeScroll = targetStartInScrollport - clientSize + visibleTargetSize;
    const requiredMaximumCumulativeScroll = targetStartInScrollport + length - visibleTargetSize;
    const userScrollable = /(auto|scroll|overlay)/u.test(overflow);
    const nextMinimumCumulativeScroll = minimumCumulativeScroll + (userScrollable ? -position : 0);
    const nextMaximumCumulativeScroll = maximumCumulativeScroll + (userScrollable ? maximumScroll - position : 0);
    minimumCumulativeScroll = Math.max(nextMinimumCumulativeScroll, requiredMinimumCumulativeScroll);
    maximumCumulativeScroll = Math.min(nextMaximumCumulativeScroll, requiredMaximumCumulativeScroll);
    if (minimumCumulativeScroll > maximumCumulativeScroll + 1) return false;
  }
  return true;
}

export function assessOpenedDialogSamples(samples, minimumDistinctDialogs = 10, expectedDialogIds = []) {
  if (!Array.isArray(samples) || !Number.isInteger(minimumDistinctDialogs) || minimumDistinctDialogs < 1
      || !Array.isArray(expectedDialogIds) || expectedDialogIds.some((id) => typeof id !== 'string' || id.length === 0)) {
    throw new TypeError('Opened dialog samples or minimum distinct dialog count are invalid.');
  }
  const failures = [];
  const dialogIds = new Set();
  for (const [index, sample] of samples.entries()) {
    const prefix = `${sample?.dialogId || `observation-${index}`} open layout`;
    if (typeof sample?.dialogId === 'string' && sample.dialogId.length > 0) dialogIds.add(sample.dialogId);
    const viewport = sample?.viewport;
    const dialog = sample?.dialog;
    const rect = dialog?.rect;
    const appearance = dialog?.appearance;
    if (sample?.focusedElementInDialog !== true) {
      failures.push(`${prefix} focus is not contained in the open dialog.`);
    }
    if (!appearance || !['backgroundColor', 'color', 'borderTopColor', 'borderTopStyle',
      'borderTopLeftRadius', 'boxSizing', 'backdropBackgroundColor'].every((key) =>
      typeof appearance[key] === 'string' && appearance[key].trim())
        || !Number.isFinite(appearance.borderTopWidth) || appearance.borderTopWidth <= 0
        || !Array.isArray(appearance.padding) || appearance.padding.length !== 4
        || !appearance.padding.every((value) => Number.isFinite(value) && value > 0)
        || appearance.boxSizing !== 'border-box'
        || appearance.backgroundColor === 'rgba(0, 0, 0, 0)'
        || appearance.backdropBackgroundColor === 'rgba(0, 0, 0, 0)') {
      failures.push(`${prefix} is missing computed appearance or violates the shared dialog surface contract.`);
    } else {
      const sharedAppearance = (value) => Object.fromEntries(Object.entries(value)
        .filter(([key]) => !['backgroundColor', 'color', 'borderTopColor'].includes(key))
        .map(([key, entry]) => [key, key === 'borderTopWidth' ? Math.round(entry) : entry]));
      const signature = JSON.stringify(sharedAppearance(appearance));
      const priorAppearance = samples.slice(0, index).find((candidate) => candidate?.dialog?.appearance)?.dialog.appearance;
      if (priorAppearance) {
        const priorSignature = JSON.stringify(sharedAppearance(priorAppearance));
        if (priorSignature !== signature) {
          failures.push(`${prefix} shared appearance differs from other dialogs.`);
        }
      }
    }
    if (sample?.sampledOpen !== true) failures.push(`${prefix} was not measured as an open, rendered dialog.`);
    if (sample?.rootLayered !== true) failures.push(`${prefix} remains under a screen or disclosure container.`);
    if (![viewport?.width, viewport?.height, rect?.left, rect?.right, rect?.top, rect?.bottom,
      dialog?.scroll?.clientWidth, dialog?.scroll?.scrollWidth,
      dialog?.scroll?.clientHeight, dialog?.scroll?.scrollHeight].every(Number.isFinite)) {
      failures.push(`${prefix} is missing viewport, dialog rect, or scroll measurements.`);
      continue;
    }
    if (rect.right <= rect.left || rect.bottom <= rect.top
        || rect.left < -1 || rect.top < -1 || rect.right > viewport.width + 1 || rect.bottom > viewport.height + 1) {
      failures.push(`${prefix} extends beyond the viewport or has an empty rect.`);
    }
    if (dialog.scroll.clientWidth <= 0 || dialog.scroll.clientHeight <= 0
        || dialog.scroll.scrollWidth < dialog.scroll.clientWidth || dialog.scroll.scrollHeight < dialog.scroll.clientHeight) {
      failures.push(`${prefix} has invalid or missing scroll measurements.`);
    }
    if (!Array.isArray(sample.controls) || sample.controls.length === 0) {
      failures.push(`${prefix} has no measured interactive controls.`);
      continue;
    }
    for (const control of sample.controls) {
      const controlRect = control?.rect;
      if (![controlRect?.left, controlRect?.right, controlRect?.top, controlRect?.bottom,
        controlRect?.width, controlRect?.height].every(Number.isFinite)
          || controlRect.width <= 0 || controlRect.height <= 0) {
        failures.push(`${prefix} has an interactive control without a positive measured rect.`);
      } else if (control.tag === 'button'
          && (controlRect.width < 44 - 0.5 || controlRect.height < 44 - 0.5)) {
        failures.push(`${prefix} button target is below 44 CSS px.`);
      } else if (control.tag === 'label'
          && (controlRect.width < 44 - 0.5 || controlRect.height < 44 - 0.5)) {
        failures.push(`${prefix} checkbox or radio label target is below 44 CSS px (${controlRect.width}×${controlRect.height}).`);
      }
      if (![controlRect?.left, controlRect?.right, controlRect?.top, controlRect?.bottom].every(Number.isFinite)) continue;
      if (controlRect.left < rect.left - 1 || controlRect.right > rect.right + 1) {
        failures.push(`${prefix} has an interactive control outside the dialog horizontally.`);
      }
      const scrollAncestors = control.scrollAncestors;
      if (!Array.isArray(scrollAncestors)) {
        failures.push(`${prefix} has no measured scroll path for an interactive control.`);
      } else if (scrollAncestors.length === 0) {
        if (controlRect.top < rect.top - 1 || controlRect.bottom > rect.bottom + 1) {
          failures.push(`${prefix} has a control outside its dialog without a scroll path.`);
        }
      } else {
        for (const scrollAncestor of scrollAncestors) {
          const scrollRect = scrollAncestor?.rect;
          if (![scrollRect?.left, scrollRect?.right, scrollRect?.top, scrollRect?.bottom,
            scrollAncestor?.clientLeft, scrollAncestor?.clientWidth, scrollAncestor?.scrollWidth, scrollAncestor?.scrollLeft,
            scrollAncestor?.clientTop, scrollAncestor?.clientHeight,
            scrollAncestor?.scrollHeight, scrollAncestor?.scrollTop].every(Number.isFinite)
              || typeof scrollAncestor.overflowX !== 'string' || typeof scrollAncestor.overflowY !== 'string') {
            failures.push(`${prefix} has an incomplete scroll path for an interactive control.`);
          }
        }
        if (!reachesThroughScrollAncestors(controlRect, scrollAncestors, 'x')) {
          failures.push(`${prefix} has a control that cannot be reached through its measured horizontal scroll range.`);
        }
        if (!reachesThroughScrollAncestors(controlRect, scrollAncestors, 'y')) {
          failures.push(`${prefix} has a control that cannot be reached through its measured scroll range.`);
        }
      }
    }
    const visibleControlRect = (control) => {
      const visible = { left: control.rect.left, right: control.rect.right,
        top: control.rect.top, bottom: control.rect.bottom };
      for (const ancestor of control.scrollAncestors ?? []) {
        const scrollportLeft = ancestor.rect.left + ancestor.clientLeft;
        const scrollportTop = ancestor.rect.top + ancestor.clientTop;
        if (/(auto|scroll|overlay|hidden|clip)/u.test(ancestor.overflowX)) {
          visible.left = Math.max(visible.left, scrollportLeft);
          visible.right = Math.min(visible.right, scrollportLeft + ancestor.clientWidth);
        }
        if (/(auto|scroll|overlay|hidden|clip)/u.test(ancestor.overflowY)) {
          visible.top = Math.max(visible.top, scrollportTop);
          visible.bottom = Math.min(visible.bottom, scrollportTop + ancestor.clientHeight);
        }
      }
      return visible;
    };
    for (let firstIndex = 0; firstIndex < sample.controls.length; firstIndex += 1) {
      const first = sample.controls[firstIndex];
      for (let secondIndex = firstIndex + 1; secondIndex < sample.controls.length; secondIndex += 1) {
        const second = sample.controls[secondIndex];
        const nestedControl = first.containsControlIndexes?.includes(second.controlIndex)
          || second.containsControlIndexes?.includes(first.controlIndex);
        if (nestedControl) continue;
        const firstRect = visibleControlRect(first);
        const secondRect = visibleControlRect(second);
        const overlapWidth = Math.min(firstRect.right, secondRect.right) - Math.max(firstRect.left, secondRect.left);
        const overlapHeight = Math.min(firstRect.bottom, secondRect.bottom) - Math.max(firstRect.top, secondRect.top);
        if (overlapWidth > 1 && overlapHeight > 1) {
          failures.push(`${prefix} has interactive controls overlap (${first.id || `control-${firstIndex}`}, ${second.id || `control-${secondIndex}`}).`);
        }
      }
    }
  }
  if (dialogIds.size < minimumDistinctDialogs) {
    failures.push(`smoke opened fewer than ${minimumDistinctDialogs} distinct dialogs.`);
  }
  for (const expectedDialogId of expectedDialogIds) {
    if (!dialogIds.has(expectedDialogId)) failures.push(`${expectedDialogId} was not observed open by the GUI smoke.`);
  }
  return Object.freeze({ valid: failures.length === 0, failures: Object.freeze(failures),
    observedOpenCount: samples.length, distinctDialogCount: dialogIds.size, samples });
}

export function assessLayoutSamples(samples, minimumWindow = { width: 900, height: 600 }) {
  if (!Array.isArray(samples) || !minimumWindow || !Number.isFinite(minimumWindow.width)
      || !Number.isFinite(minimumWindow.height)) {
    throw new TypeError('Layout samples or minimum Window size are invalid.');
  }
  const failures = [];
  const names = new Set(samples.map((sample) => sample?.name));
  if (!names.has('regular')) failures.push('regular Window layout sample is missing.');
  if (!names.has('minimum')) failures.push('minimum Window layout sample is missing.');
  if (!names.has('regular-settings')) failures.push('regular settings layout sample is missing.');
  if (!names.has('minimum-settings')) failures.push('minimum settings layout sample is missing.');
  if (!names.has('zoom-main')) failures.push('zoom-main Window layout sample is missing.');
  if (!names.has('zoom-main-max-conversation-text')) {
    failures.push('zoom-main-max-conversation-text Window layout sample is missing.');
  }
  if (!names.has('zoom-settings')) failures.push('zoom-settings Window layout sample is missing.');
  for (const name of ['breakpoint-workspace-narrow', 'breakpoint-workspace-wide',
    'breakpoint-composer-narrow', 'breakpoint-composer-wide']) {
    if (!names.has(name)) failures.push(`${name} Window layout sample is missing.`);
  }
  for (const name of ['regular-session-actions', 'minimum-session-actions']) {
    if (!names.has(name)) failures.push(`${name} Window layout sample is missing.`);
  }
  for (const name of ['regular-collapsed', 'minimum-collapsed']) {
    const sample = samples.find((item) => item?.name === name);
    if (!sample) failures.push(`${name} Window layout sample is missing.`);
    else if (!Array.isArray(sample.expandedDetails) || sample.expandedDetails.length !== 0) {
      failures.push(`${name} layout still has expanded disclosure sections.`);
    }
  }

  for (const sample of samples) {
    const prefix = `${sample?.name ?? 'unnamed'} layout`;
    const isSettings = sample.name?.endsWith('-settings') === true;
    if (!Number.isFinite(sample?.window?.width) || !Number.isFinite(sample?.window?.height)
        || !Number.isFinite(sample?.viewport?.width) || !Number.isFinite(sample?.viewport?.height)
        || !Number.isFinite(sample?.document?.clientWidth) || !Number.isFinite(sample?.document?.scrollWidth)
        || !Number.isFinite(sample?.document?.scrollHeight)) {
      failures.push(`${prefix} has incomplete Window, viewport, or document measurements.`);
      continue;
    }
    if (sample.window.width < minimumWindow.width || sample.window.height < minimumWindow.height) {
      failures.push(`${prefix} is below the supported minimum Window size.`);
    }
    if (sample.viewport.width <= 0 || sample.viewport.height <= 0
        || sample.viewport.width > sample.window.width || sample.viewport.height > sample.window.height) {
      failures.push(`${prefix} viewport dimensions do not fit the Window.`);
    }
    if (['minimum', 'minimum-settings', 'minimum-session-actions'].includes(sample.name)
        && (sample.requestedWindow?.width !== minimumWindow.width
        || sample.requestedWindow?.height !== minimumWindow.height
        || sample.window.width > minimumWindow.width + 4 || sample.window.height > minimumWindow.height + 4)) {
      failures.push(`${prefix} did not capture the supported minimum Window size.`);
    }
    const boundaryWidths = { 'breakpoint-workspace-narrow': splitBreakpointWidth - 1,
      'breakpoint-workspace-wide': splitBreakpointWidth,
      'breakpoint-composer-narrow': 480, 'breakpoint-composer-wide': 481 };
    if (Object.hasOwn(boundaryWidths, sample.name) && sample.viewport.width !== boundaryWidths[sample.name]) {
      failures.push(`${prefix} must capture exactly ${boundaryWidths[sample.name]} CSS px.`);
    }
    if (Object.hasOwn(boundaryWidths, sample.name)) {
      const groups = sample.interactionTargets;
      if (!groups || !['buttons', 'disclosures', 'choiceLabels', 'formControls'].every((key) =>
        Number.isInteger(groups[key]?.count) && Number.isInteger(groups[key]?.undersizedCount))) {
        failures.push(`${prefix} is missing measured interaction targets.`);
      } else {
        for (const [key, targets] of Object.entries(groups)) {
          if (targets.count > 0 && targets.undersizedCount > 0) {
            failures.push(`${prefix} ${key} includes targets below the 44 CSS px minimum.`);
          }
        }
      }
    }
    if (sample.name === 'breakpoint-composer-narrow') {
      const help = sample.elements?.sessionSearchHelp;
      const metrics = sample.sessionSearchHelpLayout;
      const syntax = sample.elements?.sessionSearchSyntaxDetails;
      const syntaxMetrics = sample.sessionSearchSyntaxLayout;
      const sidebar = sample.elements?.projectSidebar;
      if (!help || help.visible !== true || !sidebar
          || ![help.left, help.right, help.top, help.bottom, help.width, help.height,
            metrics?.estimatedLineCount, metrics?.clientWidth, metrics?.scrollWidth].every(Number.isFinite)
          || help.width <= 0 || help.height <= 0 || help.left < sidebar.left - 1 || help.right > sidebar.right + 1
          || metrics.estimatedLineCount < 1 || metrics.estimatedLineCount > 8 || metrics.clientWidth <= 0
          || metrics.scrollWidth > metrics.clientWidth + 1) {
        failures.push(`${prefix} concise Session search help must fit its measured width without horizontal overflow.`);
      }
      if (!syntax || syntax.visible !== true || !syntaxMetrics?.tooltipAvailable || syntaxMetrics.visible !== true
          || ![syntaxMetrics.estimatedLineCount, syntaxMetrics.clientWidth, syntaxMetrics.scrollWidth].every(Number.isFinite)
          || syntaxMetrics.estimatedLineCount < 2 || syntaxMetrics.clientWidth <= 0
          || syntaxMetrics.scrollWidth > syntaxMetrics.clientWidth + 1
          || syntax.left < sidebar.left - 1 || syntax.right > sidebar.right + 1) {
        failures.push(`${prefix} expanded Session search syntax must remain reachable within the sidebar without horizontal overflow.`);
      }
    }
    if (sample.document.scrollWidth > sample.document.clientWidth + 1) {
      failures.push(`${prefix} has horizontal overflow (${sample.document.scrollWidth}px > ${sample.document.clientWidth}px).`);
    }
    const expectedLayoutMode = sample.viewport.width >= splitBreakpointWidth ? 'split' : 'stacked';
    if (!isSettings && sample.layoutMode !== expectedLayoutMode) {
      failures.push(`${prefix} viewport requires ${expectedLayoutMode} layout mode; got ${sample.layoutMode ?? 'missing'}.`);
    }
    const workspaceTrackValues = sample.layoutRules?.workspace?.gridTemplateColumns?.match(/-?\d+(?:\.\d+)?px/gu)
      ?.map((track) => Number.parseFloat(track)) ?? [];
    const workspaceGridTracks = workspaceTrackValues.length;
    const expectedWorkspaceGridTracks = expectedLayoutMode === 'split' ? 2 : 1;
    if (!isSettings && (sample.layoutRules?.workspace?.display !== 'grid' || workspaceGridTracks !== expectedWorkspaceGridTracks)) {
      failures.push(`${prefix} workspace grid tracks must match its ${expectedLayoutMode} layout rule.`);
    }
    const mainBounds = sample.elements?.main;
    const projectBounds = sample.elements?.projectSidebar;
    const primaryBounds = sample.elements?.primaryView;
    const columnGap = Number.parseFloat(sample.layoutRules?.workspace?.columnGap);
    const rowGap = Number.parseFloat(sample.layoutRules?.workspace?.rowGap);
    if (!isSettings && expectedLayoutMode === 'split' && workspaceTrackValues.length === 2
        && [mainBounds?.left, mainBounds?.right, mainBounds?.width, projectBounds?.left, projectBounds?.right,
          projectBounds?.width, primaryBounds?.left, primaryBounds?.right, primaryBounds?.width,
          columnGap, rowGap].every(Number.isFinite)) {
      const sidebarTrack = workspaceTrackValues[0];
      const primaryTrack = workspaceTrackValues[1];
      if (sidebarTrack < workspaceGeometry.projectSidebarMinimumRem * workspaceGeometry.rootRemPx - 1
          || sidebarTrack > workspaceGeometry.projectSidebarMaximumRem * workspaceGeometry.rootRemPx + 1) {
        failures.push(`${prefix} projectSidebar track is outside its 18–23 rem width (${sidebarTrack}px).`);
      }
      if (Math.abs(sidebarTrack - projectBounds.width) > 1 || Math.abs(primaryTrack - primaryBounds.width) > 1
          || Math.abs(sidebarTrack + primaryTrack + columnGap - mainBounds.width) > 1) {
        failures.push(`${prefix} computed workspace tracks do not match measured region widths.`);
      }
      if (Math.abs(projectBounds.left - mainBounds.left) > 1
          || Math.abs(primaryBounds.left - projectBounds.right - columnGap) > 1
          || Math.abs(primaryBounds.right - mainBounds.right) > 1
          || Math.abs(primaryBounds.top - projectBounds.top) > 1
          || Math.abs(columnGap - workspaceGeometry.workspaceGapRem * workspaceGeometry.rootRemPx) > 1
          || Math.abs(rowGap - workspaceGeometry.workspaceGapRem * workspaceGeometry.rootRemPx) > 1
          || primaryTrack < minimumPrimaryTrackWidth - 1) {
        failures.push(`${prefix} split workspace regions do not satisfy the measured width and gap relationships.`);
      }
    } else if (!isSettings && expectedLayoutMode === 'stacked' && workspaceTrackValues.length === 1
        && [mainBounds?.width, projectBounds?.width, primaryBounds?.width, columnGap, rowGap].every(Number.isFinite)) {
      if (Math.abs(workspaceTrackValues[0] - mainBounds.width) > 1
          || Math.abs(projectBounds.width - mainBounds.width) > 1
          || Math.abs(primaryBounds.width - mainBounds.width) > 1
          || Math.abs(projectBounds.left - mainBounds.left) > 1
          || Math.abs(projectBounds.right - mainBounds.right) > 1
          || Math.abs(primaryBounds.left - mainBounds.left) > 1
          || Math.abs(primaryBounds.right - mainBounds.right) > 1
          || Math.abs(primaryBounds.top - projectBounds.bottom - rowGap) > 1
          || Math.abs(rowGap - workspaceGeometry.workspaceGapRem * workspaceGeometry.rootRemPx) > 1) {
        failures.push(`${prefix} stacked workspace regions must fill the main column and preserve the measured row gap.`);
      }
    }
    if (sample.name?.startsWith('zoom-')) {
      if (sample.zoomFactor !== 2) failures.push(`${prefix} must record a measured 200 percent WebContents zoom factor.`);
      if (sample.viewport.width > 500) failures.push(`${prefix} viewport did not contract to the expected 200 percent zoom range.`);
      if (sample.layoutMode !== 'stacked') failures.push(`${prefix} 200 percent zoom must use the stacked workspace layout.`);
    }
    if (sample.name === 'zoom-main-max-conversation-text'
        && (sample.conversationFontScalePercent !== 140 || sample.zoomFactor !== 2
          || !Number.isFinite(sample.conversationFontSizePx)
          || Math.abs(sample.conversationFontSizePx - 19.6) > 0.05
          || sample.viewport.width !== 443 || sample.viewport.height !== 269)) {
      failures.push(`${prefix} must measure 19.6 CSS px conversation text at 140 percent and 200 percent zoom in a 443 by 269 CSS px viewport.`);
    }
    if (!sample.name?.endsWith('-settings') && sample.name === 'zoom-main-max-conversation-text') {
      const typography = sample.conversationTypography;
      if (!typography || ![typography.fontSizePx, typography.widthPercent, typography.maxWidthPx,
        typography.containerWidthPx, typography.renderedWidthPx, typography.requestWidthPx].every(Number.isFinite)
          || typography.fontSizePx <= 0 || typography.widthPercent < 25 || typography.widthPercent > 100
          || typography.maxWidthPx <= 0 || typography.containerWidthPx <= 0 || typography.renderedWidthPx <= 0
          || !/^\d+(?:\.\d+)?ch$/u.test(typography.maxWidthCssValue ?? '')
          || Math.abs(Number.parseFloat(typography.maxWidthCssValue) - 72 * typography.widthPercent / 100) > 0.01
          || Math.abs(typography.renderedWidthPx - typography.containerWidthPx) > 2
          || typography.requestWidthPx <= 0 || typography.requestWidthPx > typography.maxWidthPx + 1
          || typography.requestWidthPx > typography.containerWidthPx * Math.min(0.75, typography.widthPercent / 100) + 1) {
        failures.push(`${prefix} conversation text width exceeds its measured 72ch and user width limits or is missing measurements.`);
      }
    }
    if (sample.name === 'zoom-main-max-conversation-text') {
      const probe = sample.conversationTextProbe;
      if (!probe) {
        failures.push(`${prefix} conversation text probe is missing.`);
      } else if (!Number.isFinite(probe.textLength) || probe.textLength < 256
          || !Number.isFinite(probe.fontSizePx) || Math.abs(probe.fontSizePx - 19.6) > 0.05
          || !Number.isFinite(probe.containerWidth) || probe.containerWidth <= 0
          || !Number.isFinite(probe.clientWidth) || probe.clientWidth <= 0
          || !Number.isFinite(probe.scrollWidth) || probe.scrollWidth > probe.clientWidth + 1
          || !Number.isFinite(probe.visualLineCount) || probe.visualLineCount < 2) {
        failures.push(`${prefix} conversation text probe must wrap within its content width without horizontal overflow.`);
      }
    }
    if (isSettings) {
      if (!sample.activeSettingsPage) failures.push(`${prefix} is missing the selected Settings drawer page.`);
      if (sample.elements?.composer?.visible === true) failures.push(`${prefix} composer remains visible outside the active view.`);
      for (const selector of ['projectSidebar', 'projectTitle', 'projectList', 'primaryView', 'conversationPanel',
        'conversationEntries', 'composerTools', 'composer', 'submit']) {
        if (sample.elements?.[selector]?.visible === true) failures.push(`${prefix} ${selector} remains visible outside the active Settings view.`);
      }
    } else {
      const composerGridTracks = sample.layoutRules?.composer?.gridTemplateColumns?.match(/-?\d+(?:\.\d+)?px/gu)?.length;
      const expectedComposerGridTracks = sample.viewport.width <= 480 ? 1 : 2;
      if (sample.layoutRules?.composer?.display !== 'grid' || composerGridTracks !== expectedComposerGridTracks) {
        failures.push(`${prefix} composer grid tracks must match its responsive width rule.`);
      }
    }

    const elementsToCheck = isSettings ? settingsElements : requiredElements;
    for (const selector of elementsToCheck) {
      const bounds = sample.elements?.[selector];
      if (!bounds || bounds.visible !== true || !Number.isFinite(bounds.left) || !Number.isFinite(bounds.right)
          || !Number.isFinite(bounds.top) || !Number.isFinite(bounds.bottom)
          || bounds.width <= 0 || (bounds.height <= 0 && selector !== 'conversationEntries')) {
        failures.push(`${prefix} is missing visible layout bounds for ${selector}.`);
        continue;
      }
      if (bounds.left < -1 || bounds.right > sample.viewport.width + 1) {
        failures.push(`${prefix} ${selector} extends beyond the horizontal viewport.`);
      }
      const projectListHasMeasuredScrollPath = selector === 'projectList'
        && hasUsableProjectSidebarScrollPath(bounds, sample.elements?.projectSidebar);
      if (bounds.top < -1 || (bounds.bottom > sample.document.scrollHeight + 1 && !projectListHasMeasuredScrollPath)) {
        failures.push(`${prefix} ${selector} extends beyond the scrollable document.`);
      }
    }

    const sessionRow = sample.elements?.sessionRow;
    if (!isSettings && (!sessionRow || !Number.isFinite(sessionRow.left) || !Number.isFinite(sessionRow.right)
        || !Number.isFinite(sessionRow.top) || !Number.isFinite(sessionRow.bottom)
        || sessionRow.width <= 0 || sessionRow.height <= 0)) {
      failures.push(`${prefix} is missing actual sessionRow bounds.`);
    } else if (!isSettings) {
      if (typeof sessionRow.actionsOpen !== 'boolean') {
        failures.push(`${prefix} is missing the actual session action disclosure state.`);
      }
      for (const name of ['select']) {
        const control = sessionRow.controls?.[name];
        if (!control || ![control.left, control.right, control.top, control.bottom].every(Number.isFinite)) {
          failures.push(`${prefix} is missing actual sessionRow ${name} control bounds.`);
          continue;
        }
        if (control.left < sessionRow.left - 1 || control.right > sessionRow.right + 1
            || control.top < sessionRow.top - 1 || control.bottom > sessionRow.bottom + 1) {
          failures.push(`${prefix} sessionRow ${name} control is outside its row.`);
        }
      }
      const classificationLayout = sessionRow.classificationLayout;
      const statusControl = sessionRow.controls?.status;
      const priorityControl = sessionRow.controls?.priority;
      if (!sessionRow.actionsOpen) {
        if ([statusControl, priorityControl].some((control) => control?.width > 0 && control?.height > 0)) {
          failures.push(`${prefix} exposes classification controls while the actions popover is closed.`);
        }
      } else {
        const bounds = sessionRow.actionsPopover;
        if (classificationLayout?.display !== 'grid'
            || ![bounds?.left, bounds?.right, bounds?.top, bounds?.bottom, classificationLayout.gap].every(Number.isFinite)
            || bounds.right <= bounds.left || bounds.bottom <= bounds.top || classificationLayout.gap < 0) {
          failures.push(`${prefix} is missing the measured overlay region for classification controls.`);
        } else if ([statusControl, priorityControl].some((control) => !control
            || control.left < bounds.left - 1 || control.right > bounds.right + 1
            || control.top < bounds.top - 1 || control.bottom > bounds.bottom + 1)) {
          failures.push(`${prefix} classification controls extend beyond their measured overlay region.`);
        }
      }
      const interactive = sessionRow.interactive;
      const minimumInteractive = 2;
      if (!Array.isArray(interactive) || interactive.length < minimumInteractive) {
        failures.push(`${prefix} is missing actual interactive sessionRow control bounds for its disclosure state.`);
      } else {
        interactive.forEach((control, index) => {
          if (!control || ![control.left, control.right, control.top, control.bottom].every(Number.isFinite)
              || control.right <= control.left || control.bottom <= control.top) {
            failures.push(`${prefix} has invalid sessionRow interactive control ${index}.`);
            return;
          }
          if (control.left < sessionRow.left - 1 || control.right > sessionRow.right + 1
              || control.top < sessionRow.top - 1 || control.bottom > sessionRow.bottom + 1) {
            failures.push(`${prefix} sessionRow interactive control ${index} is outside its row.`);
          }
          for (let otherIndex = 0; otherIndex < index; otherIndex += 1) {
            const other = interactive[otherIndex];
            if (other && control.left < other.right - 1 && other.left < control.right - 1
                && control.top < other.bottom - 1 && other.top < control.bottom - 1) {
              const selection = other.role === 'session-selection' ? other
                : control.role === 'session-selection' ? control : null;
              const actions = other.role === 'session-actions-trigger' ? other
                : control.role === 'session-actions-trigger' ? control : null;
              const reservedTrailingOverlay = selection && actions && Number.isFinite(selection.contentEndInset)
                && selection.contentEndInset >= actions.right - actions.left - 1
                && actions.left >= selection.right - selection.contentEndInset - 1
                && actions.right <= selection.right + 1;
              if (!reservedTrailingOverlay) failures.push(`${prefix} sessionRow controls overlap (${otherIndex}, ${index}).`);
            }
          }
        });
      }
    }

    if (!isSettings && sample.name?.endsWith('-collapsed') && sessionRow?.actionsOpen !== false) {
      failures.push(`${prefix} must capture a collapsed sessionRow action disclosure.`);
    }
    if (!isSettings && sample.name?.endsWith('-session-actions') && sessionRow?.actionsOpen !== true) {
      failures.push(`${prefix} must capture an expanded sessionRow action disclosure.`);
    }

    if (isSettings) {
      const settingOrder = ['settingsSearch', 'activeSettingsContent'];
      for (let index = 1; index < settingOrder.length; index += 1) {
        const previous = sample.elements?.[settingOrder[index - 1]];
        const current = sample.elements?.[settingOrder[index]];
        if (Number.isFinite(previous?.top) && Number.isFinite(current?.top) && current.top < previous.bottom) {
          failures.push(`${prefix} has an invalid settings vertical order or overlap between ${settingOrder[index - 1]} and ${settingOrder[index]}.`);
        }
      }
      if (sample.activeSettingsPage === 'generation') {
        const panel = sample.elements?.settingsPanel;
        const content = sample.elements?.activeSettingsContent;
        const fields = sample.elements?.modelParameterEditor;
        if (!fields?.visible || !content?.visible) failures.push(`${prefix} generation page is missing its model parameter editor.`);
        else if (panel && Number.isFinite(panel.width) && Number.isFinite(fields.width)
            && fields.width < Math.min(320, panel.width * 0.55)) {
          failures.push(`${prefix} modelParameterEditor has insufficient usable width in settingsPanel.`);
        }
        if (content && fields && Number.isFinite(content.left) && Number.isFinite(content.right)
            && Number.isFinite(content.top) && Number.isFinite(content.bottom)
            && (fields.left < content.left - 1 || fields.right > content.right + 1
              || fields.top < content.top || fields.bottom > content.bottom)) {
          failures.push(`${prefix} modelParameterEditor must remain inside the active generation settings content.`);
        }
      }
    }

    const orderGroups = isSettings
      ? [['settingsSearch', 'activeSettingsContent']]
      : (sample.layoutMode === 'split'
        ? [['projectTitle', 'projectList'], ['conversationPanel', 'conversationEntries', 'composer', 'submit', 'composerTools']]
        : [['projectTitle', 'projectList'], ['conversationPanel', 'conversationEntries', 'composer', 'submit', 'composerTools']]);
    for (const group of orderGroups) {
      const presentInOrder = group.every((selector) => Number.isFinite(sample.elements?.[selector]?.top));
      if (presentInOrder) {
        for (let index = 1; index < group.length; index += 1) {
          const previous = sample.elements[group[index - 1]];
          const current = sample.elements[group[index]];
          if (current.top < previous.top) {
            failures.push(`${prefix} has an unexpected vertical order between ${group[index - 1]} and ${group[index]}.`);
          }
        }
      }
    }
    if (!isSettings && sample.layoutMode === 'split') {
      const projects = sample.elements?.projectSidebar;
      const work = sample.elements?.primaryView;
      if (!projects || !work || !Number.isFinite(projects.right) || !Number.isFinite(work.left)
          || work.left <= projects.right) {
        failures.push(`${prefix} split layout must place primaryView to the right of projectSidebar.`);
      }
      const projectList = sample.elements?.projectList;
      if (projects && projectList && Number.isFinite(projects.bottom) && Number.isFinite(projectList.bottom)
          && projectList.bottom > projects.bottom + 1) {
        if (!hasUsableProjectSidebarScrollPath(projectList, projects)) {
          failures.push(`${prefix} clipped projectList has no measurable project-sidebar scroll path.`);
        }
      }
    } else if (!isSettings && sample.layoutMode === 'stacked') {
      const projects = sample.elements?.projectSidebar;
      const work = sample.elements?.primaryView;
      if (!projects || !work || !Number.isFinite(projects.bottom) || !Number.isFinite(work.top)
          || work.top < projects.bottom) {
        failures.push(`${prefix} stacked layout must place primaryView below projectSidebar.`);
      }
      if (projects && Number.isFinite(projects.height) && Number.isFinite(sample.viewport?.height)
          && projects.height > sample.viewport.height * 0.4 + 1) {
        failures.push(`${prefix} stacked projectSidebar exceeds its viewport height budget.`);
      }
    }
    const projects = sample.elements?.projectSidebar;
    const projectList = sample.elements?.projectList;
    if (!isSettings && projects && projectList && Number.isFinite(projects.bottom) && Number.isFinite(projectList.bottom)
        && projectList.bottom > projects.bottom + 1) {
      if (!hasUsableProjectSidebarScrollPath(projectList, projects)) {
        failures.push(`${prefix} clipped projectList has no measurable project-sidebar scroll path.`);
      }
    }
    const composer = sample.elements?.composer;
    const submit = sample.elements?.submit;
    if (composer && submit && [composer.left, composer.right, composer.top, composer.bottom,
      submit.left, submit.right, submit.top, submit.bottom].every(Number.isFinite)) {
      const overlaps = composer.left < submit.right && submit.left < composer.right
        && composer.top < submit.bottom && submit.top < composer.bottom;
      if (overlaps) failures.push(`${prefix} composer and submit controls overlap.`);
      if (submit.top > composer.bottom + 56) {
        failures.push(`${prefix} submit action is too far from the composer.`);
      }
    }
    const composerTools = sample.elements?.composerTools;
    if (composerTools && composer && Number.isFinite(composerTools.top) && Number.isFinite(composer.top)
        && (composerTools.top < composer.bottom || (submit && composerTools.top < submit.bottom))) {
      failures.push(`${prefix} composerTools overlaps or precedes the composer or submit action.`);
    }
  }

  for (const width of ['regular', 'minimum']) {
    const collapsed = samples.find((sample) => sample?.name === `${width}-collapsed`)?.elements?.sessionRow;
    const expanded = samples.find((sample) => sample?.name === `${width}-session-actions`)?.elements?.sessionRow;
    if (!collapsed || !expanded || !Number.isFinite(collapsed.height) || !Number.isFinite(expanded.height)) continue;
    if (collapsed.height > 240) {
      failures.push(`${width}-collapsed layout sessionRow exceeds the 240 DIP compact-height budget (${collapsed.height}px).`);
    }
    if (Math.abs(collapsed.height - expanded.height) > 1) {
      failures.push(`${width}-session-actions popover changes the sessionRow height.`);
    }
    if (!Array.isArray(collapsed.interactive) || collapsed.interactive.map((control) => control.role).join(',')
        !== 'session-selection,session-quick-create,session-actions-trigger') {
      failures.push(`${width}-collapsed layout sessionRow must include selection, creation, and action disclosure.`);
    }
    if (!Array.isArray(collapsed.interactive) || !Array.isArray(expanded.interactive)
        || expanded.interactive.length !== collapsed.interactive.length) {
      failures.push(`${width}-session-actions popover changes the sessionRow's inline controls.`);
    }
  }

  return Object.freeze({ valid: failures.length === 0, failures: Object.freeze(failures), snapshots: samples });
}

export function assessSearchInputLayouts(samples) {
  if (!Array.isArray(samples)) throw new TypeError('Search input layout samples must be an array.');
  const failures = [];
  const requiredNames = ['regular', 'minimum', 'regular-settings', 'minimum-settings', 'zoom-main', 'zoom-settings'];
  const names = new Set(samples.map((sample) => sample?.name));
  for (const name of requiredNames) {
    if (!names.has(name)) failures.push(`${name} search input layout sample is missing.`);
  }
  const isRect = (value) => value && ['left', 'right', 'top', 'bottom', 'width', 'height']
    .every((key) => Number.isFinite(value[key]));
  for (const sample of samples) {
    const prefix = `${sample?.name ?? 'unnamed'} search input layout`;
    const viewport = sample?.viewport;
    const document = sample?.document;
    if (![viewport?.width, viewport?.height, document?.scrollHeight, document?.scrollWidth]
      .every(Number.isFinite)) {
      failures.push(`${prefix} is missing viewport or document measurements.`);
      continue;
    }
    const settingsView = sample.name.endsWith('-settings');
    for (const [name, expectedVisible] of [['session', !settingsView], ['settings', settingsView]]) {
      const field = sample.searchInputs?.[name];
      const fieldPrefix = `${prefix} ${name}`;
      if (!field || field.visible !== expectedVisible) {
        failures.push(`${fieldPrefix} must be ${expectedVisible ? 'visible' : 'hidden'} in this view.`);
        continue;
      }
      if (!expectedVisible) continue;
      if (!isRect(field.rect) || !isRect(field.icon) || !isRect(field.input)
          || field.display !== 'grid' || field.gridTrackCount !== 2
          || field.iconHiddenFromAccessibility !== true) {
        failures.push(`${fieldPrefix} is missing its visible Grid, icon, input, or accessibility measurements.`);
        continue;
      }
      if (field.rect.width <= 0 || field.rect.left < -1 || field.rect.right > viewport.width + 1
          || field.rect.top < 0 || field.rect.bottom > document.scrollHeight + 1
          || field.input.left < field.rect.left - 1 || field.input.right > field.rect.right + 1
          || field.input.top < field.rect.top - 1 || field.input.bottom > field.rect.bottom + 1
          || field.icon.left < field.rect.left - 1 || field.icon.right > field.rect.right + 1
          || field.icon.top < field.rect.top - 1 || field.icon.bottom > field.rect.bottom + 1
          || field.input.width <= 0 || field.input.height <= 0 || field.icon.width <= 0 || field.icon.height <= 0) {
        failures.push(`${fieldPrefix} extends outside its field or measured document.`);
      }
      const fieldCenterY = (field.rect.top + field.rect.bottom) / 2;
      const inputCenterY = (field.input.top + field.input.bottom) / 2;
      const iconCenterY = (field.icon.top + field.icon.bottom) / 2;
      if (Math.abs(inputCenterY - fieldCenterY) > 1 || Math.abs(iconCenterY - fieldCenterY) > 1) {
        failures.push(`${fieldPrefix} contents must be vertically contained and centered in the shared field.`);
      }
      if (field.input.height < 44 - 0.5) failures.push(`${fieldPrefix} input target is below 44 CSS px.`);
      if (field.icon.right > field.input.left + 1) failures.push(`${fieldPrefix} icon and input overlap.`);
      if (field.input.left <= field.icon.left) failures.push(`${fieldPrefix} icon must precede the input in the first Grid column.`);
      if (field.gridTrackCount !== 2) failures.push(`${fieldPrefix} must use exactly two Grid columns.`);
    }
  }
  return Object.freeze({ valid: failures.length === 0, failures: Object.freeze(failures), samples });
}

export function assessZoomSessionRow(sample) {
  const failures = [];
  const sidebar = sample?.sidebar;
  const projectRow = sample?.projectRow;
  const sessionRow = sample?.sessionRow;
  const isRect = (value) => value && [value.left, value.right, value.top, value.bottom].every(Number.isFinite)
    && value.right >= value.left && value.bottom >= value.top;
  if (!isRect(sidebar) || !isRect(projectRow) || !isRect(sessionRow)) {
    return Object.freeze({ valid: false, failures: Object.freeze(['200% zoom is missing sidebar, project row, or Session row bounds.']) });
  }
  if (sessionRow.left < sidebar.left - 1 || sessionRow.right > sidebar.right + 1
      || sessionRow.left < projectRow.left - 1 || sessionRow.right > projectRow.right + 1) {
    failures.push('200% zoom Session row is outside its sidebar or Project row.');
  }
  if (!Array.isArray(sessionRow.controls) || sessionRow.controls.length < 2) {
    failures.push('200% zoom Session row is missing its selection action or collapsed actions disclosure.');
    return Object.freeze({ valid: false, failures: Object.freeze(failures) });
  }
  if (!sessionRow.controls.some((control) => control.role === 'session-selection')
      || !sessionRow.controls.some((control) => control.role === 'session-actions-trigger')) {
    failures.push('200% zoom Session row must retain a selection button and an actions disclosure entry point.');
  }
  const scrollPath = sessionRow.scrollPath;
  if (!isRect(scrollPath?.scrollport) || !Number.isFinite(scrollPath.scrollTop)
      || !Number.isFinite(scrollPath.maxScrollTop) || scrollPath.maxScrollTop < 0
      || scrollPath.scrollTop < 0 || scrollPath.scrollTop > scrollPath.maxScrollTop + 1) {
    failures.push('200% zoom Session row is missing its measurable sidebar scroll path.');
  } else if (scrollPath.scrollport.left < sidebar.left - 1 || scrollPath.scrollport.right > sidebar.right + 1
      || scrollPath.scrollport.top < sidebar.top - 1 || scrollPath.scrollport.bottom > sidebar.bottom + 1) {
    failures.push('200% zoom Session sidebar scrollport is outside its visible sidebar.');
  }
  for (let index = 0; index < sessionRow.controls.length; index += 1) {
    const control = sessionRow.controls[index];
    if (!isRect(control)) {
      failures.push(`200% zoom Session control ${index} has invalid bounds.`);
      continue;
    }
    if (control.left < sessionRow.left - 1 || control.right > sessionRow.right + 1
        || control.top < sessionRow.top - 1 || control.bottom > sessionRow.bottom + 1
        || control.left < sidebar.left - 1 || control.right > sidebar.right + 1) {
      failures.push(`200% zoom Session control ${index} is outside its row or sidebar.`);
    }
    for (let other = 0; other < index; other += 1) {
      const prior = sessionRow.controls[other];
      if (!isRect(prior)) continue;
      if (control.left < prior.right - 1 && control.right > prior.left + 1
          && control.top < prior.bottom - 1 && control.bottom > prior.top + 1) {
        const selection = prior.role === 'session-selection' ? prior : control.role === 'session-selection' ? control : null;
        const actions = prior.role === 'session-actions-trigger' ? prior
          : control.role === 'session-actions-trigger' ? control : null;
        const reservedTrailingOverlay = selection && actions && Number.isFinite(selection.contentEndInset)
          && selection.contentEndInset >= actions.right - actions.left - 1
          && actions.left >= selection.right - selection.contentEndInset - 1
          && actions.right <= selection.right + 1;
        if (!reservedTrailingOverlay) failures.push(`200% zoom Session controls overlap (${other}, ${index}).`);
      }
    }
    const controlHeight = Number.isFinite(control.height) ? control.height : control.bottom - control.top;
    if (isRect(scrollPath?.scrollport) && Number.isFinite(scrollPath.scrollTop)
        && Number.isFinite(scrollPath.maxScrollTop) && controlHeight <= scrollPath.scrollport.bottom - scrollPath.scrollport.top + 1) {
      const contentTop = control.top - scrollPath.scrollport.top + scrollPath.scrollTop;
      const minScrollTop = Math.max(0, contentTop + controlHeight - (scrollPath.scrollport.bottom - scrollPath.scrollport.top));
      const maxScrollTop = Math.min(scrollPath.maxScrollTop, contentTop);
      if (minScrollTop > maxScrollTop + 1) {
        failures.push(`200% zoom Session control ${index} cannot be reached inside the sidebar scroll range.`);
      }
    } else if (isRect(scrollPath?.scrollport)) {
      failures.push(`200% zoom Session control ${index} is taller than the sidebar scrollport.`);
    }
  }
  const reachability = sessionRow.reachability;
  if (!Array.isArray(reachability) || reachability.length < 2) {
    failures.push('200% zoom Session row is missing actual first/last operation scroll reachability samples.');
  } else {
    for (const index of [0, sessionRow.controls.length - 1]) {
      const observation = reachability.find((candidate) => candidate?.controlIndex === index);
      if (!observation || !isRect(observation.scrollport) || !isRect(observation.control)
          || !Number.isFinite(observation.scrollTop) || !Number.isFinite(observation.maxScrollTop)
          || observation.scrollTop < 0 || observation.scrollTop > observation.maxScrollTop + 1) {
        failures.push(`200% zoom Session control ${index} has no valid actual scroll reachability sample.`);
        continue;
      }
      if (observation.control.left < observation.scrollport.left - 1 || observation.control.right > observation.scrollport.right + 1
          || observation.control.top < observation.scrollport.top - 1 || observation.control.bottom > observation.scrollport.bottom + 1) {
        failures.push(`200% zoom Session control ${index} is not reachable inside the sidebar scrollport.`);
      }
      if (!isRect(scrollPath?.scrollport) || !Number.isFinite(scrollPath.scrollTop) || !Number.isFinite(scrollPath.maxScrollTop)) continue;
      const baseline = sessionRow.controls[index];
      const expectedTop = baseline.top - (observation.scrollTop - scrollPath.scrollTop);
      if (Math.abs(observation.control.top - expectedTop) > 1
          || Math.abs(observation.maxScrollTop - scrollPath.maxScrollTop) > 1
          || Math.abs(observation.scrollport.top - scrollPath.scrollport.top) > 1
          || Math.abs(observation.scrollport.bottom - scrollPath.scrollport.bottom) > 1) {
        failures.push(`200% zoom Session control ${index} does not match the measured scroll displacement.`);
      }
    }
  }
  return Object.freeze({ valid: failures.length === 0, failures: Object.freeze(failures) });
}
