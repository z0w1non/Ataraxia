import { inspectApplicationConfiguration } from './gui-smoke-application-configuration.js';
import { inspectCommandPolicy } from './gui-smoke-command-policy.js';
import { inspectConversationBranch, inspectConversationExchange } from './gui-smoke-conversation-checks.js';
import { inspectDisplaySettings } from './gui-smoke-display-settings.js';
import { inspectMediaTools } from './gui-smoke-media.js';
import { inspectModelParameterMirror } from './gui-smoke-model-parameters.js';
import { inspectModelPresetManagement, inspectModelPresetImport } from './gui-smoke-model-presets.js';
import { inspectModelProfileManagement } from './gui-smoke-model-profiles.js';
import { inspectMissingModelSelection } from './gui-smoke-koboldcpp-lifecycle.js';
import { inspectProjectAccordion, inspectProjectDuplicateRejection, assessProjectDuplicateRejection,
  inspectProjectRename, inspectLongProjectLabel, assessLongProjectLabel, inspectProjectDeletion,
  inspectKnowledgeNoteRoundTrip } from './gui-smoke-project-accordion.js';
import { inspectFocusedSettingsSearch } from './gui-smoke-settings-search.js';
import { inspectSettingsDrawers, assessSettingsDrawerStates } from './gui-smoke-settings-drawers.js';
import { inspectGuiSettingsNavigation, assessGuiSettingsNavigation } from './gui-smoke-supplemental-operations.js';

