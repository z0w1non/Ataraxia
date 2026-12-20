import { lstat, mkdir, readFile, realpath, writeFile } from 'node:fs/promises';
import { createHash, randomUUID } from 'node:crypto';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { assessLayoutSamples, assessDialogLayoutSamples } from '../tests-node/electron/layout-audit.js';
import { assessSettingsInteractionEvidence } from './settings-interaction-evidence.js';
import { assessSettingsTabLayout, assessSettingsLayoutVariants } from '../src/electron/gui-smoke-settings-tab-layout.js';
import { assessWorkspaceTextSamples } from '../src/electron/gui-smoke-workspace-text-layout.js';
import { assessDialogTextSamples, assessDialogScrollTextSamples } from '../src/electron/gui-smoke-dialog-text-layout.js';
import { assessContextMenuLayout } from '../src/electron/gui-smoke-context-menu-layout.js';
import { assessLongProjectLabel } from '../src/electron/gui-smoke-project-accordion.js';
import { assessLongSessionLabel } from '../src/electron/gui-smoke-session-management.js';
import { assessSharedHoverLayouts } from '../src/electron/gui-smoke-shared-hover.js';

// 測定した代表配置の証拠を再検査する。画面全体の適合判定は行わない。
export function assessUiRenderEvidence(report, currentFingerprint) {
  if (report?.schemaVersion !== 1 || report.passed !== true || report.uiEvidenceOrigin !== 'source'
      || !/^[a-f0-9]{64}$/u.test(currentFingerprint ?? '')
      || report.uiSourceFingerprintStart !== currentFingerprint
      || report.uiSourceFingerprintEnd !== currentFingerprint
      || typeof report.runtime?.electron !== 'string' || !report.runtime.electron) {
    throw new TypeError('成功した現行ソース版のGUIスモーク証拠が必要です。');
  }
  const settingsInteraction = assessSettingsInteractionEvidence(report.settingsInteractionEvidence);
  if (!settingsInteraction.valid) throw new TypeError('設定操作の両言語の証拠が必要です。');
  if (!assessSettingsTabLayout(report.observed?.settingsTabLayout)
      || !assessSettingsTabLayout(report.observed?.settingsTabLayoutEnglish)) throw new TypeError('設定タブの両言語の配置証拠が必要です。');
  if (!assessSettingsLayoutVariants(report.observed?.settingsLayoutVariants)
      || !assessSettingsLayoutVariants(report.observed?.settingsLayoutVariantsEnglish)) {
    throw new TypeError('設定タブの両言語・両テーマ・両拡大率の配置証拠が必要です。');
  }
  const layout = assessLayoutSamples(report.observed?.layoutSamples);
  const dialogs = assessDialogLayoutSamples(report.observed?.dialogLayoutSamples);
  if (!layout.valid || !dialogs.valid) {
    throw new TypeError('配置測定の再検証に失敗しました。 ' + [...layout.failures, ...dialogs.failures].join('; '));
  }
  if (!assessWorkspaceTextSamples(report.observed?.layoutSamples)) throw new TypeError('作業画面の文字配置証拠が必要です。');
  if (!assessLongProjectLabel(report.observed?.longProjectLabelLayout)) throw new TypeError('長いプロジェクト名の配置証拠が必要です。');
  if (!assessLongSessionLabel(report.observed?.longSessionLabel)) throw new TypeError('長いセッション名の配置証拠が必要です。');
  const dialogText = report.observed?.dialogTextLayout;
  if (!assessDialogTextSamples(dialogText?.samples, dialogText?.expectedIds)
      || !assessDialogTextSamples(dialogText?.zoomSamples, dialogText?.expectedIds)) throw new TypeError('ダイアログの文字配置証拠が必要です。');
  if (!assessDialogScrollTextSamples(dialogText?.scrollSamples, dialogText?.expectedIds)) throw new TypeError('ダイアログのスクロール配置証拠が必要です。');
  const menus = report.observed?.contextMenuLayouts;
  if (!Array.isArray(menus) || menus.length !== 2 || ![1, 2].every((zoom) => menus.some((menu) => menu.zoom === zoom))
      || !menus.every(assessContextMenuLayout)) throw new TypeError('メニューの配置証拠が必要です。');
  if (report.observed?.sharedHoverLayouts != null && !assessSharedHoverLayouts(report.observed.sharedHoverLayouts)) {
    throw new TypeError('共有ホバーの矩形証拠が不正です。');
  }
  return {
    source_fingerprint: currentFingerprint,
    runtime: report.runtime,
    scope: '測定した代表配置のみ。画面全体の適合は未判定。',
    settings_interaction: settingsInteraction,
    shared_hover_layouts: report.observed?.sharedHoverLayouts ?? null,
    settings_tab_layout: report.observed.settingsTabLayout.pages.map(({ id, controls }) => ({ id, control_count: controls.length })),
    settings_tab_layout_english: report.observed.settingsTabLayoutEnglish.pages.map(({ id, controls }) => ({ id, control_count: controls.length })),
    layout_samples: layout.snapshots.map(({ name, viewport, zoomFactor }) => ({ name, viewport, zoomFactor })),
    dialog_samples: dialogs.samples.map(({ name, viewport, zoomFactor }) => ({ name, viewport, zoomFactor })),
  };
}

