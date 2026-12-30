import { projectConversationActions } from './conversation-action-model.js';
import { proposePermissionFromDraft } from './agent-permission-ui.js';
import { formatConversationTimestamp } from '../presentation/conversation-timestamp.js';
import { projectWorkspaceChangeReview } from '../domain/workspace-change-review.js';
import { conversationPreviewKind } from '../domain/media-attachments.js';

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
    const changeReview = projectWorkspaceChangeReview(entry.change_review);
    const approvalCommandId = entry.error_code === 'COMMAND_NOT_APPROVED' && typeof entry.approval_command_id === 'string'
      && /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/u.test(entry.approval_command_id) ? entry.approval_command_id : null;
    return [{ heading, status: entry.cancelled === true ? 'cancelled' : entry.status, timestamp: entry.timestamp, elapsedMs: count(entry.elapsed_ms),
      ...(changeReview ? { changeReview } : {}),
      ...(approvalCommandId ? { approvalCommandId } : {}),
      retryCount: count(entry.retry_count), retryLimit: retryLimit(entry.retry_limit), retryReason: code(entry.retry_reason), errorCode: code(entry.error_code) }];
  });
  return { steps, waiting: typeof workflow?.waiting_state === 'string' && state?.phase === workflow.waiting_state,
    replanCount: workflowResult?.task?.workflow?.stages?.[0]?.id === 'DirectReport' ? null : count(state?.core_replans_this_query) };
}

export function projectConversationRoleHistory(workflowResult, translate = String) {
  const history = currentWorkflowHistory(workflowResult);
  const roles = Array.isArray(workflowResult?.task?.roles) ? workflowResult.task.roles : [];
  const stages = Array.isArray(workflowResult?.task?.workflow?.stages) ? workflowResult.task.workflow.stages : [];
  const nonempty = (value) => typeof value === 'string' && value.trim() ? value : undefined;
  const projected = [];
  for (const entry of history) {
    if (entry?.status !== 'complete' || entry.role === 'answer') continue;
    let roleText = typeof entry.result?.role_text === 'string' ? entry.result.role_text : entry.report?.body;
    // Core の自由記述には別の依頼への言及が混ざり得るため、確定した工程選択を表示する。
    if (entry.role === 'core' && Array.isArray(entry.result?.workflow?.roles)) {
      const selected = entry.result.workflow.roles;
      const names = selected.map(item => roles.find(role => role?.id === item?.role)?.display_name ?? item?.display_name ?? item?.role)
        .filter(name => typeof name === 'string' && name.trim());
      roleText = entry.result.clarification_questions?.length ? translate('回答に必要な情報を確認します。')
        : names.length ? translate('選択した作業ロール') + ' · ' + names.join(' → ')
          : translate('専門作業を選択せず、回答へ進みます。');
    }
    if (typeof roleText !== 'string' || !roleText.trim()) continue;
    const stage = stages.find((item) => item?.id === entry.phase && item.role === entry.role);
    const role = roles.find((item) => item?.id === entry.role);
    const heading = (entry.role === 'core' ? nonempty(role?.display_name) : undefined)
      ?? nonempty(stage?.display_name) ?? nonempty(role?.display_name) ?? nonempty(entry.report?.heading)
      ?? nonempty(entry.role) ?? nonempty(entry.phase) ?? '';
    const response = ['answer', 'reporter', 'charactor'].includes(entry.role) ? nonempty(entry.result?.response_text) : undefined;
    if (response && roleText.trim() === response.trim()) continue;
    projected.push({ heading, roleIcon: builtInRoleIcons.has(entry.role) ? entry.role : undefined,
      body: roleText,
      timestamp: entry.timestamp, elapsedMs: Number.isSafeInteger(entry.elapsed_ms) && entry.elapsed_ms >= 0 ? entry.elapsed_ms : null,
      retryCount: Number.isSafeInteger(entry.retry_count) && entry.retry_count >= 0 ? entry.retry_count : null,
      retryLimit: Number.isSafeInteger(entry.retry_limit) && entry.retry_limit >= -1 ? entry.retry_limit : null });
  }
  return projected;
}

