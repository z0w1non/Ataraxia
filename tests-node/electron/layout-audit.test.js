import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { assessDialogLayoutSamples, assessLayoutSamples, assessOpenedDialogSamples, assessSearchInputLayouts, assessZoomSessionRow } from './layout-audit.js';

function dialogSnapshot(name, viewport, dialog, cancel, confirm, zoomFactor = 1) {
  return { name, viewport, zoomFactor, dialog: { ...dialog, scroll: { clientHeight: 220, scrollHeight: 240 } }, cancel, confirm };
}

function completeDialogSnapshots() {
  const regular = { left: 150, right: 750, top: 120, bottom: 520 };
  const cancel = { left: 180, right: 320, top: 430, bottom: 474, reachable: true, scrollTop: 0 };
  const confirm = { left: 330, right: 470, top: 430, bottom: 474, reachable: true, scrollTop: 0 };
  const zoom = dialogSnapshot('zoom-project-delete-dialog', { width: 443, height: 269 },
    { left: 24, right: 419, top: 24, bottom: 245 },
    { left: 40, right: 150, top: 181, bottom: 225, reachable: true, scrollTop: 0 },
    { left: 160, right: 403, top: 181, bottom: 225, reachable: true, scrollTop: 0 }, 2);
  Object.assign(zoom, { cancelFocusedInitially: true, cancelledWithEscape: true, focusReturned: true });
  const expandedComposer = dialogSnapshot('zoom-expanded-composer-dialog', { width: 443, height: 269 },
    { left: 24, right: 419, top: 16, bottom: 253 }, null, null, 2);
  Object.assign(expandedComposer, { close: { left: 340, right: 395, top: 195, bottom: 239, reachable: true },
    focusReturned: true, draftRestored: true });
  return [dialogSnapshot('regular-session-tags-dialog', { width: 900, height: 600 }, regular, cancel, confirm),
    dialogSnapshot('minimum-session-tags-dialog', { width: 886, height: 538 }, regular, cancel, confirm),
    zoom, expandedComposer];
}

test('高倍率のProject削除dialogを実測し、viewport内の取消・確定標的を必須にする', () => {
  const samples = completeDialogSnapshots();
  assert.equal(assessDialogLayoutSamples(samples).valid, true);
  assert.ok(assessDialogLayoutSamples(samples.slice(0, 2)).failures
    .includes('zoom-project-delete-dialog dialog sample is missing.'));
  const unreachable = completeDialogSnapshots();
  unreachable[2].confirm.reachable = false;
  assert.ok(assessDialogLayoutSamples(unreachable).failures
    .some((failure) => failure.includes('zoom-project-delete-dialog dialog layout confirm operation')));
});

test('高倍率のProject削除dialogで取消・確定標的が重なる場合は拒否する', () => {
  const samples = completeDialogSnapshots();
  samples[2].confirm.left = samples[2].cancel.left + 20;
  samples[2].confirm.right = samples[2].cancel.right + 20;
  const result = assessDialogLayoutSamples(samples);
  assert.ok(result.failures.some((failure) => failure.includes('zoom-project-delete-dialog dialog layout operations overlap')));
});

test('200%の拡大Composer dialogはviewport内に収まり閉じる操作へ到達できる', () => {
  const samples = completeDialogSnapshots();
  assert.equal(assessDialogLayoutSamples(samples).valid, true);
  const expanded = samples.find((sample) => sample.name === 'zoom-expanded-composer-dialog');
  expanded.dialog.right = 454;
  assert.ok(assessDialogLayoutSamples(samples).failures
    .some((failure) => failure.includes('zoom-expanded-composer-dialog dialog layout extends beyond the viewport')));
  const missingClose = completeDialogSnapshots();
  missingClose.find((sample) => sample.name === 'zoom-expanded-composer-dialog').close.reachable = false;
  assert.ok(assessDialogLayoutSamples(missingClose).failures
    .some((failure) => failure.includes('zoom-expanded-composer-dialog dialog layout close operation')));
  const changedDraft = completeDialogSnapshots();
  changedDraft.find((sample) => sample.name === 'zoom-expanded-composer-dialog').draftRestored = false;
  assert.ok(assessDialogLayoutSamples(changedDraft).failures
    .some((failure) => failure.includes('close, restore focus, and preserve the original draft')));
});

function openedDialogObservation(dialogId, left = 100) {
  return { dialogId, sampledOpen: true, rootLayered: true, focusedElementInDialog: true, viewport: { width: 900, height: 600 },
    dialog: { rect: { left, right: left + 500, top: 50, bottom: 450 },
      appearance: { backgroundColor: 'rgb(36, 36, 36)', color: 'rgb(245, 245, 245)',
        borderTopColor: 'rgb(102, 102, 102)', borderTopWidth: 1, borderTopStyle: 'solid',
        borderTopLeftRadius: '12px', boxSizing: 'border-box',
        padding: [20, 20, 20, 20], backdropBackgroundColor: 'rgba(0, 0, 0, 0.68)' },
      scroll: { clientWidth: 498, scrollWidth: 498, clientHeight: 398, scrollHeight: 420, scrollTop: 0 } },
    controls: [{ tag: 'button', disabled: false, rect: { left: left + 300, right: left + 400,
      top: 390, bottom: 434, width: 100, height: 44 }, scrollAncestors: [{
      rect: { left: left + 1, right: left + 499, top: 51, bottom: 449 },
      overflowX: 'hidden', clientLeft: 0, clientWidth: 498, scrollWidth: 498, scrollLeft: 0,
      overflowY: 'auto', clientTop: 0, clientHeight: 398, scrollHeight: 420, scrollTop: 0,
    }] }] };
}

test('smoke中に開いた全dialogのviewport矩形・scroll寸法・操作標的を監査する', () => {
  const observations = Array.from({ length: 10 }, (_, index) => openedDialogObservation(`dialog-${index}`));
  assert.equal(assessOpenedDialogSamples(observations).valid, true);
  const outsideViewport = observations.map((sample) => ({ ...sample, dialog: { ...sample.dialog,
    rect: { ...sample.dialog.rect, right: sample.viewport.width + 2 } } }));
  assert.ok(assessOpenedDialogSamples(outsideViewport).failures
    .some((failure) => failure.includes('extends beyond the viewport')));
  const undersizedButton = observations.map((sample) => ({ ...sample, controls: [{ ...sample.controls[0],
    rect: { ...sample.controls[0].rect, width: 43, right: sample.controls[0].rect.left + 43 } }] }));
  assert.ok(assessOpenedDialogSamples(undersizedButton).failures
    .some((failure) => failure.includes('button target is below 44 CSS px')));
});

test('全dialogの実computed styleが共通surface・余白・scrim契約を満たす', () => {
  const observations = Array.from({ length: 10 }, (_, index) => openedDialogObservation(`dialog-${index}`));
  assert.equal(assessOpenedDialogSamples(observations).valid, true);
  const missing = observations.map((sample) => structuredClone(sample));
  delete missing[3].dialog.appearance;
  assert.ok(assessOpenedDialogSamples(missing).failures
    .some((failure) => failure.includes('missing computed appearance')));
  const themed = observations.map((sample) => structuredClone(sample));
  themed[4].dialog.appearance.backgroundColor = 'rgb(255, 255, 255)';
  themed[4].dialog.appearance.color = 'rgb(23, 23, 23)';
  themed[4].dialog.appearance.borderTopColor = 'rgb(128, 128, 128)';
  themed[4].dialog.appearance.borderTopWidth = 0.666667;
  assert.equal(assessOpenedDialogSamples(themed).valid, true,
    'theme-specific surface and text colors may differ while shared shape and spacing remain consistent');
  const inconsistent = observations.map((sample) => structuredClone(sample));
  inconsistent[4].dialog.appearance.padding[0] = 8;
  assert.ok(assessOpenedDialogSamples(inconsistent).failures
    .some((failure) => failure.includes('shared appearance differs')));
});

test('全dialogを開いた後の実focusがdialog内に入ることを要求する', () => {
  const observations = Array.from({ length: 10 }, (_, index) => openedDialogObservation(`dialog-${index}`));
  assert.equal(assessOpenedDialogSamples(observations).valid, true);
  observations[2].focusedElementInDialog = false;
  assert.ok(assessOpenedDialogSamples(observations).failures
    .some((failure) => failure.includes('focus is not contained in the open dialog')));
});

test('dialog内で独立した操作要素の実矩形が重なる場合は配置不正として拒否する', () => {
  const observations = Array.from({ length: 10 }, (_, index) => openedDialogObservation(`dialog-${index}`));
  observations[0].controls.push({ id: 'overlapping-input', tag: 'input', disabled: false,
    rect: { left: 395, right: 495, top: 410, bottom: 454, width: 100, height: 44 }, scrollAncestors: [] });
  const result = assessOpenedDialogSamples(observations);
  assert.ok(result.failures.some((failure) => failure.includes('interactive controls overlap')),
    '実際のcontrol矩形の共通領域を検出してください');
});

