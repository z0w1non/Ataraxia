import { formatConversationTimestamp } from '../presentation/conversation-timestamp.js';

const builtInRoleIcons = new Set(['core', 'planner', 'executor', 'reviewer', 'improver', 'router', 'researcher',
  'verifier', 'security_reviewer', 'impact_reviewer', 'context_compressor', 'reporter', 'session_namer']);

export function getConversationDisplayPage(total, visibleCount, pageSize = 20) {
  if (!Number.isSafeInteger(total) || total < 0 || !Number.isSafeInteger(visibleCount) || visibleCount < 0
      || !Number.isSafeInteger(pageSize) || pageSize < 1) throw new RangeError('Invalid conversation page size.');
  const count = Math.min(total, visibleCount);
  const startIndex = total - count;
  return { startIndex, visibleCount: count, hiddenCount: startIndex, nextVisibleCount: Math.min(total, count + pageSize) };
}

export function projectConversationRoleHistory(workflowResult) {
  const history = Array.isArray(workflowResult?.state?.history) ? workflowResult.state.history : [];
  const roles = Array.isArray(workflowResult?.task?.roles) ? workflowResult.task.roles : [];
  const stages = Array.isArray(workflowResult?.task?.workflow?.stages) ? workflowResult.task.workflow.stages : [];
  const nonempty = (value) => typeof value === 'string' && value.trim() ? value : undefined;
  const projected = [];
  for (const entry of history) {
    if (entry?.status !== 'complete') continue;
    const roleText = typeof entry.result?.role_text === 'string' ? entry.result.role_text : entry.report?.body;
    if (typeof roleText !== 'string') continue;
    const stage = stages.find((item) => item?.id === entry.phase && item.role === entry.role);
    const role = roles.find((item) => item?.id === entry.role);
    const heading = (entry.role === 'core' ? nonempty(role?.display_name) : undefined)
      ?? nonempty(stage?.display_name) ?? nonempty(role?.display_name) ?? nonempty(entry.report?.heading)
      ?? nonempty(entry.role) ?? nonempty(entry.phase) ?? '';
    const response = entry.role === 'reporter' ? nonempty(entry.result?.response_text) : undefined;
    projected.push({ heading, roleIcon: builtInRoleIcons.has(entry.role) ? entry.role : undefined,
      body: response ? [roleText, response].filter(Boolean).join('\n\n') : roleText,
      timestamp: entry.timestamp });
  }
  return projected.map((entry, index) => ({ ...entry, expanded: index === projected.length - 1 }));
}

function createConversationTimeElement(document, value, { locale, timeZone } = {}) {
  const text = formatConversationTimestamp(value, { locale, timeZone });
  if (!text) return null;
  const time = document.createElement('time');
  time.className = 'conversation-entry-timestamp';
  time.dateTime = value;
  time.textContent = text;
  return time;
}

function setConversationActionIcon(button, icon, label) {
  button.classList.add('icon-button');
  button.dataset.icon = icon;
  button.setAttribute('aria-label', label);
  button.dataset.tooltip = label;
  button.textContent = '';
}

