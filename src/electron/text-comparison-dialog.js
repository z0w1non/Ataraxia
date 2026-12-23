import { compareTextRevisions } from '../domain/text-comparison.js';
import { connectDialogFocusReturn } from './dialog-focus-return.js';
import { createReactList } from './react-list.js';

export function connectTextComparisonDialog({ document, draft, openButton, dialog, proposalEditor, compareButton,
  applyButton, closeButton, status, originalResult, proposedResult, translate = (value) => value, reactRuntime } = {}) {
  if (!document?.createElement || !draft || typeof draft.value !== 'string' || !openButton || !dialog || !proposalEditor
      || !compareButton || !applyButton || !closeButton || !status || !originalResult || !proposedResult
      || typeof translate !== 'function') throw new TypeError('Text comparison dialog dependencies are incomplete.');
  let originalText = '';
  let compared = false;
  const columns = new Map();
  connectDialogFocusReturn(dialog, () => dialog.returnValue === 'applied' ? draft : openButton);

  const clearRows = () => {
    for (const view of columns.values()) view.updateElements([]);
  };
  const renderColumn = (target, rows, side) => {
    if (!columns.has(target)) columns.set(target, createReactList(target, reactRuntime));
    columns.get(target).updateElements([reactRuntime.createElement(reactRuntime.TextComparisonColumn, { rows, side })]);
  };
  const invalidate = () => {
    compared = false;
    applyButton.disabled = true;
    clearRows();
    status.textContent = '';
  };

  openButton.addEventListener('click', () => {
    if (openButton.disabled || dialog.open) return;
    originalText = draft.value;
    proposalEditor.value = '';
    invalidate();
    dialog.showModal();
    proposalEditor.focus();
  });
  proposalEditor.addEventListener('input', invalidate);
  compareButton.addEventListener('click', () => {
    invalidate();
    try {
      const rows = compareTextRevisions(originalText, proposalEditor.value);
      renderColumn(originalResult, rows, 'original');
      renderColumn(proposedResult, rows, 'proposed');
      compared = true;
      applyButton.disabled = proposalEditor.value.trim().length === 0;
      status.textContent = translate('比較結果を表示しました。');
    } catch {
      status.textContent = translate('この文章を比較できません。');
    }
  });
  applyButton.addEventListener('click', () => {
    if (!compared || !proposalEditor.value.trim()) return;
    draft.value = proposalEditor.value;
    draft.dispatchEvent(new document.defaultView.Event('input', { bubbles: true }));
    draft.focus();
    draft.setSelectionRange(draft.value.length, draft.value.length);
    dialog.close('applied');
  });
  closeButton.addEventListener('click', () => dialog.close('cancelled'));
  dialog.addEventListener('close', () => {
    invalidate();
    originalText = '';
    proposalEditor.value = '';
  });
  return Object.freeze({ invalidate, dispose() { for (const view of columns.values()) view.dispose(); columns.clear(); } });
}