test('横方向だけをclipする祖先は縦方向の操作要素重なりを隠さない', () => {
  const observations = Array.from({ length: 10 }, (_, index) => openedDialogObservation(`axis-clip-overlap-${index}`));
  observations[0].dialog.rect.bottom = 500;
  const horizontalClip = { rect: { left: 200, right: 500, top: 100, bottom: 400 },
    overflowX: 'clip', clientLeft: 0, clientWidth: 300, scrollWidth: 300, scrollLeft: 0,
    overflowY: 'visible', clientTop: 0, clientHeight: 300, scrollHeight: 300, scrollTop: 0 };
  observations[0].controls = [
    { tag: 'button', rect: { left: 300, right: 400, top: 410, bottom: 454, width: 100, height: 44 },
      scrollAncestors: [horizontalClip] },
    { tag: 'input', rect: { left: 350, right: 450, top: 430, bottom: 474, width: 100, height: 44 },
      scrollAncestors: [horizontalClip] },
  ];
  const result = assessOpenedDialogSamples(observations);
  assert.ok(result.failures.some((failure) => failure.includes('interactive controls overlap')),
    'overflow-y: visibleの範囲に実表示される矩形同士の重なりを検出してください');
});

test('縦方向だけをclipする祖先は横方向の操作要素重なりを隠さない', () => {
  const observations = Array.from({ length: 10 }, (_, index) => openedDialogObservation(`axis-clip-overlap-${index}`));
  const verticalClip = { rect: { left: 200, right: 400, top: 100, bottom: 400 },
    overflowX: 'visible', clientLeft: 0, clientWidth: 200, scrollWidth: 200, scrollLeft: 0,
    overflowY: 'clip', clientTop: 0, clientHeight: 300, scrollHeight: 300, scrollTop: 0 };
  observations[0].controls = [
    { tag: 'button', rect: { left: 510, right: 560, top: 200, bottom: 244, width: 50, height: 44 },
      scrollAncestors: [verticalClip] },
    { tag: 'input', rect: { left: 540, right: 590, top: 230, bottom: 274, width: 50, height: 44 },
      scrollAncestors: [verticalClip] },
  ];
  const result = assessOpenedDialogSamples(observations);
  assert.ok(result.failures.some((failure) => failure.includes('interactive controls overlap')),
    'overflow-x: visibleの範囲に実表示される矩形同士の重なりを検出してください');
});

test('dialog内の操作要素が横scroll領域から到達不能なら拒否する', () => {
  const observations = Array.from({ length: 10 }, (_, index) => openedDialogObservation(`dialog-${index}`));
  observations[0].controls[0].rect = { left: 480, right: 560, top: 390, bottom: 434, width: 80, height: 44 };
  observations[0].controls[0].scrollAncestors[0] = {
    rect: { left: 101, right: 500, top: 51, bottom: 449 },
    overflowX: 'hidden', clientLeft: 0, clientWidth: 399, scrollWidth: 399, scrollLeft: 0,
    overflowY: 'auto', clientTop: 0, clientHeight: 398, scrollHeight: 420, scrollTop: 0,
  };
  const result = assessOpenedDialogSamples(observations);
  assert.ok(result.failures.some((failure) => failure.includes('cannot be reached through its measured horizontal scroll range')),
    `横clipで隠れた操作要素を到達可能と誤判定しないでください: ${result.failures.join('; ')}`);
});

test('dialogの入れ子scroll領域は内側を動かして外側clip内へ到達できる配置を許可する', () => {
  const observations = Array.from({ length: 10 }, (_, index) => openedDialogObservation(`nested-scroll-${index}`));
  observations[0].controls[0].rect = { left: 550, right: 600, top: 300, bottom: 344, width: 50, height: 44 };
  observations[0].controls[0].scrollAncestors = [
    { rect: { left: 220, right: 420, top: 100, bottom: 400 },
      overflowX: 'auto', clientLeft: 0, clientWidth: 200, scrollWidth: 400, scrollLeft: 0,
      overflowY: 'hidden', clientTop: 0, clientHeight: 300, scrollHeight: 300, scrollTop: 0 },
    { rect: { left: 150, right: 550, top: 80, bottom: 450 },
      overflowX: 'hidden', clientLeft: 0, clientWidth: 400, scrollWidth: 400, scrollLeft: 0,
      overflowY: 'hidden', clientTop: 0, clientHeight: 370, scrollHeight: 370, scrollTop: 0 },
  ];
  assert.equal(assessOpenedDialogSamples(observations).valid, true,
    '内側scrollを動かせば44pxの操作標的を外側clip内へ表示できる配置を受け入れてください');
});

test('内側scrollの全移動範囲を使っても外側clip内に標的を置けない場合は拒否する', () => {
  const observations = Array.from({ length: 10 }, (_, index) => openedDialogObservation(`nested-unreachable-${index}`));
  observations[0].controls[0].rect = { left: 360, right: 410, top: 300, bottom: 344, width: 50, height: 44 };
  observations[0].controls[0].scrollAncestors = [
    { rect: { left: 220, right: 420, top: 100, bottom: 400 },
      overflowX: 'auto', clientLeft: 0, clientWidth: 200, scrollWidth: 240, scrollLeft: 0,
      overflowY: 'hidden', clientTop: 0, clientHeight: 300, scrollHeight: 300, scrollTop: 0 },
    { rect: { left: 150, right: 350, top: 80, bottom: 450 },
      overflowX: 'hidden', clientLeft: 0, clientWidth: 200, scrollWidth: 200, scrollLeft: 0,
      overflowY: 'hidden', clientTop: 0, clientHeight: 370, scrollHeight: 370, scrollTop: 0 },
  ];
  const result = assessOpenedDialogSamples(observations);
  assert.ok(result.failures.some((failure) => failure.includes('cannot be reached through its measured horizontal scroll range')),
    '内側と外側の両方を同時に満たすscroll位置がない標的を拒否してください');
});

test('dialogの入れ子縦scroll領域も内側操作による外側clipへの到達を考慮する', () => {
  const observations = Array.from({ length: 10 }, (_, index) => openedDialogObservation(`nested-vertical-scroll-${index}`));
  observations[0].controls[0].rect = { left: 300, right: 344, top: 400, bottom: 450, width: 44, height: 50 };
  observations[0].controls[0].scrollAncestors = [
    { rect: { left: 200, right: 500, top: 150, bottom: 300 },
      overflowX: 'hidden', clientLeft: 0, clientWidth: 300, scrollWidth: 300, scrollLeft: 0,
      overflowY: 'auto', clientTop: 0, clientHeight: 150, scrollHeight: 400, scrollTop: 0 },
    { rect: { left: 120, right: 580, top: 100, bottom: 400 },
      overflowX: 'hidden', clientLeft: 0, clientWidth: 460, scrollWidth: 460, scrollLeft: 0,
      overflowY: 'hidden', clientTop: 0, clientHeight: 300, scrollHeight: 300, scrollTop: 0 },
  ];
  assert.equal(assessOpenedDialogSamples(observations).valid, true,
    '内側縦scrollで標的を外側clip内に移動できる配置を許可してください');
});

test('checkboxとradioラベルが最小標的寸法未満なら実測寸法を失敗理由へ含める', () => {
  const sample = openedDialogObservation('checkbox-dialog-0');
  sample.controls = [{ tag: 'label', rect: { left: 200, right: 260, top: 100, bottom: 143, width: 60, height: 43 },
    scrollAncestors: [] }];
  const result = assessOpenedDialogSamples([sample], 1, ['checkbox-dialog-0']);
  assert.ok(result.failures.some((failure) => failure.includes('checkbox or radio label target is below 44 CSS px (60×43)')));
});

test('checkbox/radioの親labelと内部inputは同じ操作領域のため重なりとして拒否しない', () => {
  const observations = Array.from({ length: 10 }, (_, index) => openedDialogObservation(`dialog-${index}`));
  observations[0].controls = [
    { controlIndex: 0, containsControlIndexes: [1], tag: 'label', rect: { left: 150, right: 450,
      top: 300, bottom: 344, width: 300, height: 44 }, scrollAncestors: [] },
    { controlIndex: 1, tag: 'input', type: 'checkbox', rect: { left: 160, right: 180,
      top: 300, bottom: 344, width: 20, height: 44 }, scrollAncestors: [] },
  ];
  assert.equal(assessOpenedDialogSamples(observations).valid, true,
    'DOM包含関係がある親labelと内部inputを二重の標的と数えないこと');
});

test('smokeで開いたdialogの観測漏れと一意dialog数の不足を不合格にする', () => {
  assert.ok(assessOpenedDialogSamples([]).failures.some((failure) => failure.includes('fewer than 10 distinct dialogs')));
  const duplicate = Array.from({ length: 10 }, () => openedDialogObservation('same-dialog'));
  assert.ok(assessOpenedDialogSamples(duplicate).failures.some((failure) => failure.includes('fewer than 10 distinct dialogs')));
  const incomplete = Array.from({ length: 10 }, (_, index) => openedDialogObservation(`dialog-${index}`));
  delete incomplete[0].dialog.scroll.scrollHeight;
  assert.ok(assessOpenedDialogSamples(incomplete).failures.some((failure) => failure.includes('missing viewport, dialog rect, or scroll')));
});

