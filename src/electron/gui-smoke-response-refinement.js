export async function inspectResponseRefinement(projectName, sessionId, messages) {
  const setValue = (selector, value) => {
    const control = document.querySelector(selector);
    if (!control || control.disabled || control.readOnly) throw new Error('Refinement input is unavailable: ' + selector);
    control.value = value;
    control.dispatchEvent(new Event('input', { bubbles: true }));
  };
  const originalRefinementTemplates = await window.ataraxia.responseRefinements.get(projectName);
  const refinementProjectRow = [...document.querySelectorAll('#project-list > li[data-project-name]')]
    .find((row) => row.dataset.projectName === projectName);
  refinementProjectRow?.querySelector('[data-project-actions-trigger]')?.click();
  refinementProjectRow?.querySelector('[data-refinement-manage]')?.click();
  const refinementManager = document.querySelector('#response-refinement-manager');
  const refinementCatalog = document.querySelector('#response-refinement-catalog');
  const catalogDeadline = Date.now() + 5000;
  while (Date.now() < catalogDeadline && refinementCatalog.disabled) await new Promise((resolve) => setTimeout(resolve, 20));
  const refinementTemplate = { id: 'smoke-concise', name: 'Smoke concise', prompt: 'Keep the supported facts concise.' };
  setValue('#response-refinement-catalog', JSON.stringify([refinementTemplate]));
  document.querySelector('#response-refinement-manager-save').click();
  const saveCatalogDeadline = Date.now() + 5000;
  while (Date.now() < saveCatalogDeadline && !document.querySelector('#response-refinement-manager-status').textContent) {
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  const savedRefinementTemplates = await window.ataraxia.responseRefinements.get(projectName);
  const refinementCatalogSaved = refinementManager.open && savedRefinementTemplates.length === 1
    && Object.entries(refinementTemplate).every(([key, value]) => savedRefinementTemplates[0]?.[key] === value);
  document.querySelector('#response-refinement-manager-close').click();
  let refineButton = document.querySelector('#conversation-entries button[data-refine-request-id]');
  const candidatesBeforeRefinement = document.querySelectorAll('#conversation-entries .conversation-candidate').length;
  refineButton?.click();
  const refinementDialog = document.querySelector('#response-refinement-dialog');
  const refinementDialogOpened = Boolean(refinementDialog?.open);
  const refinementCancelFocused = document.activeElement === document.querySelector('#response-refinement-cancel');
  document.querySelector('#response-refinement-cancel').click();
  const refinementCancelledWithoutSave = !refinementDialog.open
    && document.querySelector('#conversation-entries [data-refine-request-id]') !== null
    && document.querySelectorAll('#conversation-entries .conversation-candidate').length === candidatesBeforeRefinement
    && document.activeElement === refineButton;
  refineButton = document.querySelector('#conversation-entries button[data-refine-request-id]');
  refineButton?.click();
  const refinementInstruction = document.querySelector('#response-refinement-instruction');
  const refinementSelect = document.querySelector('#response-refinement-template');
  const templateDeadline = Date.now() + 5000;
  while (Date.now() < templateDeadline && ![...refinementSelect.options].some((option) => option.value === refinementTemplate.id)) {
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  refinementSelect.value = refinementTemplate.id;
  refinementSelect.dispatchEvent(new Event('change', { bubbles: true }));
  const refinementTemplateSelected = refinementInstruction.value === refinementTemplate.prompt
    && [...refinementSelect.options].every((option) => option.classList.contains('ui-option'));
  setValue('#response-refinement-instruction', 'Make this synthetic answer concise.');
  document.querySelector('#response-refinement-generate').click();
  const refinementDeadline = Date.now() + 5000;
  while (Date.now() < refinementDeadline && document.querySelector('#response-refinement-preview').hidden) {
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  const refinementPreviewShown = !document.querySelector('#response-refinement-preview').hidden
    && document.querySelector('#response-refinement-text').value === '合成スモークの改訂回答';
  await window.ataraxia.responseRefinements.set(projectName, originalRefinementTemplates);
  setValue('#response-refinement-text', 'Synthetic refined response edited before save');
  document.querySelector('#response-refinement-accept').click();
  const refinementSaveDeadline = Date.now() + 5000;
  while (Date.now() < refinementSaveDeadline
      && document.querySelector('#project-status').textContent !== messages.gui_refined_answer_saved) {
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  const responseRefinementSaved = document.querySelector('#conversation-entries [data-refine-candidate-id]') !== null
    && document.querySelector('#conversation-entries').textContent.includes('Synthetic refined response edited before save');
  if (!responseRefinementSaved) throw new Error('Response refinement save failed: ' + JSON.stringify({
    open: refinementDialog.open, status: document.querySelector('#response-refinement-status')?.textContent,
    projectStatus: document.querySelector('#project-status')?.textContent,
  }));
  if (refinementDialog.open || !refinementCatalogSaved || !refinementTemplateSelected || !refinementPreviewShown) {
    throw new Error('Response refinement smoke failed: ' + JSON.stringify({ refinementCatalogSaved,
      refinementTemplateSelected, refinementPreviewShown, dialogOpen: refinementDialog.open,
      status: document.querySelector('#response-refinement-status')?.textContent }));
  }
  const inactiveCandidateButton = [...document.querySelectorAll('#conversation-entries button[data-select-candidate-id]')]
    .find((button) => !button.disabled);
  const originalCandidateId = inactiveCandidateButton?.dataset.selectCandidateId;
  inactiveCandidateButton?.click();
  const candidateSelectionDeadline = Date.now() + 5000;
  while (Date.now() < candidateSelectionDeadline
      && document.querySelector('#project-status').textContent !== messages.gui_answer_snapshot_restored) {
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  const restoredConversation = await window.ataraxia.conversation.get(projectName, sessionId);
  const restoredLatestRequest = [...restoredConversation.entries].reverse().find((entry) => entry.kind === 'user_query');
  const responseCandidateSelectionRestored = Boolean(originalCandidateId)
    && restoredLatestRequest?.active_candidate_id === originalCandidateId
    && document.querySelector('#conversation-entries').textContent.includes('合成GUIスモークの最終回答');
  const checks = { refinementDialogOpened, refinementCatalogSaved, refinementTemplateSelected,
    refinementCancelFocused, refinementCancelledWithoutSave, refinementPreviewShown,
    responseRefinementSaved, responseCandidateSelectionRestored };
  return { ...checks, passed: Object.values(checks).every(Boolean) };
}