function setConversationActionIcon(button, icon, label) {
  button.classList.add('icon-button');
  button.dataset.icon = icon;
  button.setAttribute('aria-label', label);
  button.dataset.tooltip = label;
  button.textContent = '';
}

export function setConversationNarrationState(button, active, translate) {
  button.dataset.narrationActive = String(active);
  button.setAttribute('aria-pressed', String(active));
  setConversationActionIcon(button, active ? 'stop' : 'volume',
    translate(active ? '読み上げを停止' : '読み上げ'));
}

export function projectPendingConversationRequest(request, translate) {
  if (!request.body?.trim() && !request.referencePaths?.length && !request.mediaPaths?.length) return null;
  const attachments = [];
  for (const [paths, label, prefix] of [
    [request.referencePaths, '依頼に添付した参考文書', '参考文書'],
    [request.mediaPaths, '依頼に添付したメディア', 'メディア'],
  ]) {
    if (paths?.length) attachments.push({ label: translate(label), items: paths.map((path) => translate(prefix) + ': ' + path) });
  }
  return { body: request.body, id: 'pending-' + (request.id ?? 'request'), label: translate('依頼'), attachments };
}

// 表示モデルはDOMやReactに依存せず、描画範囲と保存済みの状態を決める。
export function projectConversationRows(options) {
  const { conversation, translate, formatUi, displayOptions = {},
    locale = options.documentRef?.defaultView?.navigator?.language, timeZone } = options;
  const entries = conversation.entries;
  const latestRequestIndex = entries.findLastIndex((entry) => entry.kind === 'user_query');
  const latestAnswerIndex = entries.findLastIndex((entry) => entry.kind === 'assistant_report');
  const lastMessageIndex = entries.findLastIndex((entry) => ['user_query', 'assistant_report'].includes(entry.kind));
  const start = options.visibleCount === undefined ? 0 : getConversationDisplayPage(entries.length, options.visibleCount).startIndex;
  let quoteIndex = 0;
  const rows = [];
  for (let index = start; index < entries.length; index++) {
    const entry = entries[index], kind = entry.kind;
    if (kind === 'user_query' && typeof entry.body === 'string' && !entry.body.trim()
        && !entry.attachments?.length && !entry.reference_attachments?.length) continue;
    const message = kind === 'user_query' || kind === 'assistant_report';
    const nextQuoteId = () => index + '-' + quoteIndex++;
    let workflow = null;
    if (kind === 'assistant_report' && displayOptions.showWorkflow !== false) {
      const roleResults = projectConversationRoleHistory(entry.workflow_result, translate).map((role) => ({ ...role, sourceId: nextQuoteId() }));
      const timeline = projectWorkflowTimeline(entry.workflow_result);
      const generating = entry.workflow_generating === true;
      if (roleResults.length || (generating && (timeline.steps.length || timeline.waiting))) {
        workflow = { roleResults, timeline: generating ? timeline : null, generating };
      }
    }
    const quote = message ? { body: entry.body, id: nextQuoteId(), primary: true } : null;
    let navigation = null;
    if (kind === 'assistant_report' && index === latestAnswerIndex && index === lastMessageIndex) {
      const request = entries[latestRequestIndex];
      const owner = request && (request.entry_id === entry.parent_entry_id
        || (!entry.parent_entry_id && latestRequestIndex < index)) ? request : entry.imported ? entry : null;
      const candidates = owner?.response_candidates ?? [];
      const selected = candidates.findIndex((candidate) => candidate.id === owner?.active_candidate_id);
      if (selected >= 0 && candidates.length > 1) navigation = { selected, candidates, ownerId: owner.entry_id,
        ownerIndex: owner === entry ? index : latestRequestIndex, workflowActive: options.workflowActive };
    }
    const attachments = [];
    const mediaPreviews = kind === 'user_query' && typeof entry.entry_id === 'string' && Array.isArray(entry.attachments)
      ? entry.attachments.slice(0, 16).flatMap((path, index) => {
        const mediaKind = conversationPreviewKind(path);
        return mediaKind ? [{ entryId: entry.entry_id, index, path, kind: mediaKind }] : [];
      }) : [];
    if (kind === 'user_query') {
      for (const [paths, label, prefix] of [
        [entry.reference_attachments, '依頼に添付した参考文書', '参考文書'],
        [entry.attachments, '依頼に添付したメディア', 'メディア'],
      ]) {
        if (Array.isArray(paths) && paths.length) attachments.push({ label: translate(label),
          items: paths.map((path) => prefix === '参考文書' ? formatUi`参考文書: ${path}` : formatUi`メディア: ${path}`) });
      }
    }
    const showTime = kind === 'user_query' ? displayOptions.showRequestTime !== false
      : kind === 'assistant_report' ? displayOptions.showAnswerTime !== false : true;
    const timeText = showTime ? formatConversationTimestamp(entry.timestamp, { locale, timeZone }) : null;
    const request = kind === 'assistant_report' ? entries.find((candidate) => candidate.kind === 'user_query'
      && candidate.entry_id === entry.parent_entry_id) : null;
    const elapsed = request?.response_candidates?.find((candidate) => candidate.id === request.active_candidate_id)?.generation_metadata?.elapsed_ms;
    const duration = displayOptions.showDuration !== false && Number.isSafeInteger(elapsed) && elapsed >= 0 && elapsed <= 604_800_000 ? elapsed : null;
    const proposal = kind === 'assistant_report' && index === latestAnswerIndex && index === lastMessageIndex
      && !options.workflowActive ? entry.workflow_result?.configuration_change_proposal : null;
    const settingsProposal = Array.isArray(proposal?.changes) && proposal.changes.length > 0 && proposal.changes.length <= 8
      ? structuredClone(proposal) : null;
    const permissionProposal = kind === 'user_query' && index === latestRequestIndex && !options.workflowActive
      ? proposePermissionFromDraft(entry.body) : null;
    const label = kind === 'user_query' ? translate('依頼') : kind === 'assistant_report' ? translate('回答') : translate(kind);
    const actions = projectConversationActions({ entry, index, entries, latestRequestIndex, latestAnswerIndex, lastMessageIndex,
      workflowActive: options.workflowActive, narratingEntryIndex: options.narratingEntryIndex, translate, formatUi });
    rows.push({ index, entryId: entry.entry_id, kind, label: label + ' ' + (index + 1), body: entry.body, generating: entry.workflow_generating === true,
      ...(kind === 'user_query' && entry.metadata?.request_origin === 'goal'
        && Number.isSafeInteger(entry.metadata.goal_revision) && entry.metadata.goal_revision >= 0
        ? { goalRequest: { revision: entry.metadata.goal_revision } } : {}),
      avatar: kind === 'user_query' ? options.roleplayIcons?.persona : kind === 'assistant_report' ? options.roleplayIcons?.character : null,
      workflow, quote, navigation, actions, attachments, ...(settingsProposal ? { settingsProposal } : {}),
      ...(mediaPreviews.length ? { mediaPreviews } : {}),
      ...(permissionProposal ? { permissionProposal } : {}),
      timestamp: timeText ? { value: entry.timestamp, text: timeText } : null, duration });
  }
  return rows;
}

export function renderConversationEntries(options) {
  const rows = projectConversationRows(options);
  options.renderRows(rows);
  if (options.autoScroll) options.listElement.lastElementChild?.scrollIntoView({
    block: 'end', behavior: options.reduceMotion ? 'instant' : 'smooth',
  });
}