test('静的HTMLにあるすべてのdialogが実際のopen測定へ現れることを要求する', () => {
  const expectedDialogIds = Array.from({ length: 10 }, (_, index) => `dialog-${index}`);
  const observations = expectedDialogIds.map((id) => openedDialogObservation(id));
  assert.equal(assessOpenedDialogSamples(observations, 10, expectedDialogIds).valid, true);
  const missing = assessOpenedDialogSamples(observations.slice(1), 10, expectedDialogIds);
  assert.ok(missing.failures.includes('dialog-0 was not observed open by the GUI smoke.'));
});

test('200%表示では全dialogの狭いviewport実測を要求する', () => {
  const expectedDialogIds = Array.from({ length: 10 }, (_, index) => `dialog-${index}`);
  const regularSamples = expectedDialogIds.map((id) => openedDialogObservation(id));
  const zoomSamples = regularSamples.filter((sample) => sample.viewport.width <= 480 && sample.viewport.height <= 300);
  assert.ok(assessOpenedDialogSamples(zoomSamples, 10, expectedDialogIds).failures
    .includes('dialog-0 was not observed open by the GUI smoke.'));
  const zoomed = regularSamples.map((sample) => ({ ...sample, viewport: { width: 443, height: 269 },
    dialog: { ...sample.dialog, rect: { left: 16, right: 427, top: 24, bottom: 245 } },
    controls: sample.controls.map((control) => ({ ...control,
      rect: { ...control.rect, left: 300, right: 400, top: 190, bottom: 234 },
      scrollAncestors: control.scrollAncestors.map((ancestor) => ({ ...ancestor,
        rect: { left: 17, right: 426, top: 25, bottom: 244 }, clientHeight: 219, scrollHeight: 240,
      })),
    })),
  }));
  assert.equal(assessOpenedDialogSamples(zoomed, 10, expectedDialogIds).valid, true);
});

test('dialog内の操作要素がoverflow領域からscrollで到達可能か計算する', () => {
  const reachabilitySamples = (name) => Array.from({ length: 10 }, (_, index) =>
    openedDialogObservation(`${name}-${index}`));
  const reachable = reachabilitySamples('reachable-dialog');
  assert.equal(assessOpenedDialogSamples(reachable).valid, true);
  const unreachable = reachabilitySamples('unreachable-dialog');
  unreachable[0].controls[0].rect.top = 700;
  unreachable[0].controls[0].rect.bottom = 744;
  unreachable[0].controls[0].scrollAncestors[0].scrollHeight = 410;
  unreachable[0].controls[0].scrollAncestors[0].clientHeight = 398;
  assert.ok(assessOpenedDialogSamples(unreachable).failures
    .includes('unreachable-dialog-0 open layout has a control that cannot be reached through its measured scroll range.'));
  const noScrollPath = reachabilitySamples('no-scroll-path');
  noScrollPath[0].controls[0].scrollAncestors = [];
  noScrollPath[0].controls[0].rect.top = 470;
  noScrollPath[0].controls[0].rect.bottom = 514;
  assert.ok(assessOpenedDialogSamples(noScrollPath).failures
    .includes('no-scroll-path-0 open layout has a control outside its dialog without a scroll path.'));
  const tallTextareas = reachabilitySamples('tall-textarea');
  tallTextareas[0].controls[0] = { tag: 'textarea', rect: { left: 120, right: 520, top: 20,
    bottom: 302, width: 400, height: 282 }, scrollAncestors: [{ rect: { left: 101, right: 599,
      top: 50, bottom: 448 }, overflowX: 'hidden', clientLeft: 0, clientWidth: 498,
      scrollWidth: 498, scrollLeft: 0, overflowY: 'auto', clientTop: 0,
      clientHeight: 398, scrollHeight: 700, scrollTop: 300 }] };
  assert.equal(assessOpenedDialogSamples(tallTextareas).valid, true,
    'scrollportより高いtextareaでも44px以上の操作領域が表示できれば到達可能です');
});

test('checkboxの描画寸法に加えて親labelの実操作標的を監査する', () => {
  const labelSamples = Array.from({ length: 10 }, (_, index) => openedDialogObservation(`checkbox-dialog-${index}`));
  const label = { tag: 'label', rect: { left: 120, right: 520, top: 330, bottom: 374,
    width: 400, height: 44 }, scrollAncestors: [{ rect: { left: 101, right: 599,
      top: 51, bottom: 449 }, overflowX: 'hidden', clientLeft: 0, clientWidth: 498,
      scrollWidth: 498, scrollLeft: 0, overflowY: 'auto', clientTop: 0,
      clientHeight: 398, scrollHeight: 420, scrollTop: 0 }] };
  labelSamples[0].controls.push(label);
  assert.equal(assessOpenedDialogSamples(labelSamples).valid, true);
  labelSamples[0].controls[1] = { ...label, rect: { ...label.rect, height: 43, bottom: 373 } };
  assert.ok(assessOpenedDialogSamples(labelSamples).failures
    .includes('checkbox-dialog-0 open layout checkbox or radio label target is below 44 CSS px (400×43).'));
});

function snapshot(name, windowWidth, windowHeight, viewportWidth, viewportHeight) {
  const split = viewportWidth >= 880;
  const mainLeft = 24;
  const mainRight = viewportWidth - 24;
  const projectLeft = mainLeft;
  const projectRight = split ? projectLeft + 368 : mainRight;
  const primaryLeft = split ? projectRight + 20 : mainLeft;
  const primaryRight = mainRight;
  const conversationLeft = primaryLeft;
  const conversationRight = primaryRight;
  const conversationTypographyFontSize = name === 'zoom-main-max-conversation-text' ? 19.6 : 14;
  const conversationContainerWidth = conversationRight - conversationLeft - 40;
  const conversationMaxWidthPx = 72 * conversationTypographyFontSize * 0.5;
  const projectsBottom = split ? viewportHeight - 32 : viewportHeight * 0.4;
  const element = (left, right, top, bottom) => ({ left, right, top, bottom, width: right - left,
    height: bottom - top, visible: true });
  const elements = {
    main: element(mainLeft, mainRight, 0, 1100),
    projectSidebar: element(projectLeft, projectRight, 0, projectsBottom),
    projectTitle: element(projectLeft, projectRight, 20, 45),
    projectList: element(projectLeft, projectRight, 80, split ? 1030 : 230),
    primaryView: element(primaryLeft, primaryRight, split ? 0 : projectsBottom + 20, 1100),
    conversationPanel: element(conversationLeft, conversationRight, split ? 20 : projectsBottom + 20, 1060),
    conversationEntries: element(conversationLeft + 20, conversationRight - 20, split ? 70 : 300, split ? 460 : 690),
    composerTools: element(conversationLeft + 20, conversationRight - 20, split ? 625 : 855, split ? 635 : 865),
    composer: element(conversationLeft + 20, conversationRight - 160, split ? 480 : 710, split ? 620 : 850),
    submit: element(conversationRight - 140, conversationRight - 24, split ? 576 : 806, split ? 620 : 850),
    sessionSearchHelp: element(projectLeft, projectRight, 52, 78),
    sessionSearchSyntaxDetails: element(projectLeft, projectRight, 80, name === 'breakpoint-composer-narrow' ? 180 : 124),
  };
  const classificationContentLeft = projectLeft + 17;
  const classificationContentWidth = projectRight - projectLeft - 34;
  const classificationColumnGap = 8;
  const classificationTrackWidth = (classificationContentWidth - classificationColumnGap) / 2;
  const statusControl = element(classificationContentLeft, classificationContentLeft + classificationTrackWidth, 162, 210);
  const priorityControl = element(classificationContentLeft + classificationTrackWidth + classificationColumnGap,
    classificationContentLeft + classificationContentWidth, 162, 210);
  const actionsPopover = { left: projectLeft + 14, right: projectRight - 14, top: 340, bottom: 480,
    width: projectRight - projectLeft - 28, height: 140 };
  const popoverStatus = element(actionsPopover.left + 10, actionsPopover.left + 150, 350, 390);
  const popoverPriority = element(actionsPopover.left + 158, actionsPopover.right - 10, 350, 390);
  elements.sessionRow = { ...element(projectLeft, projectRight, 110, 220), actionsPopover, classificationLayout: { display: 'grid',
    gap: classificationColumnGap,
    bounds: { left: classificationContentLeft, right: classificationContentLeft + classificationContentWidth,
      top: 158, bottom: 216 } }, controls: {
    select: element(projectLeft + 8, projectRight - 56, 118, 154), status: popoverStatus, priority: popoverPriority,
  }, interactive: [
    { ...element(projectLeft, projectRight - 100, 118, 154), type: 'button', role: 'session-selection', contentEndInset: 4 },
    { ...element(projectRight - 96, projectRight - 52, 118, 162), type: 'button', role: 'session-quick-create' },
    { ...element(projectRight - 48, projectRight - 4, 118, 162), type: 'button', role: 'session-actions-trigger' },
  ] };
  const settingsView = name.endsWith('-settings');
  if (settingsView) {
    for (const selector of ['projectSidebar', 'projectTitle', 'projectList', 'primaryView', 'conversationPanel',
      'conversationEntries', 'composerTools', 'composer', 'submit']) {
      elements[selector].visible = false;
      elements[selector] = { ...elements[selector], left: 0, right: 0, top: 0, bottom: 0, width: 0, height: 0 };
    }
    elements.composerTools.visible = false;
    elements.composer.visible = false;
    elements.submit.visible = false;
    elements.settingsPanel = element(mainLeft, mainRight, 32, 1200);
    elements.settingsSearch = element(mainLeft + 16, mainRight - 16, 56, 96);
    elements.activeSettingsContent = element(mainLeft + 16, mainRight - 16, 112, 1180);
    elements.displaySettings = element(mainLeft + 16, mainRight - 16, 112, 260);
    elements.modelSettings = element(mainLeft + 16, mainRight - 16, 276, 1180);
    elements.modelParameterEditor = element(mainLeft + 32, mainRight - 32, 700, 880);
    elements.modelSettings.visible = false;
    elements.modelParameterEditor.visible = false;
  }
  elements.projectList.scrollContainers = elements.projectList.bottom > projectsBottom
    ? [{ id: 'project-sidebar', clientHeight: projectsBottom,
      scrollHeight: Math.max(projectsBottom + 2, elements.projectList.bottom), scrollTop: 0 }]
    : [];
  return { name, activeSettingsPage: name.endsWith('-settings') ? 'display' : undefined, zoomFactor: name.startsWith('zoom-') ? 2 : 1,
    sessionSearchHelpLayout: { estimatedLineCount: 1,
      clientWidth: projectRight - projectLeft, scrollWidth: projectRight - projectLeft },
    sessionSearchSyntaxLayout: { tooltipAvailable: true,
      estimatedLineCount: name === 'breakpoint-composer-narrow' ? 4 : 0,
      clientWidth: projectRight - projectLeft, scrollWidth: projectRight - projectLeft,
      visible: name === 'breakpoint-composer-narrow' },
    conversationFontScalePercent: name === 'zoom-main-max-conversation-text' ? 140 : 100,
    conversationFontSizePx: name === 'zoom-main-max-conversation-text' ? 19.6 : 14,
    conversationTypography: { fontSizePx: conversationTypographyFontSize, widthPercent: 100,
      maxWidthCssValue: '72ch', maxWidthPx: conversationMaxWidthPx,
      containerWidthPx: conversationContainerWidth,
      renderedWidthPx: conversationContainerWidth,
      requestWidthPx: Math.min(conversationContainerWidth * 0.75, conversationMaxWidthPx) },
    conversationTextProbe: name === 'zoom-main-max-conversation-text' ? {
      textLength: 600, fontSizePx: 19.6, containerWidth: 350, clientWidth: 350,
      scrollWidth: 350, visualLineCount: 14,
    } : null,
    requestedWindow: { width: windowWidth, height: windowHeight }, window: { width: windowWidth, height: windowHeight },
    viewport: { width: viewportWidth, height: viewportHeight, deviceScaleFactor: 1 },
    document: { clientWidth: viewportWidth, scrollWidth: viewportWidth, scrollHeight: settingsView ? 1200 : 1100 },
    layoutMode: split ? 'split' : 'stacked',
    layoutRules: { workspace: { display: 'grid', gridTemplateColumns: split
      ? `368px ${primaryRight - primaryLeft}px` : `${mainRight - mainLeft}px`, columnGap: '20px', rowGap: '20px' },
      composer: { display: 'grid', gridTemplateColumns: viewportWidth <= 480 ? '400px' : '700px 120px' } }, elements };
}

