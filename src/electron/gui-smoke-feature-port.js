import { inspectApplicationConfiguration } from './gui-smoke-application-configuration.js';
import { inspectCommandPolicy } from './gui-smoke-command-policy.js';
import { inspectConversationBranch, inspectConversationExchange } from './gui-smoke-conversation-checks.js';
import { inspectTemporaryChat } from './gui-smoke-temporary-chat.js';
import { inspectConversationSettings } from './gui-smoke-conversation-settings.js';
import { inspectSessionGoalRoundTrip } from './gui-smoke-session-goal.js';
import { openGuiSmokeSessionAction } from './gui-smoke-session-management.js';
import { inspectAgentPermissions, inspectAgentApprovalRoundTrip, inspectPermissionProposalCancellation,
  inspectPermissionSessionSwitch, inspectPermissionUpperChange } from './gui-smoke-agent-permissions.js';
import { inspectDisplaySettings } from './gui-smoke-display-settings.js';
import { inspectMediaTools } from './gui-smoke-media.js';
import { inspectMcpToolApproval } from './gui-smoke-mcp-tools.js';
import { inspectModelParameterMirror } from './gui-smoke-model-parameters.js';
import { inspectModelPresetManagement, inspectModelPresetImport } from './gui-smoke-model-presets.js';
import { inspectModelProfileManagement } from './gui-smoke-model-profiles.js';
import { inspectTextModelAcquisition } from './gui-smoke-text-model-acquisition.js';
import { inspectMediaModelAcquisition } from './gui-smoke-media-model-acquisition.js';
import { inspectMediaModelSearch } from './gui-smoke-mixed-media-goal.js';
import { inspectMissingModelSelection } from './gui-smoke-koboldcpp-lifecycle.js';
import { inspectProjectAccordion, inspectProjectDuplicateRejection, assessProjectDuplicateRejection,
  inspectProjectRename, inspectLongProjectLabel, assessLongProjectLabel, inspectProjectDeletion,
  inspectKnowledgeNoteRoundTrip } from './gui-smoke-project-accordion.js';
import { inspectFocusedSettingsSearch } from './gui-smoke-settings-search.js';
import { inspectSettingsDrawers, assessSettingsDrawerStates } from './gui-smoke-settings-drawers.js';
import { inspectGuiSettingsNavigation, assessGuiSettingsNavigation, inspectSettingsSpacing } from './gui-smoke-supplemental-operations.js';
import { createGuiObservedWait, waitForGuiDomState, waitForGuiSmokeState } from './gui-smoke-state-wait.js';
import { installGuiSmokeOperationAudit } from './gui-smoke-operation-audit.js';

async function waitForSmokeWindow(waitForDom) {
  if (!await waitForDom(() => window.ataraxia && document.querySelector('#settings-view-toggle')
      && document.querySelector('#project-create-open'), { timeoutMs: 15000, characterData: false })) {
    throw new Error('GUI検証の画面が準備できませんでした。');
  }
  return true;
}

async function createSmokeProject(waitForState) {
  const projectName = 'HiddenSmoke';
  document.querySelector('#project-create-open').click();
  const input = document.querySelector('#project-name');
  input.value = projectName;
  input.dispatchEvent(new Event('input', { bubbles: true }));
  document.querySelector('#project-create-button').click();
  const result = await waitForState(async () => {
    const row = [...document.querySelectorAll('#project-list > li[data-project-name]')]
      .find((item) => item.dataset.projectName === projectName);
    return row && (await window.ataraxia.projects.list()).includes(projectName);
  }, Boolean, { timeoutMs: 8000 });
  if (result.matched) return { passed: true, projectName };
  throw new Error('合成プロジェクトを作成できませんでした。');
}