// GUI報告のログや一時パスを持ち越さず、再検査に必要な測定だけを保存する。
export function createUiRenderEvidence(report, fingerprint, sourceSha256) {
  assessUiRenderEvidence(report, fingerprint);
  if (!/^[a-f0-9]{64}$/u.test(sourceSha256 ?? '')) throw new TypeError('GUI報告のSHA-256が必要です。');
  return { schemaVersion: 1, passed: true, uiEvidenceOrigin: 'source',
    generatedAt: report.generatedAt, sourceReportSha256: sourceSha256,
    uiSourceFingerprintStart: report.uiSourceFingerprintStart, uiSourceFingerprintEnd: report.uiSourceFingerprintEnd,
    runtime: report.runtime, settingsInteractionEvidence: report.settingsInteractionEvidence,
    observed: { settingsTabLayout: report.observed.settingsTabLayout, settingsTabLayoutEnglish: report.observed.settingsTabLayoutEnglish,
      settingsLayoutVariants: report.observed.settingsLayoutVariants, settingsLayoutVariantsEnglish: report.observed.settingsLayoutVariantsEnglish,
      longProjectLabelLayout: report.observed.longProjectLabelLayout,
      longSessionLabel: report.observed.longSessionLabel,
      dialogTextLayout: report.observed.dialogTextLayout,
      contextMenuLayouts: report.observed.contextMenuLayouts,
      sharedHoverLayouts: report.observed.sharedHoverLayouts,
      layoutSamples: report.observed.layoutSamples,
      dialogLayoutSamples: report.observed.dialogLayoutSamples } };
}

export async function saveUiRenderEvidence(report, source, repositoryRoot) {
  const root = await realpath(repositoryRoot);
  const parent = path.join(root, 'runtime');
  if ((await lstat(parent)).isSymbolicLink() || await realpath(parent) !== parent) {
    throw new TypeError('runtimeが作業領域内の通常ディレクトリではありません。');
  }
  const directory = path.join(parent, 'ui-audit');
  await mkdir(directory, { recursive: true });
  const resolved = await realpath(directory);
  const relative = path.relative(root, resolved);
  if (!relative || relative.startsWith('..' + path.sep) || relative === '..' || path.isAbsolute(relative)
      || (await lstat(directory)).isSymbolicLink() || (await lstat(path.dirname(directory))).isSymbolicLink()) {
    throw new TypeError('UI証拠の保存先が作業領域内の通常ディレクトリではありません。');
  }
  const destination = path.join(resolved, `ui-render-${randomUUID()}.json`);
  const evidence = createUiRenderEvidence(report, report.uiSourceFingerprintStart,
    createHash('sha256').update(source).digest('hex'));
  await writeFile(destination, JSON.stringify(evidence, null, 2) + '\n', { flag: 'wx' });
  return destination;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    if (process.argv.length !== 3 && !(process.argv.length === 4 && process.argv[3] === '--save')) {
      throw new TypeError('保持したソース版GUIスモーク報告を1件指定してください。');
    }
    const source = await readFile(process.argv[2], 'utf8');
    const report = JSON.parse(source);
    const repositoryRoot = fileURLToPath(new URL('../', import.meta.url));
    const { readUiSourceFingerprint } = await import('./audit-ui-design.js');
    const fingerprint = await readUiSourceFingerprint(repositoryRoot);
    const assessment = assessUiRenderEvidence(report, fingerprint);
    if (process.argv[3] === '--save') assessment.saved_evidence = await saveUiRenderEvidence(report, source, repositoryRoot);
    console.log(JSON.stringify(assessment, null, 2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