function completeSnapshots() {
  return ['regular', 'minimum', 'regular-collapsed', 'minimum-collapsed', 'regular-session-actions',
    'minimum-session-actions', 'regular-settings', 'minimum-settings', 'zoom-main',
    'zoom-main-max-conversation-text', 'zoom-settings',
    'breakpoint-workspace-narrow', 'breakpoint-workspace-wide', 'breakpoint-composer-narrow', 'breakpoint-composer-wide']
    .map((name) => {
      const zoom = name.startsWith('zoom-');
      const boundaryWidth = { 'breakpoint-workspace-narrow': 879, 'breakpoint-workspace-wide': 880,
        'breakpoint-composer-narrow': 480, 'breakpoint-composer-wide': 481 }[name];
      const small = name.startsWith('minimum') || zoom || boundaryWidth !== undefined;
      const sample = { ...snapshot(name, small ? 900 : 1280,
      small ? 600 : 850, zoom ? (name === 'zoom-main-max-conversation-text' ? 443 : 433) : boundaryWidth ?? (small ? 884 : 1264),
      zoom ? 269 : small ? 558 : 808), expandedDetails: [] };
      const row = sample.elements.sessionRow;
      const collapsed = name.endsWith('-collapsed');
      const sessionActionsOpen = name.endsWith('-session-actions');
      row.height = 110;
      row.bottom = row.top + row.height;
      row.actionsOpen = sessionActionsOpen;
      row.classificationLayout.display = sessionActionsOpen ? 'grid' : 'none';
      if (!sessionActionsOpen) {
        row.controls.status = { left: 0, right: 0, top: 0, bottom: 0, width: 0, height: 0, visible: false };
        row.controls.priority = { left: 0, right: 0, top: 0, bottom: 0, width: 0, height: 0, visible: false };
        row.interactive = row.interactive.slice(0, 3);
      }
      if (name.startsWith('breakpoint-')) sample.interactionTargets = Object.fromEntries(
        ['buttons', 'disclosures', 'choiceLabels', 'formControls'].map((key) => [key,
          { count: 1, undersizedCount: 0, minimumWidth: 44, minimumHeight: 44 }]));
      return sample;
    });
}

test('実Window寸法ごとのDOM配置を集め、最小Windowでの領域順と水平収まりを確認する', () => {
  const samples = completeSnapshots();
  const result = assessLayoutSamples(samples);
  assert.equal(result.valid, true, result.failures.join('\n'));
  assert.deepEqual(result.failures, []);
  assert.equal(result.snapshots.length, 15);
  assert.equal(result.snapshots.find((sample) => sample.name === 'minimum-collapsed').expandedDetails.length, 0);
});

test('Sessionの状態と優先度はPopover内に収める', () => {
  const samples = completeSnapshots();
  const row = samples.find((sample) => sample.name === 'minimum-session-actions').elements.sessionRow;
  row.controls.priority.right = row.actionsPopover.right + 2;
  const result = assessLayoutSamples(samples);
  assert.ok(result.failures.some((failure) => failure.includes('classification controls extend beyond their measured overlay region')),
    'Popoverからはみ出す操作を拒否してください');
});

test('200 percent表示の主画面と設定画面を実Window配置監査へ必須にする', () => {
  const result = assessLayoutSamples(completeSnapshots());
  assert.equal(result.valid, true, result.failures.join('\n'));
  const missing = assessLayoutSamples(completeSnapshots().filter((sample) => sample.name !== 'zoom-main'));
  assert.ok(missing.failures.includes('zoom-main Window layout sample is missing.'));
  assert.ok(!missing.failures.includes('zoom-settings Window layout sample is missing.'));
});

test('設定画面は選択中のdrawer内容だけを監査しProjectと会話を表示必須にしない', () => {
  const samples = completeSnapshots();
  const displaySample = samples.find((sample) => sample.name === 'regular-settings');
  assert.equal(displaySample.activeSettingsPage, 'display');
  assert.equal(assessLayoutSamples(samples).valid, true);
  const modelSample = structuredClone(displaySample);
  modelSample.activeSettingsPage = 'model-connection';
  modelSample.elements.activeSettingsContent.visible = true;
  modelSample.elements.displaySettings.visible = false;
  modelSample.elements.modelSettings.visible = true;
  samples[samples.indexOf(displaySample)] = modelSample;
  assert.equal(assessLayoutSamples(samples).valid, true,
    assessLayoutSamples(samples).failures.join('\n'));
  modelSample.activeSettingsPage = 'generation';
  modelSample.elements.modelSettings.visible = false;
  modelSample.elements.modelParameterEditor.visible = true;
  assert.equal(assessLayoutSamples(samples).valid, true,
    assessLayoutSamples(samples).failures.join('\n'));
  modelSample.elements.projectSidebar.visible = true;
  assert.ok(assessLayoutSamples(samples).failures.some((failure) => failure.includes('projectSidebar remains visible')));
});

test('200 percent layout audit rejects a wide or incorrectly recorded zoom sample', () => {
  const samples = completeSnapshots();
  const zoom = samples.find((sample) => sample.name === 'zoom-main');
  zoom.zoomFactor = 1;
  zoom.viewport.width = 501;
  const result = assessLayoutSamples(samples);
  assert.ok(result.failures.some((failure) => failure.includes('200 percent WebContents zoom factor')));
  assert.ok(result.failures.some((failure) => failure.includes('did not contract')));
});

test('200%配置は最大許可会話文字サイズ140%の実測も必須にする', () => {
  const samples = completeSnapshots();
  const typography = samples.find((sample) => sample.name === 'zoom-main-max-conversation-text');
  assert.ok(typography, '200%表示と最大文字サイズの組合せを採取してください');
  assert.equal(typography.conversationFontScalePercent, 140);
  assert.equal(typography.conversationFontSizePx, 19.6);
  typography.conversationFontScalePercent = 100;
  assert.ok(assessLayoutSamples(samples).failures
    .includes('zoom-main-max-conversation-text layout must measure 19.6 CSS px conversation text at 140 percent and 200 percent zoom in a 443 by 269 CSS px viewport.'));
  assert.ok(assessLayoutSamples(samples.filter((sample) => sample.name !== 'zoom-main-max-conversation-text')).failures
    .includes('zoom-main-max-conversation-text Window layout sample is missing.'));
});

