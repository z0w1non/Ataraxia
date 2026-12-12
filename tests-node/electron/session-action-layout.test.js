import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

test('SessionメニューはProfile・Preset・Exportを横展開するPopover階層にする', async () => {
  const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
  const [css, renderer] = await Promise.all([
    readFile(path.join(repositoryRoot, 'src', 'electron', 'styles.css'), 'utf8'),
    readFile(path.join(repositoryRoot, 'src', 'electron', 'project-ui.js'), 'utf8'),
  ]);
  assert.ok(/\.session-management-menu\[popover\]\s*\{[^}]*position:\s*fixed/su.test(css), 'Session操作は行レイアウトから独立してください');
  assert.ok(/\.session-management-controls\s*\{[^}]*display:\s*grid\s*;/su.test(css), 'Popover内の操作を共有Gridにしてください');
  assert.match(renderer, /data-session-submenu-trigger/u, '階層遷移用のPopover起動buttonを使ってください');
  assert.match(renderer, /popover\.className = `session-submenu[\s\S]{0,220}popover\.setAttribute\('popover', 'auto'\)/u, '各階層の内容をPopoverにしてください');
  assert.doesNotMatch(renderer, /document\.createElement\('details'\)[\s\S]{0,120}session-(?:agent-profile|model-parameter-preset|export-menu)/u,
    'Profile、Preset、Exportの階層にdetailsを使わないでください');
  assert.doesNotMatch(css, /session-agent-profile:not\(\[open\]\)|session-model-parameter-preset:not\(\[open\]\)|session-export-menu:not\(\[open\]\)/u);
});

test('Sessionのその他操作はアイコンと即時ツールチップで示し、Project操作群はProjectメニューへ置く', async () => {
  const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
  const [css, renderer] = await Promise.all([
    readFile(path.join(repositoryRoot, 'src', 'electron', 'styles.css'), 'utf8'),
    readFile(path.join(repositoryRoot, 'src', 'electron', 'project-ui.js'), 'utf8'),
  ]);
  assert.match(renderer, /sessionActionsSummary\.dataset\.icon\s*=\s*'more'/u);
  assert.match(renderer, /sessionActionsSummary\.dataset\.tooltip\s*=\s*translate\('その他の操作'\)/u);
  assert.doesNotMatch(renderer, /sessionActionsSummary\.textContent\s*=\s*translate\('その他の操作'\)/u);
  assert.ok(/\.icon-button\[data-icon="more"\][\s\S]{0,180}mask-image:\s*url\(["']?\.\.\/\.\.\/assets\/ui-icons\/more\.svg/u.test(css), '共有SVGアイコンを描画してください');
  assert.match(renderer, /projectActionsMenu\.append\(importConversationButton,\s*importPromptPresetsButton,\s*promptVersionsButton,[\s\S]{0,160}quickRequestManageButton\)/u);
  assert.match(renderer, /sessionsSection\.append\(sessionList,\s*archivedSessions,\s*projectProfileDetails\)/u);
});