async function waitForSmokeWindow() {
  const deadline = Date.now() + 15000;
  while (Date.now() < deadline) {
    if (window.ataraxia && document.querySelector('#settings-view-toggle')
        && document.querySelector('#project-create-open')) return true;
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
  throw new Error('GUI検証の画面が準備できませんでした。');
}

async function createSmokeProject() {
  const projectName = 'HiddenSmoke';
  const deadline = Date.now() + 8000;
  document.querySelector('#project-create-open').click();
  const input = document.querySelector('#project-name');
  input.value = projectName;
  input.dispatchEvent(new Event('input', { bubbles: true }));
  document.querySelector('#project-create-button').click();
  while (Date.now() < deadline) {
    const row = [...document.querySelectorAll('#project-list > li[data-project-name]')]
      .find((item) => item.dataset.projectName === projectName);
    if (row && (await window.ataraxia.projects.list()).includes(projectName)) return { passed: true, projectName };
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
  throw new Error('合成プロジェクトを作成できませんでした。');
}

async function createSmokeSession(projectName) {
  const deadline = Date.now() + 8000;
  const row = [...document.querySelectorAll('#project-list > li[data-project-name]')]
    .find((item) => item.dataset.projectName === projectName);
  if (!row) throw new Error('合成プロジェクトがありません。');
  const accordion = row.querySelector('[data-project-accordion]');
  if (accordion.getAttribute('aria-expanded') !== 'true') accordion.click();
  row.querySelector('[data-create-session]').click();
  while (Date.now() < deadline) {
    const currentRow = [...document.querySelectorAll('#project-list > li[data-project-name]')]
      .find((item) => item.dataset.projectName === projectName);
    const selected = currentRow?.querySelector('[data-session-select][aria-pressed="true"]');
    const sessionId = selected?.dataset.sessionId;
    if (sessionId && !document.querySelector('#conversation-request').disabled
        && (await window.ataraxia.sessions.list(projectName)).some((session) => session.id === sessionId)) {
      return { passed: true, sessionId };
    }
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
  throw new Error('合成セッションを選択できませんでした。');
}

async function submitSmokeConversation(projectName, sessionId, inspect) {
  const request = 'Synthetic GUI conversation request';
  const answer = '合成GUIスモークの最終回答';
  const input = document.querySelector('#conversation-request');
  input.value = request;
  input.dispatchEvent(new Event('input', { bubbles: true }));
  document.querySelector('#conversation-submit').click();
  const deadline = Date.now() + 20000;
  while (Date.now() < deadline) {
    const view = inspect(request, answer);
    if (view.requestRendered && view.answerRendered && view.requestAligned && view.requestTextLeftAligned
        && view.answerAligned && view.ordered && input.value === '') {
      const conversation = await window.ataraxia.conversation.get(projectName, sessionId);
      const passed = conversation.entries.some((entry) => entry.kind === 'user_query' && entry.body === request
        && entry.response_candidates?.some((candidate) => candidate.response_text?.includes(answer)));
      return { passed };
    }
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
  return { passed: false };
}

export function createFocusedGuiPort(window, { verifyConfiguration, getMediaEvidence }) {
  const execute = (script) => window.webContents.executeJavaScript(script, true);
  const call = (fn, ...args) => execute(`(${fn.toString()})(${args.map((arg) =>
    typeof arg === 'function' ? `(${arg.toString()})` : JSON.stringify(arg)).join(',')})`);
  const selectTab = (tab) => execute(`document.querySelector('#settings-tab-${tab}').click(); true`);
  let settingsOpened = false;
  let previousMotion;
  let ready = false;
  return {
    async perform(stage, { projectName, sessionId }) {
      if (!ready) { await call(waitForSmokeWindow); ready = true; }
      switch (stage) {
        case 'settings-search': {
          await execute(`(async () => {
            document.querySelector('#settings-view-toggle').click();
            const deadline = Date.now() + 8000;
            while (document.querySelector('#settings-panel').hidden) {
              if (Date.now() > deadline) throw new Error('設定画面が開きませんでした。');
              await new Promise((resolve) => setTimeout(resolve, 25));
            }
            document.querySelector('#settings-tab-display').click();
          })()`);
          settingsOpened = true;
          previousMotion = await execute(`(async () => {
            const motion = document.querySelector('#gui-reduce-motion');
            const previous = motion.checked;
            if (!previous) motion.click();
            const deadline = Date.now() + 5000;
            while (document.documentElement.dataset.reduceMotion !== 'true') {
              if (Date.now() > deadline) throw new Error('動きを減らす設定が反映されませんでした。');
              await new Promise((resolve) => setTimeout(resolve, 25));
            }
            return previous;
          })()`);
          return { passed: await call(inspectFocusedSettingsSearch) };
        }
        case 'display-settings': {
          const result = await call(inspectDisplaySettings);
          return { passed: result.changedAndRendered && result.restoredAndRendered };
        }
        case 'configuration': {
          const result = await call(inspectApplicationConfiguration);
          return { passed: result.passed && await verifyConfiguration(window) };
        }
        case 'settings-drawers': {
          const result = await call(inspectSettingsDrawers, assessSettingsDrawerStates);
          return { passed: result.settingsDrawersOperated };
        }
        case 'settings-navigation': return { passed: assessGuiSettingsNavigation(await call(inspectGuiSettingsNavigation)) };
        case 'command-policy':
          await selectTab('command-policy');
          return { passed: (await call(inspectCommandPolicy)).passed };
        case 'model-parameters': {
          await selectTab('generation');
          const result = await call(inspectModelParameterMirror);
          return { passed: result.passed && result.restored };
        }
        case 'model-presets':
          await selectTab('generation');
          return { passed: (await call(inspectModelPresetManagement)).passed };
        case 'model-preset-import':
          await selectTab('generation');
          return { passed: (await call(inspectModelPresetImport)).passed };
        case 'model-profiles':
          await selectTab('model-connection');
          await call(inspectMissingModelSelection);
          return { passed: (await call(inspectModelProfileManagement)).passed };
        case 'create-project': return call(createSmokeProject);
        case 'create-session': return call(createSmokeSession, projectName);
        case 'knowledge-notes': {
          const result = await call(inspectKnowledgeNoteRoundTrip, projectName);
          return { passed: Object.values(result).length > 0 && Object.values(result).every((value) => value === true) };
        }
        case 'project-accordion': return { passed: await call(inspectProjectAccordion) === true };
        case 'project-duplicate': return { passed: assessProjectDuplicateRejection(await call(inspectProjectDuplicateRejection, projectName)) };
        case 'project-rename': {
          const result = await call(inspectProjectRename, projectName, 'HiddenSmokeRenamed'.padEnd(64, 'W'), inspectLongProjectLabel);
          return { passed: result.renameCancelled && result.selectionRetained && result.restored && assessLongProjectLabel(result.labelLayout) };
        }
        case 'project-delete': {
          const result = await call(inspectProjectDeletion, projectName, 'HiddenSmokeDisposable');
          return { passed: ['renameCollisionRejected', 'cancelFocused', 'cancelPreserved', 'deleted', 'selectionRetained']
            .every((key) => result[key] === true) };
        }
        case 'conversation-exchange': return call(submitSmokeConversation, projectName, sessionId, inspectConversationExchange);
        case 'conversation-branch': {
          const sessionTitle = await execute(`window.ataraxia.sessions.list(${JSON.stringify(projectName)})
            .then((sessions) => sessions.find((session) => session.id === ${JSON.stringify(sessionId)})?.title)`);
          const result = await call(inspectConversationBranch, projectName, sessionId, 'Synthetic GUI conversation request', sessionTitle);
          return { passed: result.branchCreated && result.originalSelectionRestored && Boolean(result.branchSessionId) };
        }
        case 'media-tools': {
          const result = await call(inspectMediaTools, projectName, sessionId);
          const evidence = getMediaEvidence();
          const checks = ['active', 'imageShown', 'captionEditable', 'imageWasNotInserted', 'imageInserted', 'imageDidNotSend',
            'audioShown', 'audioWasNotInserted', 'audioInserted', 'audioDidNotSend', 'microphoneStarted', 'recordingReady',
            'microphoneNotInserted', 'microphoneTranscriptShown', 'microphoneTranscriptNotInserted', 'microphoneTranscriptInserted',
            'microphoneTranscriptDidNotSend', 'mediaResultDiscarded'];
          return { passed: checks.every((key) => result[key] === true) && evidence.captionPromptForwarded
            && evidence.transcriptionLanguageForwarded && evidence.chromiumWaveValidated };
        }
        default: throw new Error(`不明なGUI検証段階です: ${stage}`);
      }
    },
    async close() {
      if (previousMotion !== undefined) await execute(`(() => {
        const motion = document.querySelector('#gui-reduce-motion');
        if (motion.checked !== ${JSON.stringify(previousMotion)}) motion.click();
      })()`);
      if (settingsOpened) await execute("document.querySelector('#settings-close').click(); true");
    },
  };
}
