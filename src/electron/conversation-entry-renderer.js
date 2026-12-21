import { formatConversationTimestamp } from '../presentation/conversation-timestamp.js';

const builtInRoleIcons = new Set(['core', 'planner', 'executor', 'reviewer', 'improver', 'router', 'researcher',
  'verifier', 'security_reviewer', 'impact_reviewer', 'context_compressor', 'reporter', 'charactor', 'session_namer']);

export function getConversationDisplayPage(total, visibleCount, pageSize = 20) {
  if (!Number.isSafeInteger(total) || total < 0 || !Number.isSafeInteger(visibleCount) || visibleCount < 0
      || !Number.isSafeInteger(pageSize) || pageSize < 1) throw new RangeError('Invalid conversation page size.');
  const count = Math.min(total, visibleCount);
  const startIndex = total - count;
  return { startIndex, visibleCount: count, hiddenCount: startIndex, nextVisibleCount: Math.min(total, count + pageSize) };
}

function currentWorkflowHistory(workflowResult) {
  const history = Array.isArray(workflowResult?.state?.history) ? workflowResult.state.history : [];
  if (workflowResult?.task?.workflow?.stages?.[0]?.id === 'DirectReport') return [];
  const start = workflowResult?.state?.core_replan_history_start;
  return Number.isSafeInteger(start) && start >= 0 && start <= history.length ? history.slice(start) : history;
}

// 保存済みの事実だけを表示へ渡し、欠測をゼロや成功に変換しない。
export function projectWorkflowTimeline(workflowResult) {
  const state = workflowResult?.state;
  const workflow = workflowResult?.task?.workflow;
  const roles = workflowResult?.task?.roles ?? [];
  const stages = workflow?.stages ?? [];
  const count = (value) => Number.isSafeInteger(value) && value >= 0 ? value : null;
  const retryLimit = (value) => Number.isSafeInteger(value) && value >= -1 ? value : null;
  const code = (value) => typeof value === 'string' && /^[a-z\d_-]{1,80}$/iu.test(value) ? value : null;
  const steps = currentWorkflowHistory(workflowResult).flatMap((entry) => {
    if (!entry || !['running', 'complete', 'failed', 'cancelled'].includes(entry.status)) return [];
    const stage = Array.isArray(stages) ? stages.find((item) => item?.id === entry.phase && item.role === entry.role) : undefined;
    const role = Array.isArray(roles) ? roles.find((item) => item?.id === entry.role) : undefined;
    const heading = [stage?.display_name, role?.display_name, entry.role, entry.phase]
      .find((value) => typeof value === 'string' && value.trim()) ?? '';
    return [{ heading, status: entry.cancelled === true ? 'cancelled' : entry.status, timestamp: entry.timestamp, elapsedMs: count(entry.elapsed_ms),
      retryCount: count(entry.retry_count), retryLimit: retryLimit(entry.retry_limit), retryReason: code(entry.retry_reason), errorCode: code(entry.error_code) }];
  });
  return { steps, waiting: typeof workflow?.waiting_state === 'string' && state?.phase === workflow.waiting_state,
    replanCount: workflowResult?.task?.workflow?.stages?.[0]?.id === 'DirectReport' ? null : count(state?.core_replans_this_query) };
}

const workflowStatusLabels = { running: '実行中', complete: '完了', failed: '失敗', cancelled: '取消', waiting: '待機中' };

function appendWorkflowMetrics(document, parent, step, translate) {
  const duration = step.elapsedMs == null ? translate('未計測') : String(step.elapsedMs) + ' ms';
  const limit = step.retryLimit === -1 ? '∞' : step.retryLimit ?? '?';
  const metrics = document.createElement('p');
  metrics.className = 'conversation-generation-duration';
  metrics.textContent = duration + (step.retryCount == null ? '' : ` ${step.retryCount} / ${limit}`);
  parent.append(metrics);
  const reason = step.retryReason ?? step.errorCode;
  if (reason != null) {
    const line = document.createElement('p');
    line.textContent = translate('理由') + ': ' + reason;
    parent.append(line);
  }
}

