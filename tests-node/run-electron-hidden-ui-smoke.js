import { randomUUID } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { lstat, mkdir, readFile, readdir, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { getGuiSmokeDirectoryName, isOwnedCompactSmokeTemporaryRoot } from '../src/platform/gui-smoke-directory.js';
import { performance } from 'node:perf_hooks';
import path from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import { grantWindowsAppContainerAccess } from '../src/platform/electron-windows-sandbox-access.js';
import { createSmokeChildRunner } from './smoke-child-runner.js';
import { UNCONFIRMED_PROCESS_EXIT_CODE } from './owned-smoke-environment.js';
import { assessSettingsSearchSmoke } from '../src/electron/gui-smoke-settings-search.js';
import { assessWindowsAccessibility } from '../src/electron/gui-smoke-windows-accessibility.js';
import { attachWindowsAccessibilityResponder } from './windows-accessibility-probe.js';
import { assessContextMenuLayoutSamples } from '../src/electron/gui-smoke-context-menu-layout.js';
import { assessSettingsLayoutVariants, assessHiddenEnglishSettingsLayout } from '../src/electron/gui-smoke-settings-tab-layout.js';
import { assessProjectDuplicateRejection } from '../src/electron/gui-smoke-project-accordion.js';
import { assessEmojiPickerOperations } from '../src/electron/gui-smoke-keyboard-shortcuts.js';
import { buildElectronSmokeArguments } from './electron-smoke-diagnostics.js';
import { parseFocusedGuiFeature, assessFocusedGuiResult } from '../src/electron/gui-smoke-feature-plan.js';
import { createChatGptSmokeZip } from './fixtures/stored-zip.js';
import { extractGuiPerformance, extractGuiDetailPerformance, extractGuiOperationTimings, systemBusyFraction } from './test-infrastructure/test-performance-observation.js';
import { performanceContext, readSystemCpuTimes, savePerformanceRecord, readResourceSnapshot, summarizeResourceObservation } from './test-infrastructure/test-performance-store.js';
import { readUiSourceFingerprint } from '../scripts/audit-ui-design.js';
import { createGuiWaitTraceManifest, summarizeGuiWaitTrace } from '../scripts/gui-wait-trace-manifest.js';

const require = createRequire(import.meta.url);
const packaged = process.argv[2] === '--packaged';
const feature = parseFocusedGuiFeature(process.argv.slice(packaged ? 3 : 2));
const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const packagedRoot = path.join(repo, 'dist', 'electron-windows-x64');
const requestedExecutable = process.env.ATARAXIA_PACKAGED_APP_PATH;
let packagedExecutable = path.join(packagedRoot, 'Ataraxia-win32-x64', 'Ataraxia.exe');
if (packaged && requestedExecutable) {
  const resolved = await realpath(requestedExecutable);
  const relative = path.relative(await realpath(packagedRoot), resolved);
  if (!/^Ataraxia-win32-x64(?:-\d{12}_\d+)?[\\/]Ataraxia\.exe$/u.test(relative)) {
    throw new Error('配布版GUI検証には標準配布先または復旧配布先を指定してください。');
  }
  packagedExecutable = resolved;
}
const executable = packaged
  ? packagedExecutable : require('electron');
const appArguments = packaged ? [] : [repo];
const temporaryRoot = await realpath(tmpdir());
const id = randomUUID().replaceAll('-', '');
const shortDirectory = isOwnedCompactSmokeTemporaryRoot(temporaryRoot);
const directoryName = getGuiSmokeDirectoryName(id, { compact: true, ownedTemporaryRoot: shortDirectory });
const root = path.join(temporaryRoot, directoryName);
const marker = path.join(root, '.ataraxia-test-owner');
let stopped = true;
let created = false;
const observationStarted = performance.now();
const observationDate = new Date().toISOString();
const systemBefore = readSystemCpuTimes();
const resourcesBefore = readResourceSnapshot();
let observationStatus = 'failed';
let guiStages = [];
let guiDetails = [];
let guiOperations = [];
let uiFingerprintStart = null;
let waitManifest;

async function verifyTree(directory) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const child = path.join(directory, entry.name);
    const info = await lstat(child);
    if (info.isSymbolicLink() || (typeof info.attributes === 'number' && (info.attributes & 0x400))) {
      throw new Error('Cleanup refused a reparse point.');
    }
    if (info.isDirectory()) await verifyTree(child);
  }
}

