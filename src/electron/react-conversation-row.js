import { createElement as element, useState } from 'react';
import { ConversationActions } from './react-conversation-actions.js';
import { CandidateNavigationControls } from './react-conversation-navigation.js';
import { WorkflowDetailsContents } from './react-conversation-workflow.js';
import { ConversationQuote } from './react-conversation-quote.js';
import { UiButton } from './react-ui-components.js';
import { ConversationMediaPreview } from './react-conversation-media-preview.js';
import { formatWorkflowDuration } from './workflow-display.js';

function Avatar({ source, kind }) {
  return source ? element('img', { className: 'conversation-roleplay-avatar', 'data-roleplay-avatar': kind, alt: '', src: source }) : null;
}

function Quote({ quote, mountQuote, translate }) {
  return element(ConversationQuote, { quote, mountQuote, label: translate('選択箇所を引用') });
}

function MessageTime({ timestamp, body, sourceKind, countTokens }) {
  let observer;
  let active = true;
  const attach = (node) => {
    if (!node) { active = false; observer?.disconnect(); return; }
    const measure = () => {
      observer?.disconnect();
      if (!countTokens || !body || !sourceKind) return;
      void countTokens(body, sourceKind).then((result) => {
        if (active && Number.isSafeInteger(result?.token_count)) {
          node.textContent = ' ' + new Intl.NumberFormat().format(result.token_count) + ' tokens';
        }
      }).catch(() => {});
    };
    if (typeof IntersectionObserver === 'function') {
      observer = new IntersectionObserver((entries) => { if (entries.some(entry => entry.isIntersecting)) measure(); });
      observer.observe(node.parentElement ?? node);
    } else measure();
  };
  return element('time', { className: 'conversation-entry-timestamp', dateTime: timestamp.value }, timestamp.text,
    countTokens && body && sourceKind ? element('span', { ref: attach }) : null);
}

function SettingsProposal({ proposal, review, translate }) {
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  return element('div', { className: 'conversation-settings-proposal' },
    element('button', { type: 'button', className: 'ui-button', disabled: busy || status === 'saved',
      onClick: async () => {
        setBusy(true);
        try { if (await review(proposal)) setStatus('saved'); }
        catch { setStatus('error'); }
        finally { setBusy(false); }
      } }, translate('設定変更案を確認')),
    element('p', { role: 'status' }, status === 'saved' ? translate('設定を保存しました。')
      : status === 'error' ? translate('設定が変更されたか、保存できませんでした。') : ''));
}

export function ConversationRow({ model, translate, mountQuote, reviewSettingsProposal, openSettingsHistory, reviewPermissionProposal, openMenu, previewMedia, useImageReference, countTokens, streamFadeMs = 0 }) {
  const { index, kind, label, avatar, workflow, quote, actions, navigation, timestamp, duration, attachments } = model;
  const message = kind === 'user_query' || kind === 'assistant_report';
  const content = [
    quote ? element(Quote, { key: 'quote', quote, mountQuote, translate }) : element('p', { key: 'body' },
      streamFadeMs > 0 ? element('span', { className: 'streaming-new-text', style: { animationDuration: streamFadeMs + 'ms' } }, model.body) : model.body),
    model.permissionProposal && reviewPermissionProposal ? element('button', { key: 'permission-proposal',
      type: 'button', className: 'ui-button', onClick: event => reviewPermissionProposal(model.permissionProposal, event.currentTarget) },
    translate('権限変更案を確認')) : null,
    model.settingsProposal && reviewSettingsProposal ? element(SettingsProposal, { key: 'settings-proposal',
      proposal: model.settingsProposal, review: (proposal) => reviewSettingsProposal(proposal, model.entryId), translate }) : null,
    navigation ? element('div', { key: 'navigation', className: 'conversation-candidate-navigation', role: 'group' },
      element(CandidateNavigationControls, { ...navigation, translate })) : null,
    actions.length || (message && openMenu) ? element('div', { key: 'actions', className: 'conversation-actions' },
      element(ConversationActions, { actions, translate }),
      message && openMenu ? element(UiButton, { className: 'ui-button icon-button', icon: 'more',
        label: translate('会話項目の操作'), tooltip: translate('会話項目の操作'), 'aria-haspopup': 'menu',
        'data-conversation-actions-trigger': '', onClick: (event) => openMenu(event.currentTarget) }) : null) : null,
    timestamp || duration != null ? element('div', { key: 'time', className: 'conversation-entry-times' },
      timestamp ? element(MessageTime, { timestamp, body: model.body,
        sourceKind: kind === 'user_query' ? 'user_query' : kind === 'assistant_report' ? 'final_answer' : undefined,
        countTokens: message && !model.generating ? countTokens : undefined }) : null,
      duration != null ? element('small', { className: 'conversation-generation-duration' }, formatWorkflowDuration(duration)) : null) : null,
  ];
  return element('li', { 'data-list-key': String(index), 'data-entry-kind': kind, 'data-entry-index': String(index),
    'aria-label': label, tabIndex: 0, ...(message ? { 'data-token-count-body': model.body,
      'data-token-count-source-kind': kind === 'user_query' ? 'user_query' : 'final_answer' } : {}) },
    kind === 'assistant_report' ? element('div', { className: 'conversation-answer-layout' },
      element('div', { className: 'conversation-answer-avatar' }, element(Avatar, { source: avatar, kind: 'character' })),
      element('div', { className: 'conversation-answer-content' }, content.slice(0, 1),
        workflow ? element(workflow.generating ? 'div' : 'details', {
          className: (workflow.generating ? '' : 'ui-disclosure ') + 'conversation-workflow-details',
        },
          element(WorkflowDetailsContents, { ...workflow, translate, mountQuote })) : null, content.slice(1)))
      : [
        kind === 'user_query' ? element(Avatar, { key: 'avatar', source: avatar, kind: 'persona' }) : element('strong', { key: 'kind' }, kind),
        model.goalRequest ? element('small', { key: 'goal-origin', className: 'conversation-generation-duration',
          'data-request-origin': 'goal' }, translate('目標達成モードからの自動依頼') + '（' + model.goalRequest.revision + '）') : null,
        ...content.slice(0, 1),
        ...attachments.map((group) => element('ul', { key: group.label, 'aria-label': group.label },
          group.items.map((text, index) => element('li', { key: index }, text)))),
        ...(previewMedia ? (model.mediaPreviews ?? []).map((item) => element(ConversationMediaPreview, {
          key: JSON.stringify(['preview', item.entryId, item.index, item.kind, item.path]), item, preview: previewMedia, translate, useImageReference,
        })) : []),
        ...content.slice(1),
      ]);
}

export function PendingConversationRequestContents({ model, mountQuote, translate }) {
  return [
    element(Quote, { key: 'quote', quote: { body: model.body, id: model.id, primary: true }, mountQuote, translate }),
    ...model.attachments.map((group) => element('ul', { key: group.label, 'aria-label': group.label },
      group.items.map((text, index) => element('li', { key: index }, text)))),
  ];
}
