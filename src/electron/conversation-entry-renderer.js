export function renderConversationEntries(options) {
  const { documentRef: document, listElement: conversationList, conversation, translate, formatUi,
    createUiControlElement, createConversationQuoteSource, appendCodeCopyAction, autoScroll = false, reduceMotion = false } = options;
  conversationList.replaceChildren();
  let latestRequestIndex = -1;
  let quoteSourceIndex = 0;
  for (let index = conversation.entries.length - 1; index >= 0; index -= 1) {
    if (conversation.entries[index].kind === 'user_query') { latestRequestIndex = index; break; }
  }
  for (const [entryIndex, entry] of conversation.entries.entries()) {
    const item = document.createElement('li');
    item.dataset.entryKind = entry.kind;
    item.dataset.entryIndex = String(entryIndex);
    if (entry.kind === 'user_query' || entry.kind === 'assistant_report') {
      item.dataset.tokenCountBody = entry.body;
      item.dataset.tokenCountSourceKind = entry.kind === 'user_query' ? 'user_query' : 'final_answer';
    }
    item.tabIndex = 0;
    if (entry.kind !== 'user_query') {
      const kind = document.createElement('strong');
      kind.textContent = entry.kind === 'assistant_report' ? translate('回答') : entry.kind;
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
          const metadata = document.createElement('small');
          const details = candidate.generation_metadata;
          metadata.textContent = formatUi`${details.profile_name ?? translate('接続profile')} · ${details.model_id || translate('モデルID未指定')} · ${details.protocol} · ${details.elapsed_ms} ms`;
          candidateRow.append(candidateText, metadata);
        } else candidateRow.append(candidateText);
        const favorite = createUiControlElement(document, 'button');
        favorite.type = 'button';
        favorite.dataset.favoriteRequestId = entry.entry_id;
        favorite.dataset.favoriteCandidateId = candidate.id;
        favorite.setAttribute('aria-pressed', String(candidate.is_favorite === true));
        favorite.setAttribute('aria-label', formatUi`${candidate.is_favorite === true ? translate('お気に入りを解除') : translate('お気に入りに追加')}: 回答候補`);
        favorite.textContent = candidate.is_favorite === true ? translate('お気に入りを解除') : translate('お気に入りに追加');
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
          selectCandidate.textContent = selectCandidate.disabled ? translate('選択中の回答') : translate('この回答を選択');
          selectCandidate.setAttribute('aria-pressed', String(selectCandidate.disabled));
          candidateRow.append(selectCandidate);
          const previewArtifacts = createUiControlElement(document, 'button');
          previewArtifacts.type = 'button';
          previewArtifacts.dataset.previewArtifactsEntryIndex = String(entryIndex);
          previewArtifacts.dataset.previewArtifactsCandidateId = candidate.id;
          previewArtifacts.textContent = translate('成果物をプレビュー');
          candidateRow.append(previewArtifacts);
        }
        if (entryIndex === latestRequestIndex && entry.turn_status === 'completed'
            && entry.active_candidate_id === candidate.id) {
          const followUp = createUiControlElement(document, 'button');
          followUp.type = 'button';
          followUp.dataset.followUpEntryIndex = String(entryIndex);
          followUp.dataset.followUpRequestId = entry.entry_id;
          followUp.dataset.followUpCandidateId = candidate.id;
          followUp.textContent = translate('追加の質問を提案');
          candidateRow.append(followUp);
          const refine = createUiControlElement(document, 'button');
          refine.type = 'button';
          refine.className = 'button-with-icon';
          refine.dataset.icon = 'edit-last';
          refine.dataset.refineRequestId = entry.entry_id;
          refine.dataset.refineCandidateId = candidate.id;
          refine.dataset.refineEntryIndex = String(entryIndex);
          refine.textContent = translate('この回答を改訂');
          refine.setAttribute('aria-label', translate('最新の選択中回答を改訂'));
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
        compare.textContent = translate('ローカルモデルの回答を比較');
        item.append(compare);
      }
    }
    if (entry.kind === 'assistant_report') {
      const narrationActions = document.createElement('div');
      narrationActions.className = 'conversation-actions';
      const readAloud = createUiControlElement(document, 'button');
      readAloud.type = 'button';
      readAloud.dataset.narrateEntryIndex = String(entryIndex);
      readAloud.textContent = translate('読み上げ');
      const stopReading = createUiControlElement(document, 'button');
      stopReading.type = 'button';
      stopReading.dataset.stopNarration = 'true';
      stopReading.textContent = translate('読み上げを停止');
      narrationActions.append(readAloud, stopReading);
      appendCodeCopyAction(narrationActions, entry.body, entryIndex);
      item.append(narrationActions);
      const roleResults = entry.workflow_result?.state?.history ?? [];
      for (const roleResult of roleResults) {
        if (roleResult.status !== 'complete' || typeof roleResult.result?.role_text !== 'string') continue;
        const details = createUiControlElement(document, 'details');
        const summary = createUiControlElement(document, 'summary');
        summary.textContent = formatUi`${roleResult.phase} · ${roleResult.role}`;
        const resultText = createConversationQuoteSource(roleResult.result.role_text,
          `${entryIndex}-${quoteSourceIndex++}`);
        resultText.dataset.tokenCountBody = roleResult.result.role_text;
        resultText.dataset.tokenCountSourceKind = 'role_result';
        details.append(summary, resultText);
        item.append(details);
      }
    }
    conversationList.append(item);
  }
  if (autoScroll) conversationList.lastElementChild?.scrollIntoView({ block: 'end', behavior: reduceMotion ? 'instant' : 'smooth' });
}