async function createSmokeSession(projectName, waitForState) {
  const row = [...document.querySelectorAll('#project-list > li[data-project-name]')]
    .find((item) => item.dataset.projectName === projectName);
  if (!row) throw new Error('合成プロジェクトがありません。');
  const accordion = row.querySelector('[data-project-accordion]');
  if (accordion.getAttribute('aria-expanded') !== 'true') accordion.click();
  row.querySelector('[data-create-session]').click();
  const result = await waitForState(async () => {
    const currentRow = [...document.querySelectorAll('#project-list > li[data-project-name]')]
      .find((item) => item.dataset.projectName === projectName);
    const selected = currentRow?.querySelector('[data-session-select][aria-pressed="true"]');
    const sessionId = selected?.dataset.sessionId;
    return sessionId && !document.querySelector('#conversation-request').disabled
      && (await window.ataraxia.sessions.list(projectName)).some((session) => session.id === sessionId) ? sessionId : null;
  }, Boolean, { timeoutMs: 8000 });
  if (result.matched) return { passed: true, sessionId: result.state };
  throw new Error('合成セッションを選択できませんでした。');
}

async function submitSmokeConversation(projectName, sessionId, inspect, waitForState) {
  const request = 'Synthetic GUI conversation request';
  const answer = '合成GUIスモークの最終回答';
  const input = document.querySelector('#conversation-request');
  input.value = request;
  input.dispatchEvent(new Event('input', { bubbles: true }));
  document.querySelector('#conversation-submit').click();
  const result = await waitForState(async () => {
    const view = inspect(request, answer);
    if (view.requestRendered && view.answerRendered && view.requestAligned && view.requestTextLeftAligned
        && view.answerAligned && view.ordered && input.value === '') {
      const conversation = await window.ataraxia.conversation.get(projectName, sessionId);
      const passed = conversation.entries.some((entry) => entry.kind === 'user_query' && entry.body === request
        && entry.response_candidates?.some((candidate) => candidate.response_text?.includes(answer)));
      return { passed };
    }
    return null;
  }, Boolean, { timeoutMs: 20000 });
  return result.matched ? result.state : { passed: false };
}

