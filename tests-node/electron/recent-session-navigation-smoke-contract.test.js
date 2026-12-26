import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('最近Session一覧は開示操作で表示され、選択後もProjectとSessionの識別子が一致する', async () => {
  const source = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  assert.ok(/const summary = details\?\.querySelector\(':scope > summary'\)/u.test(source)
    && /summary\.click\(\)/u.test(source),
    '最近一覧が閉じている場合だけsummary操作で開いてください');
  assert.ok(/summaryAtClick/u.test(source) && /summaryReachable/u.test(source)
    && /if\s*\(summaryReachable\s*&&\s*!details\.open\)\s*\{\s*summary\.focus/u.test(source),
  'summary操作の前に実矩形がsidebarのscrollport内へ収まることを検査してください');
  assert.ok(/summaryReachable\s*&&\s*accessibleNamesMatch/u.test(source),
    'summaryのクリック時到達性を最近一覧のsmoke合格条件に含めてください');
  assert.ok(/await\s*\(\$\{waitForGuiDomState\.toString\(\)\}\)\(\(\)\s*=>\s*!\(!details\?\.open\),\s*\{\s*timeoutMs:\s*Math\.max\(1,\s*expandDeadline\s*-\s*Date\.now\(\)\),\s*events:\s*\[[^\]]*'toggle'/u.test(source),
    '実操作後に開示状態の遷移完了を待ってください');
  assert.ok(/getClientRects\(\)\.length\s*>\s*0/u.test(source),
    '最近Sessionの選択buttonが実際に表示されたことを確認してください');
  assert.ok(/const getMaxScrollTop = \(\) => sidebar \? Math\.max\(0, sidebar\.scrollHeight - sidebar\.clientHeight\) : 0/u.test(source)
    && /sidebar\.scrollTop\s*=\s*Math\.min\(getMaxScrollTop\(\),\s*Math\.max\(0,\s*desiredScrollTop\)\)/u.test(source)
    && /selectedButtonReachable/u.test(source) && /horizontalContainment/u.test(source),
  '開示で高さが変わった後の実scroll範囲で対象Sessionの到達性と水平配置を測定してください');
  assert.ok(/selectedRect\?\.height\s*\?\?\s*0\)\s*>=\s*44/u.test(source),
    '最近Sessionの選択標的を最低44 CSS px高として確認してください');
  assert.ok(/sidebarScrollMetrics/u.test(source) && /getComputedStyle\(sidebar\)/u.test(source),
    '到達不能時にscrollportと描画子要素の実寸・overflowを診断情報へ記録してください');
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
  assert.ok(/while\s*\(Date\.now\(\)\s*<\s*deadline\s*&&\s*!activeSessionMatches\(\)\)[\s\S]{0,450}selected\?\.focus\(\{\s*preventScroll:\s*true\s*\}\)/u.test(source),
    '選択状態が反映された後、最近一覧で操作した項目へfocusを戻してください');
  assert.ok(/activeProjectName\s*===\s*selectedEntry\?\.projectName/u.test(source),
    '同名Sessionが他Projectにある場合も、対象Projectを誤らないことを確認してください');
  assert.ok(/recentSessionNavigation:\s*conversationResult\.recentSessionNavigation/u.test(source),
    '最近一覧の実矩形と選択状態をsmoke evidenceへ渡してください');
});

test('最近のセッションはネイティブの折りたたみで一覧を開閉する', async () => {
  const html = await readFile(new URL('../../src/electron/index.html', import.meta.url), 'utf8');
  assert.match(html, /<details id="recent-sessions-details" class="ui-disclosure">\s*<summary class="ui-disclosure-trigger">最近のセッション<\/summary>[\s\S]*?id="recent-session-list"[\s\S]*?<\/details>/u);
});
