export function createSettingsChangeReview(path, current, next, defaultValue) {
  return {
    current, next, defaultValue,
    changed: JSON.stringify(current) !== JSON.stringify(next),
    hasDefault: defaultValue !== undefined,
    sensitive: path === 'koboldcpp.startup_parameters',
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
  return function reviewChange(path, current, next, label) {
    const operation = queue.then(async () => {
      const defaultValue = await getDefault(path);
      const review = createSettingsChangeReview(path, current, next, defaultValue);
      if (!review.changed) return { accepted: false };
      let proposed = next;
      const render = () => {
        const format = (value) => formatSettingsReviewValue(value, {
          sensitive: review.sensitive,
          booleanLabel: (flag) => translateKey(flag ? 'gui_review_enabled' : 'gui_review_disabled'),
        });
        find('label').textContent = label || path;
        find('current').textContent = format(current);
        find('next').textContent = format(proposed);
        find('default').textContent = review.hasDefault ? format(defaultValue) : '—';
        find('scope').textContent = translateKey(review.scope === 'restart' ? 'gui_review_restart' : 'gui_review_immediate');
        find('reset').disabled = !review.hasDefault;
      };
      render();
      return new Promise((resolve, reject) => {
        const finish = (result) => {
          dialog.removeEventListener('close', onClose);
          find('save').removeEventListener('click', onSave);
          find('cancel').removeEventListener('click', onCancel);
          find('reset').removeEventListener('click', onReset);
          resolve(result);
        };
        const onClose = () => finish({ accepted: false });
        const onSave = () => { finish({ accepted: true, value: proposed }); dialog.close('save'); };
        const onCancel = () => dialog.close('cancel');
        const onReset = () => { proposed = defaultValue; render(); };
        dialog.addEventListener('close', onClose);
        find('save').addEventListener('click', onSave);
        find('cancel').addEventListener('click', onCancel);
        find('reset').addEventListener('click', onReset);
        try { dialog.showModal(); }
        catch (error) {
          dialog.removeEventListener('close', onClose);
          find('save').removeEventListener('click', onSave);
          find('cancel').removeEventListener('click', onCancel);
          find('reset').removeEventListener('click', onReset);
          reject(error);
        }
      });
    });
    queue = operation.catch(() => undefined);
    return operation;
  };
}
