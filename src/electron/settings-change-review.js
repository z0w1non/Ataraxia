export function createSettingsChangeReview(path, current, next, defaultValue) {
  return {
    current, next, defaultValue,
    changed: JSON.stringify(current) !== JSON.stringify(next),
    hasDefault: defaultValue !== undefined,
    sensitive: ['koboldcpp.startup_parameters', 'llama_cpp.startup_parameters'].includes(path),
    scope: path === 'interface_language' || path.startsWith('koboldcpp.') ? 'restart' : 'immediate',
  };
}

export function formatSettingsReviewValue(value, { sensitive = false, booleanLabel = String, maskedLabel = '•••' } = {}) {
  if (sensitive) return maskedLabel;
  if (typeof value === 'boolean') return booleanLabel(value);
  if (value === undefined || value === null || value === '') return '—';
  return typeof value === 'object' ? JSON.stringify(value, null, 2) : String(value);
}

export function connectSettingsChangeReview({ dialog, getDefault, translateKey }) {
  const find = (name) => dialog.querySelector('[data-settings-review="' + name + '"]');
  let queue = Promise.resolve();
  function reviewChange(path, current, next, label, { editable = false, allowReset = true, appliesAt, skipDefault = false } = {}) {
    const operation = queue.then(async () => {
      const defaultValue = skipDefault ? undefined : await getDefault(path);
      const review = createSettingsChangeReview(path, current, next, defaultValue);
      if (!review.changed) return { accepted: false };
      let proposed = next;
      const editField = find('edit-field');
      const edit = editable ? find('edit') : null;
      if (editField) editField.hidden = !editable;
      const render = () => {
        const format = (value) => formatSettingsReviewValue(value, {
          sensitive: review.sensitive,
          booleanLabel: (flag) => translateKey(flag ? 'gui_review_enabled' : 'gui_review_disabled'),
        });
        find('label').textContent = label || path;
        find('current').textContent = format(current);
        find('next').textContent = format(proposed);
        find('default').textContent = review.hasDefault ? format(defaultValue) : '—';
        find('scope').textContent = appliesAt === 'next_request' && review.scope !== 'restart'
          ? translateKey('gui_review_next_request')
          : translateKey(review.scope === 'restart' ? 'gui_review_restart' : 'gui_review_immediate');
        find('reset').disabled = !review.hasDefault || !allowReset;
        if (edit) { edit.value = String(proposed); edit.setCustomValidity(''); }
      };
      render();
      return new Promise((resolve, reject) => {
        let outcome = { accepted: false };
        const finish = (result) => {
          dialog.removeEventListener('close', onClose);
          find('save').removeEventListener('click', onSave);
          find('cancel').removeEventListener('click', onCancel);
          find('reset').removeEventListener('click', onReset);
          edit?.removeEventListener('input', onEdit);
          resolve(result);
        };
        const onClose = () => finish(outcome);
        const onSave = () => {
          if (edit) {
            let value;
            try { value = typeof next === 'string' ? edit.value : JSON.parse(edit.value); }
            catch { value = undefined; }
            if (typeof value !== typeof next || (typeof value === 'number' && !Number.isFinite(value))) {
              edit.setCustomValidity('Invalid value');
              edit.reportValidity();
              return;
            }
            proposed = value;
          }
          outcome = { accepted: true, value: proposed }; dialog.close('save');
        };
        const onEdit = () => edit?.setCustomValidity('');
        const onCancel = () => dialog.close('cancel');
        const onReset = () => { proposed = defaultValue; render(); };
        dialog.addEventListener('close', onClose);
        find('save').addEventListener('click', onSave);
        find('cancel').addEventListener('click', onCancel);
        find('reset').addEventListener('click', onReset);
        edit?.addEventListener('input', onEdit);
        try { dialog.showModal(); }
        catch (error) {
          dialog.removeEventListener('close', onClose);
          find('save').removeEventListener('click', onSave);
          find('cancel').removeEventListener('click', onCancel);
          find('reset').removeEventListener('click', onReset);
          edit?.removeEventListener('input', onEdit);
          reject(error);
        }
      });
    });
    queue = operation.catch(() => undefined);
    return operation;
  }
  reviewChange.batch = function reviewBatch(changes) {
    if (!Array.isArray(changes) || !changes.length || changes.length > 8) throw new TypeError('Invalid settings proposal.');
    const operation = queue.then(() => {
      const batch = find('batch');
      const values = dialog.querySelector('.settings-review-values');
      const editField = find('edit-field');
      const reset = find('reset');
      const label = find('label');
      const scope = find('scope');
      const rows = changes.map(change => {
        const review = createSettingsChangeReview(change.path, change.current, change.value, undefined);
        const row = dialog.ownerDocument.createElement('div');
        const title = dialog.ownerDocument.createElement('p');
        title.textContent = (change.label || change.path) + (change.reason ? '（' + change.reason + '）' : '');
        const detail = dialog.ownerDocument.createElement('p');
        const format = value => formatSettingsReviewValue(value, { sensitive: review.sensitive,
          booleanLabel: flag => translateKey(flag ? 'gui_review_enabled' : 'gui_review_disabled') });
        const timing = review.scope === 'restart' ? 'gui_review_restart'
          : change.appliesAt === 'next_request' ? 'gui_review_next_request' : 'gui_review_immediate';
        detail.textContent = format(change.current) + ' → ' + format(change.value) + '（' + translateKey(timing) + '）';
        row.append(title, detail);
        return row;
      });
      batch.replaceChildren(...rows);
      batch.hidden = false; values.hidden = true; editField.hidden = true; reset.hidden = true; label.hidden = true;
      scope.textContent = '';
      return new Promise((resolve, reject) => {
        let accepted = false;
        const cleanup = () => {
          dialog.removeEventListener('close', onClose);
          find('save').removeEventListener('click', onSave);
          find('cancel').removeEventListener('click', onCancel);
          batch.hidden = true; values.hidden = false; reset.hidden = false; label.hidden = false;
        };
        const onClose = () => { cleanup(); resolve({ accepted, changes: accepted ? changes : [] }); };
        const onSave = () => { accepted = true; dialog.close('save'); };
        const onCancel = () => dialog.close('cancel');
        dialog.addEventListener('close', onClose);
        find('save').addEventListener('click', onSave);
        find('cancel').addEventListener('click', onCancel);
        try { dialog.showModal(); } catch (error) { cleanup(); reject(error); }
      });
    });
    queue = operation.catch(() => undefined);
    return operation;
  };
  return reviewChange;
}
