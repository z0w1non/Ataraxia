import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('最近Session一覧は開示操作で表示され、選択後もProjectとSessionの識別子が一致する', async () => {
  const source = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  assert.ok(/const summary = details\?\.querySelector\(':scope > summary'\)/u.test(source)
    && /summary\.click\(\)/u.test(source),
    '閉じた最近一覧の子ボタンを直接起動せず、summary操作で一覧を開いてください');
  assert.ok(/summaryAtClick/u.test(source) && /summaryReachable/u.test(source)
    && /if\s*\(summaryReachable\)\s*\{\s*summary\.focus/u.test(source),
  'summary操作の前に実矩形がsidebarのscrollport内へ収まることを検査してください');
  assert.ok(/summaryReachable\s*&&\s*accessibleNamesMatch/u.test(source),
    'summaryのクリック時到達性を最近一覧のsmoke合格条件に含めてください');
  assert.ok(/while\s*\(Date\.now\(\)\s*<\s*expandDeadline\s*&&\s*!details\?\.open\)/u.test(source),
    '実操作後に開示状態の遷移完了を待ってください');
  assert.ok(/getClientRects\(\)\.length\s*>\s*0/u.test(source),
    '最近Sessionの選択buttonが実際に表示されたことを確認してください');
  assert.ok(/sidebar\.scrollTop\s*=\s*Math\.min\(maxScrollTop,\s*Math\.max\(0,\s*desiredScrollTop\)\)/u.test(source)
    && /selectedButtonReachable/u.test(source) && /horizontalContainment/u.test(source),
  '対象Sessionまでの実scroll到達性と領域内の水平配置を測定してください');
  assert.ok(/selectedRect\?\.height\s*\?\?\s*0\)\s*>=\s*44/u.test(source),
    '最近Sessionの選択標的を最低44 CSS px高として確認してください');
  assert.ok(/button\?\.getAttribute\('aria-label'\)/u.test(source),
    '一覧にProject名とSession名を識別できるaccessible nameがあることを確認してください');
  assert.ok(/activeSession\?\.dataset\.sessionId\s*===\s*\$\{JSON\.stringify\(sessionResult\.sessionId\)\}/u.test(source),
    '選択後にアクティブSessionが指定したSession IDへ変わることを確認してください');
  assert.ok(/const selectedEntryPressed\s*=\s*selected\?\.getAttribute\('aria-pressed'\)\s*===\s*'true'/u.test(source)
    && /&&\s*selectedEntryPressed/u.test(source),
    '最近一覧の選択項目自身も現在選択中であることを公開してください');
  assert.ok(source.includes('selectionFocusReturned')
    && source.includes('focusReturnedToRecentSelection') && source.includes('focusReturnedToProjectSelection'),
    'Session切替の再描画後に対応する選択操作へkeyboard focusを戻してください');
  assert.ok(/activeProjectName\s*===\s*selectedEntry\?\.projectName/u.test(source),
    '同名Sessionが他Projectにある場合も、対象Projectを誤らないことを確認してください');
  assert.ok(/recentSessionNavigation:\s*conversationResult\.recentSessionNavigation/u.test(source),
    '最近一覧の実矩形と選択状態をsmoke evidenceへ渡してください');
});
