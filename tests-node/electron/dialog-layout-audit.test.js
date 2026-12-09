import test from 'node:test';
import assert from 'node:assert/strict';
import { assessDialogLayoutSamples } from './layout-audit.js';

function sample(name) {
  return { name, viewport: { width: name.startsWith('minimum') ? 886 : 1264, height: name.startsWith('minimum') ? 538 : 788 },
    dialog: { left: 400, right: 864, top: 180, bottom: 520, scroll: { clientHeight: 340, scrollHeight: 340, scrollTop: 0 } },
    cancel: { left: 420, right: 520, top: 452, bottom: 496, reachable: true },
    confirm: { left: 740, right: 844, top: 452, bottom: 496, reachable: true } };
}

function zoomProjectDeleteSample() {
  return { name: 'zoom-project-delete-dialog', zoomFactor: 2,
    cancelFocusedInitially: true, cancelledWithEscape: true, focusReturned: true,
    viewport: { width: 443, height: 269 },
    dialog: { left: 24, right: 419, top: 24, bottom: 245,
      scroll: { clientHeight: 219, scrollHeight: 269, scrollTop: 31 } },
    cancel: { left: 40, right: 150, top: 199, bottom: 243, reachable: true, scrollTop: 31 },
    confirm: { left: 160, right: 340, top: 199, bottom: 243, reachable: true, scrollTop: 31 } };
}

function zoomExpandedComposerSample() {
  return { name: 'zoom-expanded-composer-dialog', zoomFactor: 2,
    viewport: { width: 443, height: 269 },
    dialog: { left: 24, right: 419, top: 16, bottom: 253,
      scroll: { clientHeight: 237, scrollHeight: 237, scrollTop: 0 } },
    close: { left: 352, right: 396, top: 195, bottom: 239, reachable: true },
    focusReturned: true, draftRestored: true };
}

test('実測した通常・最小Windowのsession tag dialogと取消・確定操作が画面内に収まる', () => {
  const result = assessDialogLayoutSamples([sample('regular-session-tags-dialog'), sample('minimum-session-tags-dialog'),
    zoomProjectDeleteSample(), zoomExpandedComposerSample()]);
  assert.equal(result.valid, true, result.failures.join('\n'));
});

test('dialogまたは保存操作がviewport外なら実配置を不適合とする', () => {
  const regular = sample('regular-session-tags-dialog');
  const minimum = sample('minimum-session-tags-dialog');
  minimum.dialog.bottom = 550;
  minimum.confirm.bottom = 552;
  const result = assessDialogLayoutSamples([regular, minimum, zoomProjectDeleteSample(), zoomExpandedComposerSample()]);
  assert.equal(result.valid, false);
  assert.ok(result.failures.some((failure) => failure.includes('extends beyond the viewport')));
  assert.ok(result.failures.some((failure) => failure.includes('confirm operation is outside')));
});

test('dialog操作がviewport内でもdialogの縦境界外なら不適合とする', () => {
  const regular = sample('regular-session-tags-dialog');
  const minimum = sample('minimum-session-tags-dialog');
  regular.cancel.top = regular.dialog.top - 40;
  minimum.confirm.bottom = minimum.dialog.bottom + 24;
  const result = assessDialogLayoutSamples([regular, minimum, zoomProjectDeleteSample(), zoomExpandedComposerSample()]);
  assert.equal(result.valid, false);
  assert.ok(result.failures.some((failure) => failure.includes('cancel operation is outside')));
  assert.ok(result.failures.some((failure) => failure.includes('confirm operation is outside')));
});

test('dialog操作の実測クリック領域が共有button最低高44 CSS pxを下回る場合は不適合とする', () => {
  const regular = sample('regular-session-tags-dialog');
  const minimum = sample('minimum-session-tags-dialog');
  regular.cancel.bottom = regular.cancel.top + 43;
  minimum.confirm.bottom = minimum.confirm.top + 43.99;
  const result = assessDialogLayoutSamples([regular, minimum, zoomProjectDeleteSample(), zoomExpandedComposerSample()]);
  assert.equal(result.valid, false);
  assert.ok(result.failures.some((failure) => failure.includes('cancel operation target is below 44 CSS px')));
  assert.ok(result.failures.some((failure) => failure.includes('confirm operation target is below 44 CSS px')));
});

test('いずれかの対応Windowのdialog実測が欠ければ受入れを拒否する', () => {
  const result = assessDialogLayoutSamples([sample('regular-session-tags-dialog'), zoomProjectDeleteSample(), zoomExpandedComposerSample()]);
  assert.equal(result.valid, false);
  assert.ok(result.failures.some((failure) => failure.includes('minimum-session-tags-dialog dialog sample is missing')));
});