export function renderConversationEntries(options) {
  const { documentRef: document, listElement: conversationList, conversation, translate, formatUi,
    createUiControlElement, createConversationQuoteSource, appendCodeCopyAction, autoScroll = false, reduceMotion = false,
    locale = document.defaultView?.navigator?.language, timeZone } = options;
  conversationList.replaceChildren();
  let latestRequestIndex = -1;
  const latestRoleReportIndex = conversation.entries.findLastIndex((entry) =>
    entry.kind === 'assistant_report' && projectConversationRoleHistory(entry.workflow_result).length > 0);
  let quoteSourceIndex = 0;
  for (let index = conversation.entries.length - 1; index >= 0; index -= 1) {
    if (conversation.entries[index].kind === 'user_query') { latestRequestIndex = index; break; }
  }
  const startIndex = options.visibleCount === undefined ? 0
    : getConversationDisplayPage(conversation.entries.length, options.visibleCount).startIndex;
  for (let entryIndex = startIndex; entryIndex < conversation.entries.length; entryIndex += 1) {
    const entry = conversation.entries[entryIndex];
    const item = document.createElement('li');
    item.dataset.entryKind = entry.kind;
    item.dataset.entryIndex = String(entryIndex);
    if (entry.kind === 'user_query' || entry.kind === 'assistant_report') {
      item.dataset.tokenCountBody = entry.body;
      item.dataset.tokenCountSourceKind = entry.kind === 'user_query' ? 'user_query' : 'final_answer';
    }
    item.tabIndex = 0;
    const entryLabel = entry.kind === 'user_query' ? translate('依頼')
      : entry.kind === 'assistant_report' ? translate('回答') : translate(entry.kind);
    item.setAttribute('aria-label', `${entryLabel} ${entryIndex + 1}`);
    if (entry.kind !== 'user_query' && entry.kind !== 'assistant_report') {
      const kind = document.createElement('strong');
      kind.textContent = entry.kind;
      item.append(kind);
    }
    if (entry.kind === 'user_query' || entry.kind === 'assistant_report') {
      const includedInContext = entry.included_in_context !== false;
      const visibility = createUiControlElement(document, 'button');
      visibility.type = 'button';
      visibility.classList.add('icon-button');
      visibility.dataset.icon = includedInContext ? 'checkbox-checked' : 'checkbox-unchecked';
      visibility.dataset.setContextVisibilityIndex = String(entryIndex);
      visibility.dataset.setContextVisibilityKind = entry.kind;
      visibility.dataset.setContextVisibilityBody = entry.body;
      visibility.dataset.setContextVisibilityValue = String(!includedInContext);
      visibility.setAttribute('aria-pressed', String(includedInContext));
      const visibilityLabel = includedInContext ? translate('エージェント文脈から除外') : translate('エージェント文脈に含める');
      visibility.setAttribute('aria-label', visibilityLabel);
      visibility.dataset.tooltip = visibilityLabel;
      visibility.textContent = '';
      item.append(visibility);
    }
    if (entry.kind === 'user_query' || entry.kind === 'assistant_report') {
      item.append(createConversationQuoteSource(entry.body, `${entryIndex}-${quoteSourceIndex++}`, true));
    } else {
      const body = document.createElement('p');
      body.textContent = entry.body;
      item.append(body);
    }
    if (entry.kind === 'user_query' && Array.isArray(entry.reference_attachments) && entry.reference_attachments.length) {
      const references = document.createElement('ul');
      references.setAttribute('aria-label', translate('依頼に添付した参考文書'));
      for (const referencePath of entry.reference_attachments) {
        const reference = document.createElement('li');
        reference.textContent = formatUi`参考文書: ${referencePath}`;
        references.append(reference);
      }
      item.append(references);
    }
    if (entry.kind === 'user_query' && Array.isArray(entry.attachments) && entry.attachments.length) {
      const media = document.createElement('ul');
      media.setAttribute('aria-label', translate('依頼に添付したメディア'));
      for (const mediaPath of entry.attachments) {
        const file = document.createElement('li');
        file.textContent = formatUi`メディア: ${mediaPath}`;
        media.append(file);
      }
      item.append(media);
    }
    if (entry.kind === 'user_query' || entry.kind === 'assistant_report') {
      const translateButton = createUiControlElement(document, 'button');
      translateButton.type = 'button';
      translateButton.classList.add('icon-button');
      translateButton.dataset.icon = 'dialog-text';
      translateButton.dataset.translateEntryIndex = String(entryIndex);
      const translationLabel = translate('ローカルモデルで翻訳');
      translateButton.setAttribute('aria-label', translationLabel);
      translateButton.dataset.tooltip = translationLabel;
      translateButton.textContent = '';
      item.append(translateButton);
    }
    if (entry.kind === 'user_query') {
      const branch = createUiControlElement(document, 'button');
      branch.type = 'button';
      branch.classList.add('icon-button');
      branch.dataset.icon = 'new-session';
      branch.dataset.branchEntryIndex = String(entryIndex);
      const branchLabel = translate('この依頼から分岐');
      branch.setAttribute('aria-label', branchLabel);
      branch.dataset.tooltip = branchLabel;
      branch.textContent = '';
      item.append(branch);
    }
    if (entry.kind === 'user_query' && Array.isArray(entry.response_candidates)) {
      for (const candidate of entry.response_candidates) {
        const candidateRow = document.createElement('div');
        candidateRow.className = 'conversation-candidate';
        const candidateText = createConversationQuoteSource(candidate.body ?? candidate.response_text ?? '',
          `${entryIndex}-${quoteSourceIndex++}`);
        if (candidate.generation_metadata) {
          const details = candidate.generation_metadata;
          const metadataParts = [];
          if (typeof details.profile_name === 'string' && details.profile_name) metadataParts.push(details.profile_name);
          if (typeof details.model_id === 'string' && details.model_id) metadataParts.push(details.model_id);
          if (typeof details.protocol === 'string' && details.protocol) metadataParts.push(details.protocol);
          if (candidate.id === entry.active_candidate_id && Number.isSafeInteger(details.elapsed_ms)
              && details.elapsed_ms >= 0 && details.elapsed_ms <= 604_800_000) metadataParts.push(`${details.elapsed_ms} ms`);
          candidateRow.append(candidateText);
          if (metadataParts.length) {
            const metadata = document.createElement('small');
            metadata.textContent = metadataParts.join(' · ');
            candidateRow.append(metadata);
          }
        } else candidateRow.append(candidateText);
        const favorite = createUiControlElement(document, 'button');
        favorite.type = 'button';
        favorite.dataset.favoriteRequestId = entry.entry_id;
        favorite.dataset.favoriteCandidateId = candidate.id;
        favorite.setAttribute('aria-pressed', String(candidate.is_favorite === true));
        const favoriteLabel = formatUi`${candidate.is_favorite === true ? translate('お気に入りを解除') : translate('お気に入りに追加')}: 回答候補`;
        setConversationActionIcon(favorite, candidate.is_favorite === true ? 'star-filled' : 'star', favoriteLabel);
        candidateRow.append(favorite);
        appendCodeCopyAction(candidateRow, candidate.body ?? candidate.response_text ?? '', entryIndex, candidate.id);
        if (entryIndex === latestRequestIndex && entry.turn_status === 'completed'
            && typeof candidate.manifest === 'string' && candidate.manifest
            && Number.isSafeInteger(candidate.snapshot_revision) && candidate.snapshot_revision > 0) {
          const selectCandidate = createUiControlElement(document, 'button');
          selectCandidate.type = 'button';
          selectCandidate.dataset.selectCandidateRequestId = entry.entry_id;
          selectCandidate.dataset.selectCandidateId = candidate.id;
          selectCandidate.dataset.selectCandidateEntryIndex = String(entryIndex);
          selectCandidate.disabled = entry.active_candidate_id === candidate.id;
          setConversationActionIcon(selectCandidate, selectCandidate.disabled ? 'checkbox-checked' : 'checkbox-unchecked',
            selectCandidate.disabled ? translate('選択中の回答') : translate('この回答を選択'));
          selectCandidate.setAttribute('aria-pressed', String(selectCandidate.disabled));
          candidateRow.append(selectCandidate);
          const previewArtifacts = createUiControlElement(document, 'button');
          previewArtifacts.type = 'button';
          previewArtifacts.dataset.previewArtifactsEntryIndex = String(entryIndex);
          previewArtifacts.dataset.previewArtifactsCandidateId = candidate.id;
          setConversationActionIcon(previewArtifacts, 'dialog-file', translate('成果物をプレビュー'));
          candidateRow.append(previewArtifacts);
        }
        if (entryIndex === latestRequestIndex && entry.turn_status === 'completed'
            && entry.active_candidate_id === candidate.id) {
          const followUp = createUiControlElement(document, 'button');
          followUp.type = 'button';
          followUp.dataset.followUpEntryIndex = String(entryIndex);
          followUp.dataset.followUpRequestId = entry.entry_id;
          followUp.dataset.followUpCandidateId = candidate.id;
          setConversationActionIcon(followUp, 'dialog-question', translate('追加の質問を提案'));
          candidateRow.append(followUp);
          const refine = createUiControlElement(document, 'button');
          refine.type = 'button';
          refine.dataset.refineRequestId = entry.entry_id;
          refine.dataset.refineCandidateId = candidate.id;
          refine.dataset.refineEntryIndex = String(entryIndex);
          setConversationActionIcon(refine, 'edit-last', translate('最新の選択中回答を改訂'));
          candidateRow.append(refine);
        }
        item.append(candidateRow);
      }
      if (entryIndex === latestRequestIndex && entry.turn_status === 'completed'
          && entry.response_candidates.some((candidate) => candidate.id === entry.active_candidate_id
            && typeof candidate.response_text === 'string' && candidate.response_text.trim())) {
        const compare = createUiControlElement(document, 'button');
        compare.type = 'button';
        compare.dataset.compareModelsEntryIndex = String(entryIndex);
        compare.dataset.compareModelsRequestId = entry.entry_id;
        setConversationActionIcon(compare, 'compare-text', translate('ローカルモデルの回答を比較'));
        item.append(compare);
      }
    }
    if (entry.kind === 'assistant_report') {
      const narrationActions = document.createElement('div');
      narrationActions.className = 'conversation-actions';
      const readAloud = createUiControlElement(document, 'button');
      readAloud.type = 'button';
      readAloud.dataset.narrateEntryIndex = String(entryIndex);
      setConversationActionIcon(readAloud, 'volume', translate('読み上げ'));
      const stopReading = createUiControlElement(document, 'button');
      stopReading.type = 'button';
      stopReading.dataset.stopNarration = 'true';
      setConversationActionIcon(stopReading, 'stop', translate('読み上げを停止'));
      narrationActions.append(readAloud, stopReading);
      appendCodeCopyAction(narrationActions, entry.body, entryIndex);
      item.append(narrationActions);
      const roleResults = projectConversationRoleHistory(entry.workflow_result);
      for (const roleResult of roleResults) {
        const details = createUiControlElement(document, 'details');
        details.open = entryIndex === latestRoleReportIndex && roleResult.expanded;
        const summary = createUiControlElement(document, 'summary');
        summary.textContent = roleResult.heading;
        if (roleResult.roleIcon) {
          summary.dataset.roleIcon = roleResult.roleIcon;
          const icon = document.createElement('span');
          icon.className = 'role-heading-icon';
          icon.setAttribute('aria-hidden', 'true');
          summary.append(icon);
        }
        const roleTimestamp = createConversationTimeElement(document, roleResult.timestamp, { locale, timeZone });
        const resultText = createConversationQuoteSource(roleResult.body,
          `${entryIndex}-${quoteSourceIndex++}`);
        resultText.dataset.tokenCountBody = roleResult.body;
        resultText.dataset.tokenCountSourceKind = 'role_result';
        details.append(summary, ...(roleTimestamp ? [roleTimestamp] : []), resultText);
        item.append(details);
      }
    }
    const timestamp = createConversationTimeElement(document, entry.timestamp, { locale, timeZone });
    if (timestamp) item.append(timestamp);
    conversationList.append(item);
  }
  if (autoScroll) conversationList.lastElementChild?.scrollIntoView({ block: 'end', behavior: reduceMotion ? 'instant' : 'smooth' });
}
