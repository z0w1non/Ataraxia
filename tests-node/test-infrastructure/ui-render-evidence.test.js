import test from 'node:test';
import assert from 'node:assert/strict';
import { assessUiRenderEvidence, createUiRenderEvidence } from '../../scripts/audit-ui-render-evidence.js';

test('UI描画証拠は成功した現行ソース版の測定だけを受け付ける', () => {
  const fingerprint = 'a'.repeat(64);
  const report = { schemaVersion: 1, passed: true, uiEvidenceOrigin: 'source',
    uiSourceFingerprintStart: fingerprint, uiSourceFingerprintEnd: fingerprint,
    runtime: { platform: 'win32', electron: '45.6.1' }, layoutSamples: [], dialogLayoutSamples: [] };
  for (const patch of [{ passed: false }, { uiEvidenceOrigin: 'packaged' },
    { uiSourceFingerprintEnd: 'b'.repeat(64) }, { layoutSamples: [] }]) {
    assert.throws(() => assessUiRenderEvidence({ ...report, ...patch }, fingerprint));
  }
});

test('GUIスモークのobserved配下の測定を再検査する', () => {
  const fingerprint = 'a'.repeat(64);
  const report = { schemaVersion: 1, passed: true, uiEvidenceOrigin: 'source',
    uiSourceFingerprintStart: fingerprint, uiSourceFingerprintEnd: fingerprint,
    runtime: { platform: 'win32', electron: '45.6.1' },
    settingsInteractionEvidence: ['ja', 'en'].map((locale) => ({ locale, cancelled: true, failureVerified: true,
      settingsSaveFailureVerified: true, defaultsPersisted: true, defaultsDisplayed: true, coreRestored: true, localizedVerified: true })),
    observed: { settingsTabLayout: { restored: true,
      pages: ['features', 'display', 'background', 'roleplay', 'structured-state', 'application', 'model-management', 'model-connection', 'media-generation', 'generation', 'mcp', 'command-policy', 'openapi', 'lan-web', 'web-search']
        .map((id) => ({ id, selected: true, textOverlaps: [], controls: [{ id: id + '-control', reachable: true, overlaps: [] }] })) },
    layoutSamples: [], dialogLayoutSamples: [] } };
  report.observed.settingsTabLayoutEnglish = report.observed.settingsTabLayout;
  const variants = ['light', 'dark'].flatMap((theme) => [1, 2].map((zoom) => ({ theme, zoom,
    viewport: { width: 1024 / zoom, height: 720 / zoom }, layout: report.observed.settingsTabLayout })));
  assert.throws(() => assessUiRenderEvidence(report, fingerprint), /両テーマ/u);
  report.observed.settingsLayoutVariants = variants;
  report.observed.settingsLayoutVariantsEnglish = variants;
  assert.throws(() => assessUiRenderEvidence(report, fingerprint), /配置測定の再検証/u);
  assert.throws(() => assessUiRenderEvidence({ ...report, observed: { ...report.observed, settingsTabLayout: null } }, fingerprint), /設定タブ/u);
  assert.throws(() => assessUiRenderEvidence({ ...report, observed: { ...report.observed, settingsTabLayoutEnglish: null } }, fingerprint), /設定タブ/u);
  assert.throws(() => createUiRenderEvidence(report, fingerprint, 'invalid'));
});

test('設定操作の証拠が欠けた描画報告を拒否する', () => {
  const fingerprint = 'a'.repeat(64);
  const report = { schemaVersion: 1, passed: true, uiEvidenceOrigin: 'source',
    uiSourceFingerprintStart: fingerprint, uiSourceFingerprintEnd: fingerprint,
    runtime: { electron: '45.6.1' }, observed: { layoutSamples: [], dialogLayoutSamples: [] } };
  assert.throws(() => assessUiRenderEvidence(report, fingerprint), /設定操作/u);
});