try {
  uiFingerprintStart = await readUiSourceFingerprint(repo);
  await mkdir(root);
  await writeFile(marker, id, { flag: 'wx' });
  created = true;
  if (process.env.ATARAXIA_GUI_WAIT_TRACE === '1') {
    if (feature) throw new Error('GUI待機診断は全体スモークを指定してください。');
    waitManifest = await createGuiWaitTraceManifest(repo);
    await writeFile(path.join(root, 'gui-wait-manifest.json'), JSON.stringify(waitManifest), { flag: 'wx' });
  }
  const userData = path.join(root, 'user-data');
  await mkdir(userData);
  const chatGptZipPath = path.join(root, 'chatgpt-export.zip');
  await writeFile(chatGptZipPath, createChatGptSmokeZip(), { flag: 'wx' });
  const config = JSON.parse(await readFile(path.join(repo, 'config.json'), 'utf8'));
  for (const key of ['model_directories', 'transcription_model_directories', 'embedding_model_directories']) {
    config.koboldcpp.paths[key] = [path.join(userData, 'models')];
  }
  config.koboldcpp.paths.transcription_model_file = 'missing-whisper.bin';
  config.koboldcpp.paths.embedding_model_file = 'missing-embedding.gguf';
  const defaultProfile = config.koboldcpp.connection_profiles[0];
  defaultProfile.input_media_types = ['image', 'audio'];
  config.koboldcpp.connection_profiles.push({ ...defaultProfile, id: 'smoke-alt',
    name: '合成スモーク用接続', host: 'localhost', port: 5002 });
  await writeFile(path.join(userData, 'config.json'), JSON.stringify(config), { encoding: 'utf8', flag: 'wx' });
  if (process.platform === 'win32') {
    for (const [directory, rights] of [[root, 'RX'], [userData, 'M']]) {
      grantWindowsAppContainerAccess({ platform: process.platform, directory, rights,
        run: (command, args) => spawnSync(command, args, { encoding: 'utf8', windowsHide: true }) });
    }
  }
  let output = '';
  let errors = '';
  const waitTraceLines = [];
  let waitTraceOverflow = false;
  stopped = false;
  let drainWindowsAccessibility = async () => {};
  const completion = await createSmokeChildRunner()(executable, buildElectronSmokeArguments(['--enable-logging=stderr', ...appArguments,
    '--ataraxia-gui-smoke', id, '--ataraxia-hidden-ui-smoke', ...(feature ? [`--ataraxia-hidden-feature=${feature}`] : [])]), {
    cwd: repo, timeoutMs: 390_000, label: 'Hidden UI smoke', stdio: 'pipe',
    env: { ...process.env, ...(packaged ? { ATARAXIA_PACKAGED_SMOKE: '1' } : {}), ATARAXIA_SMOKE_COMPACT_ROOT: '1', ATARAXIA_SMOKE_SHORT_DIRECTORY: shortDirectory ? '1' : '0', ATARAXIA_SMOKE_CHATGPT_ZIP: chatGptZipPath },
    onSpawn: (child) => {
      if (process.platform === 'win32') drainWindowsAccessibility = attachWindowsAccessibilityResponder(child, userData);
      child.stdout.setEncoding('utf8').on('data', (chunk) => { output = (output + chunk).slice(-4 * 1024 * 1024); });
      if (waitManifest) {
        const lines = createInterface({ input: child.stdout, crlfDelay: Infinity });
        lines.on('line', (line) => {
          if (!line.startsWith('GUI_WAIT_TRACE_HIT:')) return;
          if (waitTraceLines.length >= 5000 || line.length > 1024 * 1024) waitTraceOverflow = true;
          else waitTraceLines.push(line);
        });
      }
      child.stderr.setEncoding('utf8').on('data', (chunk) => { errors = (errors + chunk).slice(-65536); });
    },
  });
  stopped = true;
  await drainWindowsAccessibility();
  guiStages = extractGuiPerformance(output + '\n' + errors);
  guiDetails = extractGuiDetailPerformance(output);
  guiOperations = extractGuiOperationTimings(output + '\n' + errors);
  if (completion.timedOut) observationStatus = 'timeout';
  if (feature) {
    const line = output.split(/\r?\n/u).find((item) => item.startsWith('ATARAXIA_FOCUSED_GUI_RESULT:'));
    if (completion.code !== 0 || !line
        || !assessFocusedGuiResult(feature, JSON.parse(line.slice('ATARAXIA_FOCUSED_GUI_RESULT:'.length)))) {
      throw new Error(`機能別GUI検証に失敗しました (${feature}, ${completion.code}): ${output.slice(-4096)}\n${errors}`);
    }
    console.log(line);
  } else {
  const line = output.split(/\r?\n/u).find((item) => item.startsWith('ATARAXIA_HIDDEN_UI_RESULT:'));
  if (completion.code !== 0 || !line) {
    const stage = output.split(/\r?\n/u).filter((item) => item.startsWith('ATARAXIA_HIDDEN_UI_STAGE:')).at(-1) ?? 'startup';
    throw new Error(`Hidden UI smoke failed (${completion.code}, stage=${stage}): ${output.slice(-4096)}\n${errors}`);
  }
  const result = JSON.parse(line.slice('ATARAXIA_HIDDEN_UI_RESULT:'.length));
  if (process.platform === 'win32' && !assessWindowsAccessibility(result.windowsAccessibility)) {
    throw new Error('Windows UI Automation の操作要素の証拠が不足しています。');
  }
  if (!['ipc-handler', 'accessibility-tree', 'page-capture'].every((stage) =>
    guiOperations.some((entry) => entry.stage === stage && entry.failed === 0))) {
    throw new Error('非表示GUIのIPCまたはアクセシビリティ測定が不足しています。');
  }
  if (result.focusAudit?.initiallyFocused !== false || result.focusAudit?.focusCount !== 0) {
    throw new Error('非表示GUIのフォーカス監査に失敗しました。');
  }
  if (result.conversationExchange?.workflowDisclosure?.passed !== true) throw new Error('Hidden conversation workflow disclosure failed: '
    + JSON.stringify(result.conversationExchange?.workflowDisclosure));
  if (!result.dialogAccessibilityAudit?.passed || result.dialogAccessibilityAudit.dialogCount < 1
      || result.dialogAccessibilityAudit.confirmationCount < 1) throw new Error('Hidden dialog accessibility audit is missing.');
  if (!result.commandPolicy?.passed) throw new Error('Hidden command policy failed: ' + JSON.stringify(result.commandPolicy));
  if (!result.conversationImports?.passed) throw new Error('Hidden conversation import failed: ' + JSON.stringify(result.conversationImports));
  if (!result.conversationContextVisibility?.passed) throw new Error('Hidden conversation context visibility failed: ' + JSON.stringify(result.conversationContextVisibility));
  if (!result.messageTranslation?.passed) throw new Error('Hidden message translation failed: ' + JSON.stringify(result.messageTranslation));
  if (!result.conversationMarkdown?.passed) throw new Error('Hidden Markdown rendering failed: ' + JSON.stringify(result.conversationMarkdown));
  if (!result.conversationQuote?.passed) throw new Error('Hidden conversation quote failed: ' + JSON.stringify(result.conversationQuote));
  if (!result.orphanCleanup?.enabledWithOrphans || !result.orphanCleanup.orphanCleanupConfirmationShown
      || !result.orphanCleanup.orphanCleanupCancelPreserved || !result.orphanCleanup.orphanCleanupConfirmed
      || !result.orphanCleanup.orphanCleanupReadback || !result.orphanCleanup.blobFileAbsent || !result.orphanCleanup.dialogClosed) {
    throw new Error('Hidden orphan cleanup failed: ' + JSON.stringify(result.orphanCleanup));
  }
  if (!result.conversationCopy?.visible || !result.conversationCopy.copied || !result.conversationCopy.originalSessionSelected
      || !result.conversationCopy.clipboardMatches || !result.conversationCopy.statusCopied) {
    throw new Error('Hidden conversation copy failed: ' + JSON.stringify(result.conversationCopy));
  }
  if (!result.temporaryChat?.passed) throw new Error('Hidden temporary chat failed: ' + JSON.stringify(result.temporaryChat));
  if (!result.sessionBranchNavigation?.passed) throw new Error('Hidden branch navigation failed: ' + JSON.stringify(result.sessionBranchNavigation));
  if (!result.relatedConversation?.passed) throw new Error('Hidden related conversation or summary failed: ' + JSON.stringify(result.relatedConversation));
  if (!result.chatGptZipImport?.passed) throw new Error('Hidden ChatGPT ZIP import failed: ' + JSON.stringify(result.chatGptZipImport));
  if (!result.modelComparison || !Object.values(result.modelComparison).every((value) => value === true)) {
    const stage = output.split(/\r?\n/u).find((item) => item.startsWith('ATARAXIA_HIDDEN_UI_STAGE:model-comparison-complete'));
    throw new Error('Hidden model comparison failed: ' + (stage ?? JSON.stringify(result.modelComparison)));
  }
  if (!result.sessionSearchTooltip?.shown || !result.sessionSearchTooltip?.restored
      || !result.modalTooltip?.modalTooltipTopLayer || !result.modalTooltip?.modalTooltipRestored || !result.modalTooltip?.dialogOperated
      || !result.displaySettings?.changedAndRendered || !result.displaySettings?.restoredAndRendered
      || !assessSettingsLayoutVariants(result.settingsLayoutVariants)
      || !result.settingsSearchStickyZoom?.passed || !result.expandedComposerZoom?.close?.reachable || !result.expandedComposerZoom.focusReturned
      || !result.expandedComposerZoom.draftRestored || result.expandedComposerZoom.zoomFactor !== 2
      || !assessProjectDuplicateRejection(result.projectDuplicateRejected)
      || result.recreatedProjectControls !== true || result.recentSessionsDisclosure !== true
      || !result.projectCreateValidation.invalidProjectCreateRejected || !result.projectCreateValidation.projectCreateDialogClosed
      || !assessEmojiPickerOperations(result.emojiPicker)
      || ![result.keyboardCommands.settingsOpened, result.keyboardCommands.conversationOpened, result.keyboardCommands.searchFocused,
        result.keyboardCommands.requestFocused, result.keyboardCommands.boldApplied, result.keyboardCommands.inlineApplied,
        result.keyboardCommands.ctrlEnterSubmitted].every(Boolean)
      || !result.projectDeletion?.cancelFocused || !result.projectDeletion.cancelPreserved || !result.projectDeletion.deleted
      || !result.recentSessionLimit?.passed
      || !result.configurationOperations?.passed || !result.configurationOperations.persisted
      || !result.modelParameterMirror?.passed || !result.modelParameterMirror.restored
      || !result.modelPresetManagement?.passed
      || !result.modelPresetImport?.passed
      || !result.modelProfileManagement?.passed
      || !result.mcpResourcePrompt?.passed
      || !result.mcpToolApproval?.passed
      || !result.mcpBearer?.passed || !result.mcpBearer.ciphertextNoPlaintext
      || !result.openapi?.passed || !result.openapi.encrypted || !result.openapi.deleted
      || !result.webResearch?.passed || !result.webResearch.persisted
      || !result.mediaTools?.passed || !result.mediaTools.chromiumWaveValidated
      || !result.koboldcppLifecycle?.processStartedVisible || !result.koboldcppLifecycle.processStoppedVisible
      || !result.koboldcppLifecycle.processStartupStopEnabled || !result.koboldcppLifecycle.processStartupStoppedVisible
      || !result.koboldcppLifecycle.processUnexpectedExitVisible || !result.koboldcppLifecycle.processStartupFailureVisible
      || !result.projectDeletion.selectionRetained || !result.projectRename?.restored
      || !result.projectRename.renameCancelled || !result.projectRename.selectionRetained
      || !result.conversationBranch?.branchCreated || !result.conversationBranch.originalSelectionRestored
      || !result.regeneration?.conversationQueryRegenerationOperation
      || !result.queryEdit?.saved || !result.queryEdit.restored || !result.queryEdit.reportsUnchanged
      || !result.sessionManagement?.renameOpened || !result.sessionManagement.renameCancelled || !result.sessionManagement.renameSaved
      || !result.sessionManagement.tagsCancelled || !result.sessionManagement.tagsInvalidRejected || !result.sessionManagement.tagsSaved
      || !result.sessionManagement.statusSaved || !result.sessionManagement.prioritySaved || !result.sessionManagement.pinnedSaved
      || !result.sessionManagement.unreadSaved || !result.sessionManagement.classificationRestored
      || !result.sessionSummary || !result.sessionSummary.cancelPreserved || !result.sessionSummary.generatedUnsaved
      || !result.sessionSummary.saved || !result.sessionSummary.restored
      || !result.sessionGoal?.saved || !result.sessionGoal.edited || !result.sessionGoal.enabled || !result.sessionGoal.cleared
      || !result.sessionGoal.instructionDiscarded || !result.sessionGoal.instructionDraftBlocked
      || !result.sessionGoal.instructionSaved || !result.sessionGoal.instructionRestored
      || !result.knowledgeNotes || !result.knowledgeNotes.cancelPreserved || !result.knowledgeNotes.invalidRejected
      || !result.knowledgeNotes.imported || !result.knowledgeNotes.edited
      || !result.knowledgeNotes.knowledgeEditPreviewShown || !result.knowledgeNotes.knowledgeNoteSavedInUi
      || !result.knowledgeNotes.knowledgeWorldInfoPreviewShown || !result.knowledgeNotes.knowledgeWorldInfoPersisted
      || !result.knowledgeNotes.knowledgeCharacterCardJsonPreviewShown || !result.knowledgeNotes.knowledgeCharacterCardJsonCancelPreserved
      || !result.knowledgeNotes.knowledgeCharacterCardJsonPersisted || !result.knowledgeNotes.knowledgePdfPreviewShown
      || !result.knowledgeNotes.knowledgePdfPersisted || !result.knowledgeNotes.knowledgeCharacterBookPreviewShown
      || !result.knowledgeNotes.knowledgeCharacterBookPersisted
      || !result.quickRequests?.importPreviewShown || !result.quickRequests.importPreviewCancelled
      || !result.quickRequests.quickRequestPersisted
      || !result.sessionSnapshot?.createdAndRendered || !result.sessionSnapshot.restoreConfirmationShown
      || !result.sessionSnapshot.restoreCancelPreservedConversation || !result.sessionSnapshot.restoreConfirmationReopened
      || !result.sessionSnapshot.restoreDialogClosed || !result.sessionSnapshot.restoreStatusMatches
      || !result.sessionSnapshot.restoreEntriesMatch || !result.sessionSnapshot.restoredAndRendered
      || !result.sessionSnapshot.deleteConfirmationShown || !result.sessionSnapshot.deletedAndRendered
      || !result.sessionSnapshot.sessionSnapshotCleanup?.disabledMatchesStorage || !result.sessionSnapshot.dialogClosed
      || !result.sessionManagement.deleteLayoutAligned || !result.sessionManagement.deleteCancelFocused || !result.sessionManagement.deleteCancelled || !result.sessionManagement.deleted
      || !result.sessionArchive?.activeListHasNoArchivedSession || !result.sessionArchive.archiveSectionShowsSession || !result.sessionArchive.restored
      || !result.conversationExchange?.requestRendered || !result.conversationExchange.answerRendered
      || !result.conversationExchange.requestTextLeftAligned
      || !result.conversationExchange.persisted || !result.conversationExchange.draftCleared
      || !result.conversationExchange.composerPassed || !result.conversationExchange.comparisonPassed
      || !result.conversationExchange.promptInspection?.passed || !result.conversationExchange.promptInspection.details.discarded
      || !result.reporterContinuation?.passed || !result.reporterContinuation.details?.persisted
      || !result.followUpInsertion?.passed || !result.followUpInsertion.details?.conversationUnchanged
      || !result.promptComponentEditor?.passed
      || !result.responseRefinement?.passed
      || !result.sessionSearchSyntax?.sessionSearchSyntaxPassed
      || !result.conversationExport?.passed
      || !result.conversationImports?.passed
      || !result.conversationContextVisibility?.passed
      || !result.messageTranslation?.passed
      || !result.conversationMarkdown?.passed
      || !result.conversationQuote?.passed
      || !result.temporaryChat?.passed
      || !result.sessionBranchNavigation?.passed
      || !result.relatedConversation?.passed
      || !result.modelComparison?.candidatesSaved || !result.modelComparison.cancelPreservedState
      || !result.modelComparison.snapshotSelectedAndRestored || !result.modelComparison.originalReselected
      || !result.shortcutsDialog || !result.projectAccordion || !result.viewTransitions?.viewControlRelationshipValid
      || !result.viewTransitions?.viewTransitionFocusValid || !result.viewTransitions?.viewRestored
      || !assessContextMenuLayoutSamples(result.contextMenuLayouts)
      || !result.coreGenerationPolicyUpdated
      || !result.settingsDrawers?.settingsDrawersOperated || !assessSettingsSearchSmoke(result.settingsSearch) || !result.rendered || !result.searchOperated || !result.searchCleared || !result.captured
      || !result.settingsLoaded || !result.returned) throw new Error('Hidden UI checks failed. Boolean false fields: '
        + Object.entries(result).filter(([, value]) => value === false).map(([key]) => key).join(', '));
  const summary = { result: 'pass', windowsAccessibility: result.windowsAccessibility, rendered: result.rendered, searchOperated: result.searchOperated,
    searchCleared: result.searchCleared, captured: result.captured, settingsLoaded: result.settingsLoaded,
    returned: result.returned, coreGenerationPolicyUpdated: result.coreGenerationPolicyUpdated === true, projectDeletionPassed: true, projectRenamePassed: true, conversationBranchPassed: true, regenerationPassed: true, queryEditPassed: true, sessionManagementPassed: true, sessionArchivePassed: true,
    expandedComposerPassed: true, textComparisonPassed: true, configurationOperationsPassed: true, modelParameterMirrorPassed: true, modelPresetManagementPassed: true, modelPresetImportPassed: true, modelProfileManagementPassed: true, mcpResourcePromptPassed: true, mcpToolApprovalPassed: true, displaySettingsPassed: true, modalTooltipPassed: true, sessionSearchTooltipPassed: true, recentSessionLimitPassed: true,
    conversationExchangePassed: true, reporterContinuationPassed: true, conversationExportPassed: true, conversationImportsPassed: true, chatGptZipImportPassed: true, promptComponentEditorPassed: true, responseRefinementPassed: true, sessionSearchSyntaxPassed: true, modelComparisonPassed: true, koboldcppLifecyclePassed: true, shortcutsDialogPassed: true, projectAccordionPassed: true, settingsDrawersPassed: true, settingsSearchPassed: true,
    contextMenuLayoutPassed: true, settingsSearchPlacements: result.settingsSearch.settingsSearchPlacements.length,
    settingsSearchLabelRoutes: result.settingsSearch.settingsSearchLabelRoutes.length, japaneseSettingsLayoutPassed: true };
  await writeFile(path.join(userData, 'config.json'), JSON.stringify({ ...config, interface_language: 'English' }), 'utf8');
  let englishOutput = '';
  let englishErrors = '';
  stopped = false;
  const english = await createSmokeChildRunner()(executable, buildElectronSmokeArguments(['--enable-logging=stderr', ...appArguments,
    '--ataraxia-gui-smoke', id, '--ataraxia-hidden-ui-smoke', '--ataraxia-hidden-locale-zoom']), {
    cwd: repo, timeoutMs: 150_000, label: 'Hidden English settings layout', stdio: 'pipe',
    env: { ...process.env, ...(packaged ? { ATARAXIA_PACKAGED_SMOKE: '1' } : {}), ATARAXIA_SMOKE_COMPACT_ROOT: '1', ATARAXIA_SMOKE_SHORT_DIRECTORY: shortDirectory ? '1' : '0', ATARAXIA_SMOKE_CHATGPT_ZIP: chatGptZipPath },
    onSpawn: (child) => {
      child.stdout.setEncoding('utf8').on('data', (chunk) => { englishOutput = (englishOutput + chunk).slice(-4 * 1024 * 1024); });
      child.stderr.setEncoding('utf8').on('data', (chunk) => { englishErrors = (englishErrors + chunk).slice(-4096); });
    },
  });
  stopped = true;
  if (english.timedOut) observationStatus = 'timeout';
  const englishLine = englishOutput.split(/\r?\n/u).find((line) => line.startsWith('GUI_HIDDEN_LOCALE_ZOOM_RESULT:'));
  if (english.code !== 0 || !englishLine || !assessHiddenEnglishSettingsLayout(JSON.parse(englishLine.slice('GUI_HIDDEN_LOCALE_ZOOM_RESULT:'.length)))) {
    throw new Error(`Hidden English settings layout failed (${english.code}): ${englishOutput.slice(-4096)}\n${englishErrors}`);
  }
  console.log(JSON.stringify({ ...summary, englishSettingsLayoutPassed: true }));
  }
  if (waitManifest) {
    const current = await createGuiWaitTraceManifest(repo);
    if (current.populationSha256 !== waitManifest.populationSha256 || current.filesSha256 !== waitManifest.filesSha256) {
      throw new Error('GUI待機診断中に対象が変更されました。');
    }
    if (waitTraceOverflow) throw new Error('GUI待機診断の出力が上限を超えました。');
    const trace = summarizeGuiWaitTrace(waitTraceLines.join('\n'), waitManifest);
    if (trace.dropped || !trace.observedKeys.length) throw new Error('GUI待機診断の観測が不完全です。');
    const directory = path.join(repo, 'runtime', 'gui-wait-traces');
    await mkdir(directory, { recursive: true });
    if (await realpath(directory) !== directory) throw new Error('GUI待機診断の出力先が不正です。');
    const report = path.join(directory, 'trace-' + randomUUID() + '.json');
    await writeFile(report, JSON.stringify({ ...trace, smokePassed: true, platform: process.platform,
      node: process.version, recordedAt: new Date().toISOString() }), { flag: 'wx' });
    console.log('GUI_WAIT_TRACE_RESULT:' + JSON.stringify({ report, observed: trace.observedKeys.length,
      unobserved: trace.unobservedLocations }));
  }
  observationStatus = guiStages.length ? 'passed' : 'incomplete';
} catch (error) {
  if (error?.code !== 'PROCESS_TREE_TERMINATION_UNCONFIRMED') throw error;
  process.exitCode = UNCONFIRMED_PROCESS_EXIT_CODE;
  process.stderr.write(`GUI子プロセスの終了が未確認です。テスト領域を保持します ${root}\n`);
} finally {
  let uiFingerprintEnd = null;
  try { uiFingerprintEnd = await readUiSourceFingerprint(repo); } catch { /* 指紋を取得できなければ未確認とする。 */ }
  const stable = uiFingerprintStart !== null && uiFingerprintStart === uiFingerprintEnd;
  if (!stable && observationStatus === 'passed') {
    observationStatus = 'incomplete';
    process.exitCode = 1;
  }
  const recordId = await savePerformanceRecord(repo, {
    schema_version: 1, recorded_at: observationDate,
    context: performanceContext('gui-hidden:' + (feature ?? 'all'), packaged ? 'packaged-hidden' : 'electron-hidden'),
    status: observationStatus, elapsed_ms: Math.round(performance.now() - observationStarted),
    system_busy_fraction: systemBusyFraction(systemBefore, readSystemCpuTimes()),
    resources: summarizeResourceObservation(resourcesBefore, readResourceSnapshot()),
    timed_out: observationStatus === 'timeout',
    files: guiStages.map(({ stage, elapsed_ms }) => ({ file: 'gui/' + stage, elapsed_ms, passed: observationStatus === 'passed' })),
    stages: guiStages, details: guiDetails, operations: guiOperations, checkout_ui_sha256: uiFingerprintStart, checkout_ui_stable: stable,
  });
  if (!recordId && observationStatus === 'passed') process.exitCode = 1;
  process.stdout.write('GUI_HIDDEN_EVIDENCE:' + JSON.stringify({ feature: feature ?? 'all', status: observationStatus,
    node: process.version, platform: process.platform, arch: process.arch, ui_sha256: uiFingerprintStart,
    stable, record_id: recordId }) + '\n');
  if (created && stopped) {
    const info = await lstat(root);
    const owner = await lstat(marker);
    if (path.dirname(root) !== temporaryRoot || await realpath(root) !== root || !info.isDirectory()
        || info.isSymbolicLink() || !owner.isFile() || owner.isSymbolicLink() || owner.nlink !== 1
        || await readFile(marker, 'utf8') !== id) throw new Error('Cleanup ownership mismatch.');
    await verifyTree(root);
    await rm(root, { recursive: true });
  }
}