export function createFocusedGuiPort(window, { verifyConfiguration, getMediaEvidence, preparePermissionSmoke, preparePermissionBoundarySmoke, conversationMessages, mcpToolMessages,
  guiSmokeLiteralMessages, profileMessages, mediaStatusTranslations }) {
  const execute = (script) => window.webContents.executeJavaScript(script, true);
  const call = (fn, ...args) => execute(`(${fn.toString()})(${args.map((arg) =>
    typeof arg === 'function' ? `(${arg.toString()})` : JSON.stringify(arg)).join(',')})`);
  const observedWait = `(${createGuiObservedWait.toString()})((${waitForGuiSmokeState.toString()}))`;
  const selectTab = (tab) => execute(`document.querySelector('#settings-tab-${tab}').click(); true`);
  let settingsOpened = false;
  let previousMotion;
  let ready = false;
  let reviewInstalled = false;
  return {
    async perform(stage, { projectName, sessionId }) {
      if (!ready) { await call(waitForSmokeWindow, waitForGuiDomState); ready = true; }
      switch (stage) {
        case 'lan-web-certificate': {
          await execute("document.querySelector('#settings-view-toggle').click(); document.querySelector('#settings-tab-lan-web').click(); true");
          settingsOpened = true;
          return { passed: await execute(`(async () => {
            const find = id => document.querySelector('#lan-web-' + id);
            const wait = async predicate => {
              const deadline = Date.now() + 15000;
              while (Date.now() < deadline) {
                if (await predicate()) return true;
                await new Promise(resolve => setTimeout(resolve, 25));
              }
              return false;
            };
            if (!await wait(() => find('create-cert') && find('address').options.length > 1)) return false;
            find('address').value = '192.0.2.1';
            find('address').dispatchEvent(new Event('input', { bubbles: true }));
            find('save').click();
            if (!await wait(async () => (await window.ataraxia.lanWeb('status')).address === '192.0.2.1'
                && !find('create-cert').disabled)) return false;
            find('create-cert').click();
            return wait(async () => {
              const state = await window.ataraxia.lanWeb('status');
              return Boolean(state.certificateSelected && state.keySelected && !state.running
                && state.generatedCertificate?.fingerprint && find('fingerprint').textContent.includes(state.generatedCertificate.fingerprint)
                && !find('export-cert').disabled);
            });
          })()`) === true };
        }
        case 'media-model-search': {
          await execute("document.querySelector('#settings-view-toggle').click(); true");
          settingsOpened = true;
          return { passed: await call(inspectMediaModelSearch) === true };
        }
        case 'settings-search': {
          await execute(`(async () => {
            document.querySelector('#settings-view-toggle').click();
            const wait = (${waitForGuiDomState.toString()});
            if (!await wait(() => !document.querySelector('#settings-panel').hidden, { timeoutMs: 8000, characterData: false }))
              throw new Error('設定画面が開きませんでした。');
            document.querySelector('#settings-tab-display').click();
          })()`);
          settingsOpened = true;
          previousMotion = await execute(`(async () => {
            const motion = document.querySelector('#gui-reduce-motion');
            const previous = motion.checked;
            if (!previous) motion.click();
            const wait = (${waitForGuiDomState.toString()});
            if (!await wait(() => document.documentElement.dataset.reduceMotion === 'true', { characterData: false }))
              throw new Error('動きを減らす設定が反映されませんでした。');
            return previous;
          })()`);
          return { passed: await call(inspectFocusedSettingsSearch, waitForGuiDomState) };
        }
        case 'display-settings': {
          const result = await call(inspectDisplaySettings);
          return { passed: result.changedAndRendered && result.restoredAndRendered };
        }
        case 'configuration': {
          if (!reviewInstalled) {
            await call(installGuiSmokeOperationAudit, { reviewOnly: true });
            reviewInstalled = true;
          }
          let result;
          try {
            result = await execute(`(${inspectApplicationConfiguration.toString()})(
              (${createGuiObservedWait.toString()})((${waitForGuiSmokeState.toString()})))`);
          }
          catch (error) {
            const message = typeof error?.message === 'string' ? error.message : '';
            const reason = message.includes('Synthetic settings operation did not complete.') ? 'configurationWaitTimeout'
              : message.includes('Synthetic settings control is unavailable:') ? 'configurationControlUnavailable'
              : message.includes('設定確認の値が一致しません。') ? 'configurationReviewMismatch' : null;
            const phase = message.match(/\[(review-open|review-cancel|navigation-(?:cancel|discard|save)|field-save-\d{1,2}|field-restore-\d{1,2}|invalid-identifier-\d{1,2}|invalid-indent|reset|api|parameters)\]/u)?.[1];
            return { passed: false, failedChecks: ['configurationException', ...(reason ? [reason] : []),
              ...(phase ? ['configurationWaitPhase-' + phase] : [])] };
          }
          const persisted = await verifyConfiguration(window);
          const checks = { configurationOperations: result.passed, persisted,
            directChangeNoDialog: result.directChangeNoDialog, directChangeSaved: result.directChangeSaved,
            directChangeRestored: result.directChangeRestored, resetCancelledUnchanged: result.resetCancelledUnchanged,
            apiTypeRejected: result.apiTypeRejected };
          return { passed: result.passed && persisted, failedChecks: Object.keys(checks).filter((key) => checks[key] !== true) };
        }
        case 'settings-drawers': {
          if (!settingsOpened) {
            await execute(`(async () => {
              document.querySelector('#settings-view-toggle').click();
              const wait = (${waitForGuiDomState.toString()});
              if (!await wait(() => !document.querySelector('#settings-panel').hidden, { timeoutMs: 8000, characterData: false }))
                throw new Error('設定画面が開きませんでした。');
            })()`);
            settingsOpened = true;
          }
          const result = await call(inspectSettingsDrawers, assessSettingsDrawerStates, waitForGuiDomState);
          return { passed: result.settingsDrawersOperated };
        }
        case 'settings-navigation': {
          const navigation = assessGuiSettingsNavigation(await call(inspectGuiSettingsNavigation));
          return { passed: navigation && await call(inspectSettingsSpacing) };
        }
        case 'command-policy':
          await selectTab('command-policy');
          return { passed: (await call(inspectCommandPolicy, waitForGuiDomState)).passed };
        case 'model-parameters': {
          await selectTab('generation');
          const result = await call(inspectModelParameterMirror);
          return { passed: result.passed && result.restored };
        }
        case 'model-presets':
          await selectTab('generation');
          return { passed: (await call(inspectModelPresetManagement, waitForGuiDomState)).passed };
        case 'model-preset-import':
          await selectTab('generation');
          return { passed: (await call(inspectModelPresetImport, guiSmokeLiteralMessages, waitForGuiDomState)).passed };
        case 'model-profiles':
          await selectTab('model-connection');
          await call(inspectMissingModelSelection, waitForGuiDomState);
          return { passed: (await call(inspectModelProfileManagement, waitForGuiDomState, profileMessages)).passed };
        case 'text-model-acquisition': {
          await selectTab('model-management');
          await execute("document.querySelector('[data-settings-subpage-button=\"models\"]').click(); true");
          const text = await call(inspectTextModelAcquisition, waitForGuiDomState);
          await selectTab('model-management');
          await execute("document.querySelector('[data-settings-subpage-button=\"image-models\"]').click(); true");
          const media = await call(inspectMediaModelAcquisition, waitForGuiDomState);
          return { passed: text.passed && media.passed, failedChecks: text.failedChecks ?? [] };
        }
        case 'create-project': return call(createSmokeProject, waitForGuiSmokeState);
        case 'create-session': return call(createSmokeSession, projectName, waitForGuiSmokeState);
        case 'session-goal': {
          const result = await call(inspectSessionGoalRoundTrip, projectName, sessionId, waitForGuiSmokeState, openGuiSmokeSessionAction);
          return { passed: ['saved', 'edited', 'enabled', 'cleared'].every(key => result[key] === true) };
        }
        case 'knowledge-notes': {
          const result = await call(inspectKnowledgeNoteRoundTrip, projectName);
          return { passed: Object.values(result).length > 0 && Object.values(result).every((value) => value === true) };
        }
        case 'project-accordion': return { passed: await call(inspectProjectAccordion) === true };
        case 'project-duplicate': return { passed: assessProjectDuplicateRejection(await call(inspectProjectDuplicateRejection, projectName, waitForGuiSmokeState)) };
        case 'project-rename': {
          const result = await execute(`(${inspectProjectRename.toString()})(${JSON.stringify(projectName)},
            ${JSON.stringify('HiddenSmokeRenamed'.padEnd(64, 'W'))}, (${inspectLongProjectLabel.toString()}), ${observedWait})`);
          return { passed: result.renameCancelled && result.selectionRetained && result.restored && assessLongProjectLabel(result.labelLayout) };
        }
        case 'project-delete': {
          const result = await execute(`(${inspectProjectDeletion.toString()})(${JSON.stringify(projectName)},
            'HiddenSmokeDisposable', ${observedWait})`);
          return { passed: ['renameCollisionRejected', 'cancelFocused', 'cancelPreserved', 'deleted', 'selectionRetained']
            .every((key) => result[key] === true) };
        }
        case 'conversation-exchange': return call(submitSmokeConversation, projectName, sessionId, inspectConversationExchange, waitForGuiSmokeState);
        case 'conversation-settings-change': {
          const result = await call(inspectConversationSettings, waitForGuiDomState);
          if (result.phase === 'restore-review') console.log('GUI_SETTINGS_RESTORE_STATE:' + JSON.stringify({
            sourcePresent: result.sourcePresent, selectedMatches: result.selectedMatches, undoHidden: result.undoHidden }));
          const checks = ['proposal', 'review', 'cancel', 'review-again', 'save', 'history', 'restore-review', 'restore-save',
            'notAutomaticallySaved', 'values', 'reset', 'cancelled', 'saved', 'hasHistory', 'restored'];
          return { passed: result.passed, failedChecks: checks.filter(key => result.phase === key || result[key] === false)
            .map(key => 'settingsChange-' + key) };
        }
        case 'agent-permission-settings': {
          const result = await call(inspectAgentPermissions, waitForGuiDomState, projectName, sessionId);
          if (!result.passed) return { passed: false, failedChecks: result.phase ? ['permission-' + result.phase] : [] };
          const cleanup = await preparePermissionSmoke({ projectName, sessionId });
          try {
            const approval = await call(inspectAgentApprovalRoundTrip, waitForGuiDomState, projectName, sessionId);
            if (!approval.passed) return { passed: false, failedChecks: ['permission-' + approval.phase] };
          } finally { await cleanup(); }
          const proposal = await call(inspectPermissionProposalCancellation, waitForGuiDomState, projectName, sessionId);
          if (!proposal.passed) return { passed: false, failedChecks: ['permission-' + proposal.phase] };
          const boundary = await preparePermissionBoundarySmoke({ projectName, sessionId });
          try {
            const switched = await call(inspectPermissionSessionSwitch, waitForGuiDomState, projectName, sessionId);
            if (!switched.passed) return { passed: false, failedChecks: ['permission-' + switched.phase] };
            if (!await boundary.checkRevoked()) return { passed: false, failedChecks: ['permission-retry'] };
            const upper = await call(inspectPermissionUpperChange, waitForGuiDomState, projectName, sessionId);
            if (!upper.passed) return { passed: false, failedChecks: ['permission-' + upper.phase] };
            if (!await boundary.checkUpper()) return { passed: false, failedChecks: ['permission-upper-state'] };
            return { passed: true };
          } finally { await boundary.cleanup(); }
        }
        case 'conversation-branch': {
          const temporary = await call(inspectTemporaryChat, projectName, sessionId);
          if (!temporary.passed) {
            console.error('一時セッション境界: ' + JSON.stringify(temporary));
            throw new Error('一時セッション境界を確認できませんでした。');
          }
          const sessionTitle = await execute(`window.ataraxia.sessions.list(${JSON.stringify(projectName)})
            .then((sessions) => sessions.find((session) => session.id === ${JSON.stringify(sessionId)})?.title)`);
          const result = await execute(`(async () => {
            const result = await (${inspectConversationBranch.toString()})(${JSON.stringify(projectName)},
              ${JSON.stringify(sessionId)}, 'Synthetic GUI conversation request', ${JSON.stringify(sessionTitle)},
              ${JSON.stringify(conversationMessages)});
            return { branchCreated: result.branchCreated, originalSelectionRestored: result.originalSelectionRestored,
              branchSessionId: result.branchSessionId };
          })()`);
          return { passed: result.branchCreated && result.originalSelectionRestored && Boolean(result.branchSessionId) };
        }
        case 'media-tools': {
          if (!await execute('window.__ataraxiaGuiSmokeConversationPreview()')) return { passed: false };
          const result = await call(inspectMediaTools, projectName, sessionId, mediaStatusTranslations);
          const evidence = getMediaEvidence();
          const checks = ['active', 'imageShown', 'captionEditable', 'imageWasNotInserted', 'imageInserted', 'imageDidNotSend',
            'audioShown', 'audioWasNotInserted', 'audioInserted', 'audioDidNotSend', 'microphoneStarted', 'recordingReady',
            'microphoneNotInserted', 'microphoneTranscriptShown', 'microphoneTranscriptNotInserted', 'microphoneTranscriptInserted',
            'microphoneTranscriptDidNotSend', 'mediaResultDiscarded'];
          return { passed: checks.every((key) => result[key] === true) && evidence.captionPromptForwarded
            && evidence.transcriptionLanguageForwarded && evidence.chromiumWaveValidated };
        }
        case 'mcp-tools': {
          settingsOpened = true;
          const result = await call(inspectMcpToolApproval, waitForGuiDomState, mcpToolMessages);
          return { passed: result.passed === true };
        }
        default: throw new Error(`不明なGUI検証段階です: ${stage}`);
      }
    },
    async close() {
      if (reviewInstalled) await execute(`(() => {
        window.__ataraxiaGuiSmokeReviewObserver?.disconnect();
        delete window.__ataraxiaGuiSmokeReviewObserver;
      })()`);
      if (previousMotion !== undefined) await execute(`(() => {
        const motion = document.querySelector('#gui-reduce-motion');
        if (motion.checked !== ${JSON.stringify(previousMotion)}) motion.click();
      })()`);
      if (settingsOpened) await execute("document.querySelector('#settings-close').click(); true");
    },
  };
}
