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
  return function reviewChange(path, current, next, label, { editable = false, allowReset = true, appliesAt, skipDefault = false } = {}) {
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
  };
}
