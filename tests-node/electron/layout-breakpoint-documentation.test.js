import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const [styles, audit, verification] = await Promise.all([
  readFile(new URL('../../src/electron/styles.css', import.meta.url), 'utf8'),
  readFile(new URL('./layout-audit.js', import.meta.url), 'utf8'),
  readFile(new URL('../../docs/GUI_OPERATION_VERIFICATION.md', import.meta.url), 'utf8'),
]);

test('実画面配置記録のsplit/stacked境界はElectron CSS breakpointと一致する', () => {
  const cssBreakpoint = Number(styles.match(/@media\s*\(min-width:\s*(\d+(?:\.\d+)?)rem\)/u)?.[1]);
  const auditGeometry = audit.match(/const workspaceGeometry = Object\.freeze\(\{\s*rootRemPx:\s*(\d+(?:\.\d+)?),\s*splitBreakpointRem:\s*(\d+(?:\.\d+)?)/u);
  const auditBreakpoint = Number(auditGeometry?.[1]) * Number(auditGeometry?.[2]);
  assert.ok(Number.isFinite(cssBreakpoint) && Number.isFinite(auditBreakpoint));
  assert.equal(cssBreakpoint * 16, auditBreakpoint,
    'CSS media queryと実配置監査で同じ既定16px root fontの閾値を使ってください');
  const placement = verification.split('さらに、smokeが開いた全`details`')[1]?.split('\n\n')[0] ?? '';
  assert.match(placement, new RegExp(`${cssBreakpoint}rem以上`, 'u'),
    '現行配置記録は実装CSSのbreakpointを説明してください');
  assert.doesNotMatch(placement, /1120 CSS px/u,
    '過去の1120px初期配置規則を現行規則として記載しないでください');
});

test('split領域の幅計算はmain余白、sidebar範囲、gapを現行CSSから導く', () => {
  const geometry = audit.match(/const workspaceGeometry = Object\.freeze\(\{\s*rootRemPx:\s*(\d+(?:\.\d+)?),\s*splitBreakpointRem:\s*(\d+(?:\.\d+)?),\s*mainInlineGutterRem:\s*(\d+(?:\.\d+)?),\s*projectPanelMinimumRem:\s*(\d+(?:\.\d+)?),\s*projectPanelMaximumRem:\s*(\d+(?:\.\d+)?),\s*workspaceGapRem:\s*(\d+(?:\.\d+)?),?\s*\}\)/u);
  assert.ok(geometry, '配置監査はCSS由来の名前付き寸法からsplit幅を導いてください');
  const [rootRemPx, breakpointRem, mainGutterRem, sidebarMinimumRem, sidebarMaximumRem, gapRem] = geometry.slice(1).map(Number);
  const mainWidth = styles.match(/main\s*\{[^}]*width:\s*min\(88rem,\s*calc\(100vw\s*-\s*(\d+(?:\.\d+)?)rem\)\)/u);
  const workspaceGap = styles.match(/#secondary-view\s*\{[^}]*gap:\s*(\d+(?:\.\d+)?)(?:rem)?\s*;/u);
  const splitLayout = styles.match(/@media\s*\(min-width:\s*55rem\)[\s\S]*?#secondary-view\s*\{([^}]+)\}/u)?.[1] ?? '';
  const sidebarTracks = splitLayout.match(/grid-template-columns:\s*minmax\((\d+(?:\.\d+)?)rem,\s*(\d+(?:\.\d+)?)rem\)\s+minmax\(0,\s*1fr\)/u);
  assert.ok(mainWidth && workspaceGap && sidebarTracks, '現行CSSのmain幅、workspace gap、sidebar trackを取得してください');
  assert.equal(mainGutterRem, Number(mainWidth[1]));
  assert.equal(gapRem, Number(workspaceGap[1]));
  assert.equal(sidebarMinimumRem, Number(sidebarTracks[1]));
  assert.equal(sidebarMaximumRem, Number(sidebarTracks[2]));
  assert.equal(breakpointRem, Number(styles.match(/@media\s*\(min-width:\s*(\d+(?:\.\d+)?)rem\)/u)?.[1]));
  const minimumMainAtBreakpoint = (breakpointRem - mainGutterRem) * rootRemPx;
  const minimumPrimaryTrack = minimumMainAtBreakpoint - sidebarMaximumRem * rootRemPx - gapRem * rootRemPx;
  assert.equal(minimumPrimaryTrack, 464, '最小split幅からプロジェクトパネル最大幅とgapを差し引いてください');
});