function appendWorkflowTimeline(document, parent, timeline, translate, createUiControlElement) {
  const details = createUiControlElement(document, 'details');
  details.dataset.workflowTimeline = 'true';
  const summary = createUiControlElement(document, 'summary');
  summary.textContent = translate('実行状況');
  const list = document.createElement('ol');
  for (const step of timeline.steps) {
    const item = document.createElement('li');
    const entry = createUiControlElement(document, 'details');
    entry.dataset.workflowTimelineStep = step.status;
    const heading = createUiControlElement(document, 'summary');
    heading.textContent = step.heading + ' · ' + translate(workflowStatusLabels[step.status]);
    entry.append(heading);
    appendWorkflowMetrics(document, entry, step, translate);
    item.append(entry);
    list.append(item);
  }
  if (timeline.waiting) {
    const item = document.createElement('li');
    item.textContent = translate(workflowStatusLabels.waiting);
    list.append(item);
  }
  details.append(summary, list);
  if (timeline.replanCount !== null) {
    const count = document.createElement('p');
    count.textContent = translate('再計画') + ': ' + timeline.replanCount;
    details.append(count);
  }
  parent.append(details);
}

export function projectConversationRoleHistory(workflowResult) {
  const history = currentWorkflowHistory(workflowResult);
  const roles = Array.isArray(workflowResult?.task?.roles) ? workflowResult.task.roles : [];
  const stages = Array.isArray(workflowResult?.task?.workflow?.stages) ? workflowResult.task.workflow.stages : [];
  const nonempty = (value) => typeof value === 'string' && value.trim() ? value : undefined;
  const projected = [];
  for (const entry of history) {
    if (entry?.status !== 'complete') continue;
    const roleText = typeof entry.result?.role_text === 'string' ? entry.result.role_text : entry.report?.body;
    if (typeof roleText !== 'string' || !roleText.trim()) continue;
    const stage = stages.find((item) => item?.id === entry.phase && item.role === entry.role);
    const role = roles.find((item) => item?.id === entry.role);
    const heading = (entry.role === 'core' ? nonempty(role?.display_name) : undefined)
      ?? nonempty(stage?.display_name) ?? nonempty(role?.display_name) ?? nonempty(entry.report?.heading)
      ?? nonempty(entry.role) ?? nonempty(entry.phase) ?? '';
    const response = ['reporter', 'charactor'].includes(entry.role) ? nonempty(entry.result?.response_text) : undefined;
    if (response && roleText.trim() === response.trim()) continue;
    projected.push({ heading, roleIcon: builtInRoleIcons.has(entry.role) ? entry.role : undefined,
      body: roleText,
      timestamp: entry.timestamp, elapsedMs: Number.isSafeInteger(entry.elapsed_ms) && entry.elapsed_ms >= 0 ? entry.elapsed_ms : null });
  }
  return projected;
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

function appendRoleplayAvatar(document, item, kind, source) {
  if (!source) return;
  const image = document.createElement('img');
  image.className = 'conversation-roleplay-avatar';
  image.dataset.roleplayAvatar = kind;
  image.alt = '';
  image.src = source;
  item.append(image);
}

export function setConversationNarrationState(button, active, translate) {
  button.dataset.narrationActive = String(active);
  button.setAttribute('aria-pressed', String(active));
  setConversationActionIcon(button, active ? 'stop' : 'volume',
    translate(active ? '読み上げを停止' : '読み上げ'));
}

export function renderPendingWorkflowProgress(document, container, progress, translate, createUiControlElement) {
  const expanded = [...container.children].map((child) => child.open);
  container.replaceChildren();
  for (const [index, step] of progress.entries()) {
    const details = createUiControlElement(document, 'details');
    details.open = expanded[index] ?? false;
    const summary = createUiControlElement(document, 'summary');
    summary.textContent = step.heading;
    details.append(summary);
    const body = document.createElement(step.status === 'complete' || step.preview ? 'pre' : 'p');
    body.textContent = step.status === 'complete' ? step.body : step.preview || translate(workflowStatusLabels[step.status] ?? '実行中');
    details.append(body);
    if (step.status !== 'running' || (Number.isSafeInteger(step.retry_count) && step.retry_count > 0)) appendWorkflowMetrics(document, details, {
      elapsedMs: Number.isSafeInteger(step.elapsed_ms) && step.elapsed_ms >= 0 ? step.elapsed_ms : null,
      retryCount: Number.isSafeInteger(step.retry_count) && step.retry_count >= 0 ? step.retry_count : null,
      retryLimit: Number.isSafeInteger(step.retry_limit) && step.retry_limit >= -1 ? step.retry_limit : null,
      retryReason: step.retry_reason, errorCode: step.error_code,
    }, translate);
    container.append(details);
  }
}

export function appendPendingConversationRequest(document, list, request, translate, createConversationQuoteSource) {
  if (!request.body?.trim() && !request.referencePaths?.length && !request.mediaPaths?.length) return null;
  const item = document.createElement('li');
  item.dataset.entryKind = 'user_query';
  item.dataset.pendingRequest = 'true';
  item.setAttribute('aria-label', translate('依頼'));
  item.append(createConversationQuoteSource(request.body, `pending-${request.id ?? 'request'}`, true));
  for (const [paths, label, prefix] of [
    [request.referencePaths, '依頼に添付した参考文書', '参考文書'],
    [request.mediaPaths, '依頼に添付したメディア', 'メディア'],
  ]) {
    if (!paths?.length) continue;
    const files = document.createElement('ul');
    files.setAttribute('aria-label', translate(label));
    for (const path of paths) {
      const file = document.createElement('li');
      file.textContent = `${translate(prefix)}: ${path}`;
      files.append(file);
    }
    item.append(files);
  }
  list.append(item);
  return item;
}

export function appendPendingWorkflowDetails(document, list, translate, createUiControlElement, progress = []) {
  const item = document.createElement('li');
  item.className = 'conversation-pending-workflow';
  const details = createUiControlElement(document, 'details');
  details.classList.add('conversation-workflow-details');
  details.open = true;
  const summary = createUiControlElement(document, 'summary');
  summary.textContent = translate('ワークフローを実行中');
  summary.classList.add('workflow-running-heading');
  const status = document.createElement('p');
  status.setAttribute('role', 'status');
  status.textContent = translate('Workflowを実行しています。依頼欄から順番待ちへ追加できます。');
  const roles = document.createElement('div');
  roles.className = 'conversation-pending-workflow-roles';
  renderPendingWorkflowProgress(document, roles, progress, translate, createUiControlElement);
  details.append(summary, status, roles);
  item.append(details);
  list.append(item);
  return item;
}

function createWorkflowDetails(document, entry, translate, createUiControlElement, createConversationQuoteSource, locale, timeZone, nextId) {
  const roleResults = projectConversationRoleHistory(entry.workflow_result);
  const timeline = projectWorkflowTimeline(entry.workflow_result);
  if (!roleResults.length && !timeline.steps.length && !timeline.waiting) return null;
  const workflow = createUiControlElement(document, 'details');
  workflow.classList.add('conversation-workflow-details');
  workflow.open = entry.workflow_generating === true;
  const heading = createUiControlElement(document, 'summary');
  heading.textContent = translate(entry.workflow_generating ? 'ワークフローを実行中' : 'ワークフローの詳細');
  if (entry.workflow_generating) heading.classList.add('workflow-running-heading');
  workflow.append(heading);
  for (const roleResult of roleResults) {
    const details = createUiControlElement(document, 'details');
    details.dataset.workflowRole = 'true';
    details.open = false;
    const summary = createUiControlElement(document, 'summary');
    summary.textContent = roleResult.heading;
    if (roleResult.roleIcon) {
      summary.dataset.roleIcon = roleResult.roleIcon;
      const icon = document.createElement('span');
      icon.className = 'role-heading-icon';
      icon.setAttribute('aria-hidden', 'true');
      summary.append(icon);
    }
    const time = document.createElement('p');
    time.className = 'conversation-entry-timestamp';
    time.textContent = roleResult.elapsedMs === null ? translate('未計測') : `${roleResult.elapsedMs} ms`;
    const body = createConversationQuoteSource(roleResult.body, nextId());
    body.dataset.tokenCountBody = roleResult.body;
    body.dataset.tokenCountSourceKind = 'role_result';
    details.append(summary, time, body);
    workflow.append(details);
  }
  if (timeline.steps.length || timeline.waiting) appendWorkflowTimeline(document, workflow, timeline, translate, createUiControlElement);
  return workflow;
}

export function renderConversationEntries(options) {
  const { documentRef: document, listElement: conversationList, conversation, translate, formatUi,
    createUiControlElement, createConversationQuoteSource, appendCodeCopyAction, autoScroll = false, reduceMotion = false,
    locale = document.defaultView?.navigator?.language, timeZone } = options;
  conversationList.replaceChildren();
  let latestRequestIndex = -1;
  const latestAnswerIndex = conversation.entries.findLastIndex((entry) => entry.kind === 'assistant_report');
  const lastMessageIndex = conversation.entries.findLastIndex(entry => entry.kind === 'user_query' || entry.kind === 'assistant_report');
  let quoteSourceIndex = 0;
  for (let index = conversation.entries.length - 1; index >= 0; index -= 1) {
    if (conversation.entries[index].kind === 'user_query') { latestRequestIndex = index; break; }
  }
  const startIndex = options.visibleCount === undefined ? 0
    : getConversationDisplayPage(conversation.entries.length, options.visibleCount).startIndex;
  for (let entryIndex = startIndex; entryIndex < conversation.entries.length; entryIndex += 1) {
    const entry = conversation.entries[entryIndex];
    if (entry.kind === 'user_query' && typeof entry.body === 'string' && !entry.body.trim()
        && !entry.attachments?.length && !entry.reference_attachments?.length) continue;
    const item = document.createElement('li');
    item.dataset.entryKind = entry.kind;
    item.dataset.entryIndex = String(entryIndex);
    if (entry.kind === 'user_query' || entry.kind === 'assistant_report') {
      item.dataset.tokenCountBody = entry.body;
      item.dataset.tokenCountSourceKind = entry.kind === 'user_query' ? 'user_query' : 'final_answer';
    }
    item.tabIndex = 0;
    const actions = document.createElement('div');
    actions.className = 'conversation-actions';
    const entryLabel = entry.kind === 'user_query' ? translate('依頼')
      : entry.kind === 'assistant_report' ? translate('回答') : translate(entry.kind);
    item.setAttribute('aria-label', `${entryLabel} ${entryIndex + 1}`);
    const answerLayout = entry.kind === 'assistant_report' ? document.createElement('div') : null;
    const answerContent = answerLayout ? document.createElement('div') : null;
    if (answerLayout) {
      answerLayout.className = 'conversation-answer-layout';
      answerContent.className = 'conversation-answer-content';
      const avatar = document.createElement('div');
      avatar.className = 'conversation-answer-avatar';
      appendRoleplayAvatar(document, avatar, 'character', options.roleplayIcons?.character);
      answerLayout.append(avatar, answerContent);
      item.append(answerLayout);
    }
    const content = answerContent ?? item;
    if (entry.kind === 'user_query') appendRoleplayAvatar(document, item, 'persona', options.roleplayIcons?.persona);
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
      visibility.dataset.icon = includedInContext ? 'eye' : 'eye-off';
      visibility.dataset.setContextVisibilityIndex = String(entryIndex);
      visibility.dataset.setContextVisibilityKind = entry.kind;
      visibility.dataset.setContextVisibilityBody = entry.body;
      visibility.dataset.setContextVisibilityValue = String(!includedInContext);
      visibility.setAttribute('aria-pressed', String(includedInContext));
      const visibilityLabel = includedInContext ? translate('エージェント文脈から除外') : translate('エージェント文脈に含める');
      visibility.setAttribute('aria-label', visibilityLabel);
      visibility.dataset.tooltip = visibilityLabel;
      visibility.textContent = '';
      actions.append(visibility);
    }
    if (entry.kind === 'assistant_report' && options.displayOptions?.showWorkflow !== false) {
      const workflow = createWorkflowDetails(document, entry, translate, createUiControlElement,
        createConversationQuoteSource, locale, timeZone, () => `${entryIndex}-${quoteSourceIndex++}`);
      if (workflow) answerLayout.append(workflow);
    }
    if (entry.kind === 'user_query' || entry.kind === 'assistant_report') {
      content.append(createConversationQuoteSource(entry.body, `${entryIndex}-${quoteSourceIndex++}`, true));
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
      actions.append(translateButton);
    }
    if (entry.kind === 'user_query') {
      const branch = createUiControlElement(document, 'button');
      branch.type = 'button';
      branch.classList.add('icon-button');
      branch.dataset.icon = 'branch';
      branch.dataset.branchEntryIndex = String(entryIndex);
      const branchLabel = translate('この依頼から分岐');
      branch.setAttribute('aria-label', branchLabel);
      branch.dataset.tooltip = branchLabel;
      branch.textContent = '';
      actions.append(branch);
    }
    if (entry.kind === 'assistant_report') {
      const requestIndex = conversation.entries.findIndex((candidate) => candidate.kind === 'user_query'
        && typeof entry.parent_entry_id === 'string' && candidate.entry_id === entry.parent_entry_id);
      if (requestIndex >= 0) {
        const entry = conversation.entries[requestIndex];
        const entryIndex = requestIndex;
    if (entry.kind === 'user_query' && Array.isArray(entry.response_candidates)) {
      for (const candidate of entry.response_candidates.filter(item => item.id === entry.active_candidate_id)) {
        const candidateActions = document.createElement('div');
        candidateActions.className = 'conversation-candidate-actions';
        candidateActions.dataset.mayDisable = 'true';
        candidateActions.setAttribute('role', 'group');
        candidateActions.setAttribute('aria-label', translate('回答候補の操作'));
        const favorite = createUiControlElement(document, 'button');
        favorite.type = 'button';
        favorite.dataset.favoriteRequestId = entry.entry_id;
        favorite.dataset.favoriteCandidateId = candidate.id;
        favorite.setAttribute('aria-pressed', String(candidate.is_favorite === true));
        const favoriteLabel = formatUi`${candidate.is_favorite === true ? translate('お気に入りを解除') : translate('お気に入りに追加')}: 回答候補`;
        setConversationActionIcon(favorite, candidate.is_favorite === true ? 'star-filled' : 'star', favoriteLabel);
        candidateActions.append(favorite);
        // 表示中の回答には本文側のコピー操作を使用する。
        if (candidate.id !== entry.active_candidate_id) {
          appendCodeCopyAction(candidateActions, candidate.body ?? candidate.response_text ?? '', entryIndex, candidate.id);
        }
        if (entryIndex === latestRequestIndex && entry.turn_status === 'completed'
            && typeof candidate.manifest === 'string' && candidate.manifest
            && Number.isSafeInteger(candidate.snapshot_revision) && candidate.snapshot_revision > 0) {
          const previewArtifacts = createUiControlElement(document, 'button');
          previewArtifacts.type = 'button';
          previewArtifacts.dataset.mayDisable = 'true';
          previewArtifacts.dataset.previewArtifactsEntryIndex = String(entryIndex);
          previewArtifacts.dataset.previewArtifactsCandidateId = candidate.id;
          setConversationActionIcon(previewArtifacts, 'dialog-file', translate('成果物をプレビュー'));
          candidateActions.append(previewArtifacts);
        }
        if (entryIndex === latestRequestIndex && entry.turn_status === 'completed'
            && entry.active_candidate_id === candidate.id) {
          const followUp = createUiControlElement(document, 'button');
          followUp.type = 'button';
          followUp.dataset.mayDisable = 'true';
          followUp.dataset.followUpEntryIndex = String(entryIndex);
          followUp.dataset.followUpRequestId = entry.entry_id;
          followUp.dataset.followUpCandidateId = candidate.id;
          setConversationActionIcon(followUp, 'dialog-question', translate('追加の質問を提案'));
          candidateActions.append(followUp);
          const refine = createUiControlElement(document, 'button');
          refine.type = 'button';
          refine.dataset.mayDisable = 'true';
          refine.dataset.refineRequestId = entry.entry_id;
          refine.dataset.refineCandidateId = candidate.id;
          refine.dataset.refineEntryIndex = String(entryIndex);
          setConversationActionIcon(refine, 'dialog-input', translate('最新の選択中回答を改訂'));
          candidateActions.append(refine);
        }
        actions.append(candidateActions);
      }
      if (entryIndex === latestRequestIndex && entry.turn_status === 'completed'
          && entry.response_candidates.some((candidate) => candidate.id === entry.active_candidate_id
            && typeof candidate.response_text === 'string' && candidate.response_text.trim())) {
        const compare = createUiControlElement(document, 'button');
        compare.type = 'button';
        compare.dataset.mayDisable = 'true';
        compare.dataset.compareModelsEntryIndex = String(entryIndex);
        compare.dataset.compareModelsRequestId = entry.entry_id;
        setConversationActionIcon(compare, 'compare-text', translate('ローカルモデルの回答を比較'));
        actions.append(compare);
      }
    }

      }
    }
    if (entry.kind === 'assistant_report') {
      const readAloud = createUiControlElement(document, 'button');
      readAloud.type = 'button';
      readAloud.dataset.narrateEntryIndex = String(entryIndex);
      setConversationNarrationState(readAloud, options.narratingEntryIndex === entryIndex, translate);
      actions.append(readAloud);
      appendCodeCopyAction(actions, entry.body, entryIndex);
      const request = conversation.entries[latestRequestIndex];
      if (entryIndex === latestAnswerIndex && entryIndex === lastMessageIndex) {
        const regenerate = createUiControlElement(document, 'button');
        regenerate.type = 'button'; regenerate.dataset.regenerateAnswer = 'true'; regenerate.dataset.mayDisable = 'true';
        regenerate.disabled = options.workflowActive === true;
        setConversationActionIcon(regenerate, 'refresh', translate('回答を再生成'));
        actions.append(regenerate);
        const candidateOwner = request && (request.entry_id === entry.parent_entry_id
          || (!entry.parent_entry_id && latestRequestIndex < entryIndex)) ? request : entry.imported ? entry : null;
        const candidateOwnerIndex = candidateOwner === entry ? entryIndex : latestRequestIndex;
        const candidates = candidateOwner?.response_candidates ?? [];
        const selected = candidates.findIndex(candidate => candidate.id === candidateOwner?.active_candidate_id);
        if (selected >= 0 && candidates.length > 1) {
          const navigation = document.createElement('div');
          navigation.className = 'conversation-candidate-navigation';
          navigation.setAttribute('role', 'group');
          for (const direction of [-1, 0, 1]) {
            if (!direction) {
              const count = document.createElement('span');
              count.className = 'conversation-candidate-count';
              count.textContent = `${selected + 1} / ${candidates.length}`;
              navigation.append(count);
              continue;
            }
            const selectCandidate = createUiControlElement(document, 'button');
            selectCandidate.type = 'button';
            const target = candidates[selected + direction];
            selectCandidate.disabled = !target || options.workflowActive === true;
            if (target) {
              selectCandidate.dataset.selectCandidateRequestId = candidateOwner.entry_id;
              selectCandidate.dataset.selectCandidateId = target.id;
              selectCandidate.dataset.selectCandidateEntryIndex = String(candidateOwnerIndex);
            }
            setConversationActionIcon(selectCandidate, direction < 0 ? 'chevron-left' : 'chevron-right',
              direction < 0 ? translate('前の回答候補') : translate('次の回答候補'));
            navigation.append(selectCandidate);
          }
          content.append(navigation);
        }
      }
    }
    if (entry.kind === 'user_query' || entry.kind === 'assistant_report') {
      for (const [operation, icon, label] of [['edit', 'edit-last', 'メッセージを編集'], ['delete', 'trash', 'メッセージを削除']]) {
        const button = createUiControlElement(document, 'button');
        button.type = 'button';
        button.dataset.conversationEntryAction = operation;
        button.dataset.conversationEntryIndex = String(entryIndex);
        setConversationActionIcon(button, icon, translate(label));
        actions.append(button);
      }
    }
    if (actions.children.length) content.append(actions);
    const showTime = entry.kind === 'user_query' ? options.displayOptions?.showRequestTime !== false
      : entry.kind === 'assistant_report' ? options.displayOptions?.showAnswerTime !== false : true;
    const timestamp = createConversationTimeElement(document, entry.timestamp, { locale, timeZone });
    const timeRow = document.createElement('div');
    timeRow.className = 'conversation-entry-times';
    if (timestamp && showTime) timeRow.append(timestamp);
    if (entry.kind === 'assistant_report' && options.displayOptions?.showDuration !== false) {
      const request = conversation.entries.find((candidate) => candidate.kind === 'user_query'
        && candidate.entry_id === entry.parent_entry_id);
      const elapsed = request?.response_candidates?.find((candidate) => candidate.id === request.active_candidate_id)?.generation_metadata?.elapsed_ms;
      if (Number.isSafeInteger(elapsed) && elapsed >= 0 && elapsed <= 604_800_000) {
        const duration = document.createElement('small');
        duration.className = 'conversation-generation-duration';
        duration.textContent = `${elapsed} ms`;
        timeRow.append(duration);
      }
    }
    if (timeRow.children.length) content.append(timeRow);
    conversationList.append(item);
  }
  if (autoScroll) conversationList.lastElementChild?.scrollIntoView({ block: 'end', behavior: reduceMotion ? 'instant' : 'smooth' });
}