test('回答は会話全幅を使い依頼は指定幅と75%と72chの上限を守る', () => {
  const samples = completeSnapshots();
  const sample = samples.find((item) => item.name === 'zoom-main-max-conversation-text');
  sample.conversationTypography.renderedWidthPx = sample.conversationTypography.containerWidthPx + 3;
  assert.ok(assessLayoutSamples(samples).failures.some((failure) => failure.includes('conversation text width exceeds')));
  sample.conversationTypography.renderedWidthPx = sample.conversationTypography.containerWidthPx;
  sample.conversationTypography.requestWidthPx = sample.conversationTypography.containerWidthPx * 0.75 + 2;
  sample.conversationTypography.widthPercent = 75;
  sample.conversationTypography.maxWidthCssValue = '54ch';
  assert.ok(assessLayoutSamples(samples).failures.some((failure) => failure.includes('conversation text width exceeds')));
});

test('最大文字サイズでは長い連続文字列が会話本文内で折り返されることを実測する', () => {
  const samples = completeSnapshots();
  const sample = samples.find((item) => item.name === 'zoom-main-max-conversation-text');
  sample.conversationTextProbe.scrollWidth = sample.conversationTextProbe.clientWidth + 80;
  assert.ok(assessLayoutSamples(samples).failures
    .includes('zoom-main-max-conversation-text layout conversation text probe must wrap within its content width without horizontal overflow.'));
  sample.conversationTextProbe.scrollWidth = sample.conversationTextProbe.clientWidth;
  sample.conversationTextProbe.visualLineCount = 1;
  assert.ok(assessLayoutSamples(samples).failures
    .includes('zoom-main-max-conversation-text layout conversation text probe must wrap within its content width without horizontal overflow.'));
  sample.conversationTextProbe = null;
  assert.ok(assessLayoutSamples(samples).failures
    .includes('zoom-main-max-conversation-text layout conversation text probe is missing.'));
  assert.ok(assessLayoutSamples(samples.filter((item) => item.name !== 'zoom-main-max-conversation-text')).failures
    .includes('zoom-main-max-conversation-text Window layout sample is missing.'));
});

test('最大文字サイズの実GUI測定は描画済み会話本文を一時利用して行矩形を記録する', async () => {
  const source = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  assert.match(source, /const probeItem = document\.createElement\('li'\)/u);
  assert.match(source, /const paragraph = document\.createElement\('p'\)/u);
  assert.match(source, /conversationList\.append\(probeItem\)/u);
  assert.match(source, /range\.getClientRects\(\)/u);
  assert.match(source, /scrollWidth:\s*paragraph\.scrollWidth/u);
  assert.match(source, /finally\s*\{\s*probeItem\.remove\(\)/u);
});

test('最小対応WindowのCSS viewport幅でsplit layoutを評価する', () => {
  const sample = snapshot('minimum', 900, 600, 886, 538);
  assert.equal(sample.layoutMode, 'split');
});

test('実測CSS Gridトラック数がviewportの配置規則と食い違う場合は拒否する', () => {
  const samples = completeSnapshots();
  const minimum = samples.find((sample) => sample.name === 'minimum');
  minimum.layoutRules.workspace.gridTemplateColumns = '1fr';
  const result = assessLayoutSamples(samples);
  assert.equal(result.valid, false);
  assert.match(result.failures.join('\n'), /minimum layout workspace grid tracks/u);
});

test('設定画面で非表示のComposerは未解決Grid表記を配置失敗と誤判定しない', () => {
  const samples = completeSnapshots();
  for (const sample of samples.filter((entry) => entry.name.endsWith('-settings'))) {
    sample.layoutRules.composer.gridTemplateColumns = 'minmax(0px, 1fr) auto';
  }
  const result = assessLayoutSamples(samples);
  assert.equal(result.valid, true, result.failures.join('\n'));
});

test('Electronの実DOM配置サンプルはworkspaceとComposerの計算済みGrid規則を回収する', async () => {
  const source = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  assert.match(source, /layoutRules:\s*\{\s*workspace:\s*\{\s*display:\s*getComputedStyle\(document\.querySelector\('#secondary-view'\)\)\.display/u);
  assert.match(source, /gridTemplateColumns:\s*getComputedStyle\(document\.querySelector\('#secondary-view'\)\)\.gridTemplateColumns/u);
  assert.match(source, /columnGap:\s*getComputedStyle\(document\.querySelector\('#secondary-view'\)\)\.columnGap/u);
  assert.match(source, /rowGap:\s*getComputedStyle\(document\.querySelector\('#secondary-view'\)\)\.rowGap/u);
  assert.match(source, /composer:\s*\{\s*display:\s*getComputedStyle\(document\.querySelector\('#conversation-composer-row'\)\)\.display/u);
  assert.match(source, /gridTemplateColumns:\s*getComputedStyle\(document\.querySelector\('#conversation-composer-row'\)\)\.gridTemplateColumns/u);
  assert.match(source, /interactionTargets/u);
  assert.match(source, /auditTargets\(visibleControls\('button'\),\s*44,\s*44\)/u);
  assert.match(source, /const classificationControls = sessionActions\?\.querySelector\('\.session-management-controls'\)/u);
  assert.match(source, /classificationLayout:\s*\{\s*display:\s*classificationStyle\?\.display/u);
  assert.match(source, /flexWrap:\s*classificationStyle\?\.flexWrap/u,
    'Disclosure内の折り返し規則と実寸boundsをDOMから回収してください');
  assert.match(source, /bounds:\s*classificationRect\s*\?/u);
});

test('Electron smokeは200 percent zoomで主画面と設定画面の実配置を採取する', async () => {
  const source = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  assert.match(source, /layoutSamples\.length === 15/u);
  assert.match(source, /sample\.name === 'zoom-main'/u);
  assert.match(source, /sample\.name === 'zoom-settings'/u);
  assert.ok(/captureLayout\('zoom-main',\s*900,\s*600,\s*2\)/u.test(source));
  assert.ok(/captureLayout\('zoom-settings',\s*900,\s*600,\s*2\)/u.test(source));
  assert.ok(/gui-font-scale'[\s\S]{0,400}maximumValue:\s*Number\(scale\.max\)/u.test(source));
  assert.match(source, /sendInputEvent\(\{\s*type:\s*'keyDown',\s*keyCode:\s*'END'\s*\}\)/u);
  assert.match(source, /name === 'zoom-main-max-conversation-text'[\s\S]{0,120}calibrateZoomSmokeViewport\(\)/u,
    '最大文字サイズのviewportは実測で校正してください');
  assert.match(source, /captureLayout\('zoom-main',\s*900,\s*600,\s*2\);[\s\S]{0,180}calibrateZoomSmokeViewport\(\)/u,
    '高倍率dialog採取前に実viewport寸法へ調整してください');
  assert.match(source, /calibrateZoomSmokeViewport\(\);[\s\S]{0,2600}name:\s*'zoom-expanded-composer-dialog',[\s\S]{0,180}requestedWindow:\s*\{\s*width:\s*902,\s*height:\s*604\s*\}/u,
    '拡大Composerの高倍率dialogは443×269 CSS px viewportで測定してください');
  assert.match(source, /mainWindow\.webContents\.setZoomFactor\(2\);[\s\S]{0,200}calibrateZoomSmokeViewport\(\);[\s\S]{0,5000}name:\s*'zoom-project-delete-dialog',[\s\S]{0,180}requestedWindow:\s*\{\s*width:\s*902,\s*height:\s*604\s*\}/u,
    'プロジェクト削除dialogの高倍率配置も同じviewportへ校正してください');
  assert.match(source, /conversationFontScalePercent:\s*Number\(document\.querySelector\('#gui-font-scale'\)\.value\)/u);
  assert.match(source, /conversationFontSizePx:\s*Number\.parseFloat\(conversationListStyle\.fontSize\)/u);
  assert.match(source, /conversationTypography:\s*\{[^}]*maxWidthCssValue:\s*conversationList\.style\.getPropertyValue\('--conversation-panel-max-width'\),[^}]*renderedWidthPx:\s*conversationBounds\.width/su);
  assert.match(source, /conversationWidthProbe\.dataset\.entryKind = 'assistant_report'/u,
    '一覧幅ではなく実際の回答パネル幅を測定してください');
  assert.ok(/getZoomFactor\(\)/u.test(source));
  assert.ok(/setZoomFactor\(1\)/u.test(source));
});

test('Electron smokeはworkspaceとComposerのresponsive切替境界を実測する', async () => {
  const source = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  for (const name of ['breakpoint-workspace-narrow', 'breakpoint-workspace-wide',
    'breakpoint-composer-narrow', 'breakpoint-composer-wide']) {
    assert.ok(source.includes(`'${name}'`), `${name}の実DOM配置サンプルが必要です`);
  }
  assert.match(source, /captureResponsiveViewportWidth/u);
});

test('高ズームのモデル設定Gridは長い操作ラベルで入力欄を横にはみ出さない', async () => {
  const source = await readFile(new URL('../../src/electron/styles.css', import.meta.url), 'utf8');
  assert.match(source, /#model-settings-form\s*\{[^}]*grid-template-columns:\s*minmax\(0,\s*1fr\)/su);
  assert.match(source, /#koboldcpp-model-file-selection\s*\{[^}]*min-width:\s*0/su);
});

test('サイドバー内でscrollできるProject一覧は文書高さを越えても到達可能として扱う', () => {
  const samples = completeSnapshots();
  const sample = samples.find((entry) => entry.name === 'regular');
  sample.document.scrollHeight = 1100;
  sample.elements.projectList.top = 500;
  sample.elements.projectList.bottom = 1300;
  sample.elements.projectList.scrollContainers = [{ id: 'project-sidebar', clientHeight: 600, scrollHeight: 1200, scrollTop: 0 }];
  sample.elements.projectSidebar.bottom = 850;
  const result = assessLayoutSamples(samples);
  assert.equal(result.valid, true, result.failures.join('\n'));
});

test('stacked配置ではProject欄の高さをviewport内に制限し、内部scrollを計測できることを要求する', () => {
  const samples = completeSnapshots();
  const minimum = snapshot('minimum-collapsed', 900, 600, 860, 538);
  minimum.expandedDetails = [];
  minimum.elements.sessionRow = samples.find((sample) => sample.name === 'minimum-collapsed').elements.sessionRow;
  samples[samples.findIndex((sample) => sample.name === 'minimum-collapsed')] = minimum;
  minimum.elements.projectSidebar.height = minimum.viewport.height * 2;
  minimum.elements.projectSidebar.bottom = minimum.elements.projectSidebar.top + minimum.elements.projectSidebar.height;
  minimum.elements.primaryView.top = minimum.elements.projectSidebar.bottom + 20;
  minimum.elements.conversationPanel.top = minimum.elements.primaryView.top;
  minimum.elements.main.bottom = 2400;
  minimum.elements.primaryView.bottom = 2300;
  minimum.elements.conversationPanel.bottom = 2200;
  minimum.document.scrollHeight = 2400;
  const result = assessLayoutSamples(samples);
  assert.equal(result.valid, false);
  assert.match(result.failures.join('\n'), /stacked projectSidebar exceeds its viewport height budget/u);
});

test('stacked配置ではscroll領域内のProject一覧全体を会話領域との文書順比較に使わない', () => {
  const samples = completeSnapshots();
  const minimum = snapshot('minimum-collapsed', 900, 600, 860, 538);
  minimum.expandedDetails = [];
  minimum.elements.sessionRow = samples.find((sample) => sample.name === 'minimum-collapsed').elements.sessionRow;
  minimum.elements.sessionRow.height = 110;
  minimum.elements.sessionRow.bottom = minimum.elements.sessionRow.top + 110;
  minimum.elements.sessionRow.actionsOpen = false;
  minimum.elements.sessionRow.classificationLayout.display = 'none';
  minimum.elements.sessionRow.controls.status = { left: 0, right: 0, top: 0, bottom: 0, width: 0, height: 0, visible: false };
  minimum.elements.sessionRow.controls.priority = { left: 0, right: 0, top: 0, bottom: 0, width: 0, height: 0, visible: false };
  minimum.elements.sessionRow.interactive = minimum.elements.sessionRow.interactive.slice(0, 3);
  samples[samples.findIndex((sample) => sample.name === 'minimum-collapsed')] = minimum;
  minimum.elements.projectList.top = 900;
  minimum.elements.projectList.bottom = 1400;
  minimum.elements.projectSidebar.height = 200;
  minimum.elements.projectSidebar.bottom = 200;
  minimum.elements.projectList.scrollContainers = [{ id: 'project-sidebar', clientHeight: 200,
    scrollHeight: 1400, scrollTop: 0 }];
  minimum.elements.primaryView.top = 220;
  minimum.elements.conversationPanel.top = 240;
  minimum.elements.conversationEntries.top = 280;
  minimum.elements.conversationEntries.bottom = 400;
  minimum.elements.composerTools.top = 580;
  minimum.elements.composerTools.bottom = 610;
  minimum.elements.composer.top = 460;
  minimum.elements.composer.bottom = 572;
  minimum.elements.submit.top = 528;
  minimum.elements.submit.bottom = 572;
  const result = assessLayoutSamples(samples);
  assert.equal(result.valid, true, result.failures.join('\n'));
});

test('送信操作はComposerから離れた後続の補助欄の下へ押し流されない', () => {
  const samples = completeSnapshots();
  const regular = samples.find((sample) => sample.name === 'regular-collapsed');
  regular.elements.submit.top = regular.elements.composer.bottom + 824;
  regular.elements.submit.bottom = regular.elements.submit.top + regular.elements.submit.height;
  regular.elements.main.bottom = 1800;
  regular.document.scrollHeight = 1800;
  const result = assessLayoutSamples(samples);
  assert.equal(result.valid, false);
  assert.match(result.failures.join('\n'), /submit action is too far from the composer/u);
});

test('設定画面では非表示の会話Panelを縦順に含めず、primaryView内の設定を監査する', () => {
  const samples = completeSnapshots();
  const minimumSettings = samples.find((entry) => entry.name === 'minimum-settings');
  minimumSettings.elements.conversationPanel = { left: 0, right: 0, top: 0, bottom: 0, width: 0, height: 0, visible: false };
  const result = assessLayoutSamples(samples);
  assert.equal(result.valid, true, result.failures.join('\n'));
});

test('通常幅と最小幅でPopoverを開閉してもSession行の高さと操作配置を変えない', () => {
  const samples = completeSnapshots();
  const result = assessLayoutSamples(samples);
  assert.equal(result.valid, true, result.failures.join('\n'));
  for (const width of ['regular', 'minimum']) {
    const collapsed = samples.find((sample) => sample.name === `${width}-collapsed`).elements.sessionRow;
    const expanded = samples.find((sample) => sample.name === `${width}-session-actions`).elements.sessionRow;
    assert.equal(collapsed.height, expanded.height);
    assert.equal(collapsed.actionsOpen, false);
    assert.equal(expanded.actionsOpen, true);
    assert.equal(expanded.interactive.length, collapsed.interactive.length);
  }

  const minimumCollapsed = samples.find((sample) => sample.name === 'minimum-collapsed').elements.sessionRow;
  minimumCollapsed.height = 250;
  minimumCollapsed.bottom = minimumCollapsed.top + minimumCollapsed.height;
  const invalid = assessLayoutSamples(samples);
  assert.equal(invalid.valid, false);
  assert.match(invalid.failures.join('\n'), /minimum-collapsed.*sessionRow.*240/u);
});

test('Session行は選択、新規作成、操作メニューを揃えて表示する', () => {
  const samples = completeSnapshots();
  const row = samples.find((sample) => sample.name === 'regular-collapsed').elements.sessionRow;
  assert.deepEqual(row.interactive.map((control) => control.role),
    ['session-selection', 'session-quick-create', 'session-actions-trigger']);
  row.interactive.splice(1, 1);
  assert.ok(assessLayoutSamples(samples).failures.some((failure) => failure.includes('sessionRow')));
});

test('閉じたSession行は内部sidebarで一覧できる高さに収める', () => {
  const samples = completeSnapshots();
  const row = samples.find((sample) => sample.name === 'regular-collapsed').elements.sessionRow;
  row.height = 250;
  row.bottom = row.top + row.height;
  const result = assessLayoutSamples(samples);
  assert.equal(result.valid, false);
  assert.match(result.failures.join('\n'), /regular-collapsed.*sessionRow.*240/u);
});

test('200%表示で常時操作と折りたたみ操作への入口がsidebar内に収まる', () => {
  const zoom = { sidebar: { left: 20, right: 415, top: 0, bottom: 600 }, projectRow: { left: 40, right: 385, top: 200, bottom: 580 },
    sessionRow: { left: 42, right: 383, top: 300, bottom: 520, controls: [
      { type: 'button', role: 'session-selection', left: 42, right: 383, top: 300, bottom: 360 },
      { type: 'button', role: 'session-actions-trigger', left: 42, right: 383, top: 368, bottom: 430 },
    ], reachability: [
      { controlIndex: 0, scrollTop: 280, maxScrollTop: 600, scrollport: { left: 20, right: 415, top: 0, bottom: 100 },
        control: { left: 42, right: 383, top: 20, bottom: 80 } },
      { controlIndex: 1, scrollTop: 348, maxScrollTop: 600, scrollport: { left: 20, right: 415, top: 0, bottom: 100 },
        control: { left: 42, right: 383, top: 20, bottom: 82 } },
    ], scrollPath: { scrollport: { left: 20, right: 415, top: 0, bottom: 100 }, scrollTop: 0, maxScrollTop: 600 } } };
  const valid = assessZoomSessionRow(zoom);
  assert.equal(valid.valid, true, valid.failures.join('\n'));
  const reservedActionOverlay = structuredClone(zoom);
  reservedActionOverlay.sessionRow.controls[0].contentEndInset = 44;
  reservedActionOverlay.sessionRow.controls[1] = { type: 'button', role: 'session-actions-trigger',
    left: 339, right: 383, top: 300, bottom: 344 };
  reservedActionOverlay.sessionRow.reachability[1] = { controlIndex: 1, scrollTop: 280, maxScrollTop: 600,
    scrollport: { left: 20, right: 415, top: 0, bottom: 100 }, control: { left: 339, right: 383, top: 20, bottom: 64 } };
  const permittedOverlay = assessZoomSessionRow(reservedActionOverlay);
  assert.equal(permittedOverlay.valid, true, permittedOverlay.failures.join('\n'));
  zoom.sessionRow.controls[1].role = 'session-selection';
  const missingDisclosure = assessZoomSessionRow(zoom);
  assert.equal(missingDisclosure.valid, false);
  assert.match(missingDisclosure.failures.join('\n'), /actions disclosure entry point/u);
  zoom.sessionRow.controls[1].role = 'session-actions-trigger';

  zoom.sessionRow.reachability[1].control.top = 101;
  zoom.sessionRow.reachability[1].control.bottom = 120;
  const clipped = assessZoomSessionRow(zoom);
  assert.equal(clipped.valid, false);
  assert.match(clipped.failures.join('\n'), /not reachable inside the sidebar scrollport/u);
  zoom.sessionRow.reachability[1].control.top = 20;
  zoom.sessionRow.reachability[1].control.bottom = 82;
  zoom.sessionRow.reachability[0].control.top = 30;
  zoom.sessionRow.reachability[0].control.bottom = 90;
  const inconsistentScroll = assessZoomSessionRow(zoom);
  assert.equal(inconsistentScroll.valid, false);
  assert.match(inconsistentScroll.failures.join('\n'), /does not match the measured scroll displacement/u);
  zoom.sessionRow.reachability[0].control.top = 20;
  zoom.sessionRow.reachability[0].control.bottom = 80;

  zoom.sessionRow.controls[1].left = zoom.sessionRow.controls[0].left;
  zoom.sessionRow.controls[1].right = zoom.sessionRow.controls[0].right;
  zoom.sessionRow.controls[1].top = zoom.sessionRow.controls[0].top;
  zoom.sessionRow.controls[1].bottom = zoom.sessionRow.controls[0].bottom;
  const overlapping = assessZoomSessionRow(zoom);
  assert.equal(overlapping.valid, false);
  assert.match(overlapping.failures.join('\n'), /controls overlap/u);

  zoom.sessionRow.controls[1] = { left: 30, right: 45, top: 368, bottom: 430 };
  const outside = assessZoomSessionRow(zoom);
  assert.equal(outside.valid, false);
  assert.match(outside.failures.join('\n'), /outside.*row|outside.*sidebar/u);
});

test('Session行の実寸配置を必須とし、行外へ出た操作を拒否する', () => {
  const samples = completeSnapshots();
  const openSample = samples.find((sample) => sample.name === 'regular-session-actions');
  openSample.elements.sessionRow.controls.priority.right = openSample.elements.sessionRow.actionsPopover.right + 8;
  const result = assessLayoutSamples(samples);
  assert.equal(result.valid, false);
  assert.match(result.failures.join('\\n'), /classification controls extend beyond their measured overlay region/u);
});

test('Session行の実操作矩形を回収し、隣接コントロールの意図しない重なりを拒否する', () => {
  const samples = completeSnapshots();
  const openSample = samples.find((sample) => sample.name === 'regular-session-actions');
  openSample.elements.sessionRow.interactive[1].left = openSample.elements.sessionRow.interactive[0].left;
  openSample.elements.sessionRow.interactive[1].right = openSample.elements.sessionRow.interactive[0].right;
  openSample.elements.sessionRow.interactive[1].top = openSample.elements.sessionRow.interactive[0].top;
  openSample.elements.sessionRow.interactive[1].bottom = openSample.elements.sessionRow.interactive[0].bottom;
  const result = assessLayoutSamples(samples);
  assert.equal(result.valid, false);
  assert.match(result.failures.join('\n'), /sessionRow controls overlap/u);
});

test('水平overflowと主要領域の順序逆転を配置不備として返す', () => {
  const minimum = snapshot('minimum', 900, 600, 884, 558);
  minimum.document.scrollWidth = 910;
  minimum.elements.composer.top = 30;
  const result = assessLayoutSamples([snapshot('regular', 1280, 850, 1264, 808), minimum]);
  assert.equal(result.valid, false);
  assert.match(result.failures.join('\n'), /horizontal overflow/u);
  assert.match(result.failures.join('\n'), /vertical order/u);
});

test('入力欄と実行buttonの重なり、必要領域の欠落、最小Window未回収を検出する', () => {
  const minimum = snapshot('minimum', 900, 600, 884, 558);
  minimum.elements.submit.left = minimum.elements.composer.left + 50;
  minimum.elements.submit.right = minimum.elements.submit.left + 100;
  minimum.elements.submit.top = minimum.elements.composer.top + 10;
  minimum.elements.submit.bottom = minimum.elements.submit.top + 30;
  minimum.elements.conversationEntries = undefined;
  const result = assessLayoutSamples([snapshot('regular', 1280, 850, 1264, 808), minimum]);
  assert.equal(result.valid, false);
  assert.match(result.failures.join('\n'), /overlap/u);
  assert.match(result.failures.join('\n'), /conversationEntries/u);
  assert.equal(assessLayoutSamples([snapshot('regular', 1280, 850, 1264, 808)]).valid, false);
});

test('Composer補助ツールバーが依頼入力より前に重なる配置を拒否する', () => {
  const regular = snapshot('regular', 1280, 850, 1264, 808);
  const minimum = snapshot('minimum', 900, 600, 884, 558);
  regular.elements.composerTools.top = regular.elements.composer.bottom - 1;
  const result = assessLayoutSamples([regular, minimum,
    { ...snapshot('regular-collapsed', 1280, 850, 1264, 808), expandedDetails: [] },
    { ...snapshot('minimum-collapsed', 900, 600, 884, 558), expandedDetails: [] }]);
  assert.equal(result.valid, false);
  assert.match(result.failures.join('\n'), /composerTools.*composer/u);
});

test('Composer補助ツールバーが依頼入力と送信操作の下にある正常配置を受け入れる', () => {
  const samples = completeSnapshots();
  const result = assessLayoutSamples(samples);
  assert.equal(result.valid, true, result.failures.join('\n'));
});

test('広いWindowでProject一覧と会話領域が一列に縦積みされる配置を拒否する', () => {
  const regular = snapshot('regular', 1280, 850, 1264, 808);
  regular.layoutMode = 'stacked';
  regular.elements.projectList.bottom = 230;
  regular.elements.conversationPanel.top = 250;
  const minimum = snapshot('minimum', 900, 600, 884, 558);
  const collapsed = [
    { ...snapshot('regular-collapsed', 1280, 850, 1264, 808), expandedDetails: [] },
    { ...snapshot('minimum-collapsed', 900, 600, 884, 558), expandedDetails: [] },
  ];
  const result = assessLayoutSamples([regular, minimum, ...collapsed]);
  assert.equal(result.valid, false);
  assert.match(result.failures.join('\n'), /requires split layout mode/u);
  const overlappingSplit = { ...regular, layoutMode: 'split', elements: { ...regular.elements,
    primaryView: { ...regular.elements.primaryView, left: regular.elements.projectSidebar.left,
      right: regular.elements.projectSidebar.right } } };
  const overlapResult = assessLayoutSamples([overlappingSplit, minimum, ...collapsed]);
  assert.equal(overlapResult.valid, false);
  assert.match(overlapResult.failures.join('\n'), /split layout must place primaryView/u);
});

test('split workspace grid measures usable sidebar width and validates tracks against actual rectangles', () => {
  const samples = completeSnapshots();
  const wide = samples.find((sample) => sample.name === 'regular');
  wide.layoutRules.workspace.gridTemplateColumns = '700px 544px';
  wide.elements.projectSidebar.left = 0;
  wide.elements.projectSidebar.right = 700;
  wide.elements.projectSidebar.width = 700;
  wide.elements.primaryView.left = 720;
  wide.elements.primaryView.right = 1264;
  wide.elements.primaryView.width = 544;
  const result = assessLayoutSamples(samples);
  assert.equal(result.valid, false);
  assert.match(result.failures.join('\n'), /projectSidebar track is outside its 18–23 rem width/u);

  const mismatched = completeSnapshots();
  const mismatchedWide = mismatched.find((sample) => sample.name === 'regular');
  mismatchedWide.layoutRules.workspace.gridTemplateColumns = '368px 500px';
  const mismatchedResult = assessLayoutSamples(mismatched);
  assert.equal(mismatchedResult.valid, false);
  assert.match(mismatchedResult.failures.join('\n'), /computed workspace tracks do not match measured region widths/u);
});

test('分割表示でsidebar内に収まらないProject一覧には計測可能な内部スクロール領域を要求する', () => {
  const samples = completeSnapshots();
  samples[0].elements.projectList.scrollContainers = [];
  const result = assessLayoutSamples(samples);
  assert.equal(result.valid, false);
  assert.match(result.failures.join('\n'), /no measurable project-sidebar scroll path/u);
});

test('Project一覧のスクロール経路は実際のスクロール範囲を持つ場合だけ有効とする', () => {
  const samples = completeSnapshots();
  const regular = samples.find((sample) => sample.name === 'regular');
  regular.elements.projectList.scrollContainers = [{
    id: 'project-sidebar', clientHeight: 400, scrollHeight: 400, scrollTop: 0,
  }];
  const result = assessLayoutSamples(samples);
  assert.equal(result.valid, false);
  assert.match(result.failures.join('\n'), /no measurable project-sidebar scroll path/u);
});

test('Project一覧の最大スクロール距離がsidebarからのはみ出し量に足りない場合は拒否する', () => {
  const samples = completeSnapshots();
  const regular = samples.find((sample) => sample.name === 'regular');
  const clippedBy = regular.elements.projectList.bottom - regular.elements.projectSidebar.bottom;
  regular.elements.projectList.scrollContainers = [{
    id: 'project-sidebar', clientHeight: 400, scrollHeight: 410, scrollTop: 0,
  }];
  assert.ok(clippedBy > 11, 'fixture must clip by more than the reported maximum scroll distance');
  const result = assessLayoutSamples(samples);
  assert.equal(result.valid, false);
  assert.match(result.failures.join('\n'), /no measurable project-sidebar scroll path/u);
});

test('設定画面の通常・最小Window実寸を必須とし入力領域の幅と縦順を検証する', () => {
  const samples = completeSnapshots();
  const missing = assessLayoutSamples(samples.filter((sample) => !sample.name.endsWith('-settings')));
  assert.equal(missing.valid, false);
  assert.match(missing.failures.join('\n'), /settings layout sample/u);
  const minimumSettings = samples.find((sample) => sample.name === 'minimum-settings');
  minimumSettings.elements.activeSettingsContent.left = minimumSettings.viewport.width - 100;
  minimumSettings.elements.activeSettingsContent.right = minimumSettings.viewport.width + 12;
  minimumSettings.elements.activeSettingsContent.top = minimumSettings.elements.settingsSearch.top;
  const invalid = assessLayoutSamples(samples);
  assert.equal(invalid.valid, false);
  assert.match(invalid.failures.join('\n'), /activeSettingsContent extends beyond the horizontal viewport/u);
  assert.match(invalid.failures.join('\n'), /invalid settings vertical order or overlap between settingsSearch and activeSettingsContent/u);
});

test('responsive breakpoint監査にはGrid配置が切り替わる両側の実Window幅を要求する', () => {
  const samples = completeSnapshots();
  const result = assessLayoutSamples(samples);
  assert.equal(result.valid, true, result.failures.join('\n'));
  for (const [name, width] of [['breakpoint-workspace-narrow', 879], ['breakpoint-workspace-wide', 880],
    ['breakpoint-composer-narrow', 480], ['breakpoint-composer-wide', 481]]) {
    assert.equal(samples.find((sample) => sample.name === name).viewport.width, width);
  }
  const broken = completeSnapshots();
  broken.find((sample) => sample.name === 'breakpoint-workspace-narrow').layoutMode = 'split';
  broken.find((sample) => sample.name === 'breakpoint-composer-narrow').layoutRules.composer.gridTemplateColumns = '400px 40px';
  const invalid = assessLayoutSamples(broken);
  assert.ok(invalid.failures.some((failure) => failure.includes('breakpoint-workspace-narrow layout viewport requires stacked')));
  assert.ok(invalid.failures.some((failure) => failure.includes('breakpoint-composer-narrow layout composer grid tracks')));
});


test('responsive境界では実DOM操作標的の最小寸法を測り小さい標的を拒否する', () => {
  const samples = completeSnapshots();
  const result = assessLayoutSamples(samples);
  assert.equal(result.valid, true, result.failures.join('\n'));
  const broken = completeSnapshots();
  broken.find((sample) => sample.name === 'breakpoint-composer-narrow').interactionTargets.buttons.undersizedCount = 1;
  const invalid = assessLayoutSamples(broken);
  assert.ok(invalid.failures.includes('breakpoint-composer-narrow layout buttons includes targets below the 44 CSS px minimum.'));
});

test('480 CSS pxでは検索構文tooltipが測定できる範囲で表示される', () => {
  const samples = completeSnapshots();
  const sample = samples.find((item) => item.name === 'breakpoint-composer-narrow');
  assert.equal(assessLayoutSamples(samples).valid, true);
  sample.sessionSearchHelpLayout.estimatedLineCount = 0;
  assert.ok(assessLayoutSamples(samples).failures.includes(
    'breakpoint-composer-narrow layout concise Session search help must fit its measured width without horizontal overflow.'));
  sample.sessionSearchHelpLayout.estimatedLineCount = 1;
  sample.sessionSearchSyntaxLayout.tooltipAvailable = false;
  assert.ok(assessLayoutSamples(samples).failures.includes(
    'breakpoint-composer-narrow layout expanded Session search syntax must remain reachable within the sidebar without horizontal overflow.'));
  sample.sessionSearchSyntaxLayout.tooltipAvailable = true;
  sample.sessionSearchSyntaxLayout.scrollWidth = sample.sessionSearchSyntaxLayout.clientWidth + 10;
  assert.ok(assessLayoutSamples(samples).failures.includes(
    'breakpoint-composer-narrow layout expanded Session search syntax must remain reachable within the sidebar without horizontal overflow.'));
});

test('共有検索入力の通常・最小・200% viewportで入力と先頭iconの実矩形を検証する', () => {
  const names = ['regular', 'minimum', 'regular-settings', 'minimum-settings', 'zoom-main', 'zoom-settings'];
  const rect = (left, top, width, height) => ({ left, right: left + width, top, bottom: top + height, width, height });
  const field = (visible, left, top, width) => visible ? ({
    visible, rect: rect(left, top, width, 46), display: 'grid', gridTrackCount: 2,
    gridTemplateColumns: `20px ${width - 54}px`, iconHiddenFromAccessibility: true,
    icon: rect(left + 12, top + 14, 18, 18), input: rect(left + 42, top + 1, width - 54, 44),
  }) : { visible: false };
  const samples = names.map((name) => {
    const width = name.startsWith('zoom-') ? 443 : name.startsWith('minimum') ? 886 : 1266;
    const settings = name.endsWith('settings');
    return { name, viewport: { width, height: name.startsWith('zoom-') ? 269 : 538 },
      document: { clientWidth: width, scrollWidth: width, scrollHeight: 2000 }, searchInputs: {
        session: field(!settings, 32, 120, Math.min(318, width - 48)),
        settings: field(settings, width >= 880 ? 404 : 16, 400, width >= 880 ? 356 : width - 32),
      } };
  });
  assert.equal(assessSearchInputLayouts(samples).valid, true,
    assessSearchInputLayouts(samples).failures.join('\n'));

  const undersized = structuredClone(samples);
  undersized.find((sample) => sample.name === 'zoom-settings').searchInputs.settings.input.height = 42;
  undersized.find((sample) => sample.name === 'zoom-settings').searchInputs.settings.input.bottom -= 2;
  assert.ok(assessSearchInputLayouts(undersized).failures.some((failure) => failure.includes('44 CSS px')));

  const overlapping = structuredClone(samples);
  overlapping.find((sample) => sample.name === 'minimum').searchInputs.session.input.left = 42;
  assert.ok(assessSearchInputLayouts(overlapping).failures.some((failure) => failure.includes('icon and input overlap')));

  const missing = structuredClone(samples);
  missing.find((sample) => sample.name === 'minimum-settings').searchInputs.settings.visible = false;
  assert.ok(assessSearchInputLayouts(missing).failures.some((failure) => failure.includes('must be visible')));

  const leakedProjectSearch = structuredClone(samples);
  leakedProjectSearch.find((sample) => sample.name === 'regular-settings').searchInputs.session.visible = true;
  assert.ok(assessSearchInputLayouts(leakedProjectSearch).failures.some((failure) => failure.includes('session must be hidden')));

  const verticallyMisaligned = structuredClone(samples);
  const zoomSearch = verticallyMisaligned.find((sample) => sample.name === 'zoom-settings').searchInputs.settings;
  zoomSearch.input.top = zoomSearch.rect.top - 2;
  zoomSearch.input.bottom = zoomSearch.input.top + zoomSearch.input.height;
  zoomSearch.icon.top = zoomSearch.rect.bottom + 1;
  zoomSearch.icon.bottom = zoomSearch.icon.top + zoomSearch.icon.height;
  const verticalResult = assessSearchInputLayouts(verticallyMisaligned);
  assert.ok(verticalResult.failures.some((failure) => failure.includes('vertically contained')),
    '検索の入力とiconが親枠から上下にはみ出す配置を拒否してください');

  const uncentered = structuredClone(samples);
  const uncenteredSearch = uncentered.find((sample) => sample.name === 'minimum').searchInputs.session;
  uncenteredSearch.input.top += 3;
  uncenteredSearch.input.bottom += 3;
  const centeredResult = assessSearchInputLayouts(uncentered);
  assert.ok(centeredResult.failures.some((failure) => failure.includes('vertically contained and centered')),
    '親枠内に収まっていても入力欄の上下揃えが崩れた配置を拒否してください');
});
