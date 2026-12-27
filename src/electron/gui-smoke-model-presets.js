export async function inspectModelPresetManagement(waitForDom) {
  document.querySelector('#settings-tab-generation')?.click();
  document.querySelector('[data-settings-subpage-button="presets"]')?.click();
  const { targetLocale } = await window.ataraxia.ui.getLocale();
  const status = document.querySelector('#model-settings-status');
  const waitForStatus = async (expected) => {
    if (!await waitForDom(() => status.textContent === expected, { timeoutMs: 5000 })) {
      throw new Error('Model preset status did not reach: ' + expected);
    }
  };
  const parametersInput = document.querySelector('#model-request-parameters');
  const save = document.querySelector('#model-settings-save');
  const setValue = (selector, value) => {
    const control = document.querySelector(selector);
    if (!control || control.disabled || control.readOnly) throw new Error('Unavailable control: ' + selector);
    control.value = String(value);
    control.dispatchEvent(new Event('input', { bubbles: true }));
  };
  const inspectConfirmationLayout = (dialog, cancel, confirm) => {
    const bounds = dialog.getBoundingClientRect();
    const cancelBounds = cancel.getBoundingClientRect();
    const confirmBounds = confirm.getBoundingClientRect();
    const box = (rect) => ({ left: rect.left, top: rect.top, right: rect.right, bottom: rect.bottom,
      width: rect.width, height: rect.height });
    const maximumWidth = Math.min(36 * Number.parseFloat(getComputedStyle(document.documentElement).fontSize), innerWidth - 48);
    const contains = (rect) => rect.width > 0 && rect.height >= 44
      && rect.left >= bounds.left && rect.right <= bounds.right
      && rect.top >= bounds.top && rect.bottom <= bounds.bottom;
    return {
      valid: dialog.open && bounds.width > 0 && bounds.height > 0 && bounds.width <= maximumWidth + 1
        && bounds.left >= 0 && bounds.top >= 0 && bounds.right <= innerWidth && bounds.bottom <= innerHeight
        && contains(cancelBounds) && contains(confirmBounds),
      geometry: { viewport: { width: innerWidth, height: innerHeight }, dialog: box(bounds),
        cancel: box(cancelBounds), confirm: box(confirmBounds) },
    };
  };
  const presetSelect = document.querySelector('#model-parameter-preset-select');
  const presetName = document.querySelector('#model-parameter-preset-name');
  const presetCreate = document.querySelector('#model-parameter-preset-create');
  const presetApply = document.querySelector('#model-parameter-preset-apply');
  const presetSave = document.querySelector('#model-parameter-preset-save');
  const presetRename = document.querySelector('#model-parameter-preset-rename');
  const presetDelete = document.querySelector('#model-parameter-preset-delete');
  const presetDeleteDialog = document.querySelector('#model-parameter-preset-delete-dialog');
  const presetDeleteMessage = document.querySelector('#model-parameter-preset-delete-message');
  const presetDeleteCancel = document.querySelector('#model-parameter-preset-delete-cancel');
  const presetDeleteConfirm = document.querySelector('#model-parameter-preset-delete-confirm');
  const presetsLoaded = presetSelect.options.length >= 7;
  const beforeApply = await window.ataraxia.models.getParameterPresets();
  const reviewDialog = document.querySelector('#settings-change-review');
  const reviewAction = (action) => reviewDialog.querySelector('[data-settings-review="' + action + '"]');
  const waitForReview = async () => {
    if (!await waitForDom(() => reviewDialog.open, { timeoutMs: 5000 })) {
      throw new Error('Preset review did not open: ' + JSON.stringify({ selected: Boolean(presetSelect.value),
        applyDisabled: presetApply.disabled, status: status.textContent, modal: Boolean(document.querySelector('dialog:modal')) }));
    }
  };
  const alternativeBuiltin = beforeApply.presets.find((preset) => preset.origin === 'builtin'
    && preset.id !== beforeApply.active_preset_id);
  let reviewShown, reviewCancelled;
  window.__ataraxiaGuiSmokeManualSettingsReview = true;
  try {
    presetSelect.value = alternativeBuiltin?.id ?? '';
    presetSelect.dispatchEvent(new Event('change', { bubbles: true }));
    presetApply.click();
    await waitForReview();
    reviewShown = reviewAction('current').textContent.includes(beforeApply.active_preset_id)
      && reviewAction('next').textContent.includes(alternativeBuiltin?.id ?? 'missing') && reviewAction('reset').disabled;
    reviewAction('cancel').click();
    if (!await waitForDom(() => !reviewDialog.open && !presetApply.disabled, { timeoutMs: 5000 })) {
      throw new Error('Preset review did not cancel.');
    }
    const afterCancel = await window.ataraxia.models.getParameterPresets();
    reviewCancelled = afterCancel.active_preset_id === beforeApply.active_preset_id
      && JSON.stringify(afterCancel.request_parameters) === JSON.stringify(beforeApply.request_parameters);
    presetApply.click();
    await waitForReview();
    reviewAction('save').click();
    await waitForStatus(targetLocale.gui_model_preset_applied);
  } finally {
    if (reviewDialog.open) reviewAction('cancel').click();
    window.__ataraxiaGuiSmokeManualSettingsReview = false;
  }
  const afterApply = await window.ataraxia.models.getParameterPresets();
  const appliedPreset = afterApply.presets.find((preset) => preset.id === afterApply.active_preset_id);
  const appliedSettings = await window.ataraxia.models.getSettings();
  const presetApplied = Boolean(alternativeBuiltin && appliedPreset?.id === alternativeBuiltin.id
    && JSON.stringify(appliedSettings.request_parameters) === JSON.stringify(appliedPreset.request_parameters));
  const editedAfterPreset = JSON.parse(parametersInput.value);
  editedAfterPreset.max_tokens = 768;
  setValue('#model-parameter-max_tokens', '768');
  save.click();
  await waitForStatus(targetLocale.gui_model_settings_saved);
  setValue('#model-parameter-preset-name', 'Synthetic parameter preset');
  presetCreate.click();
  await waitForStatus(targetLocale.gui_personal_preset_created);
  const personalPresetCreated = status.textContent === targetLocale.gui_personal_preset_created
    && presetSelect.selectedOptions[0]?.textContent.includes('Synthetic parameter preset')
    && presetSave?.disabled === true;
  const presetTemperature = Number(document.querySelector('#model-parameter-temperature').value) === 0.84 ? 0.85 : 0.84;
  setValue('#model-parameter-temperature', String(presetTemperature));
  const personalPresetDirtyEnabled = !presetSave.disabled;
  presetSave.click();
  await waitForStatus(targetLocale.gui_personal_preset_updated);
  const personalPresetSaved = personalPresetDirtyEnabled && presetSave.disabled
    && status.textContent === targetLocale.gui_personal_preset_updated
    && (await window.ataraxia.models.getParameterPresets()).presets
      .some((preset) => preset.id === presetSelect.value && preset.request_parameters.temperature === presetTemperature);
  setValue('#model-parameter-preset-name', 'Synthetic parameter preset renamed');
  presetRename.click();
  await waitForStatus(targetLocale.gui_personal_preset_renamed);
  const personalPresetRenamed = status.textContent === targetLocale.gui_personal_preset_renamed
    && presetSelect.selectedOptions[0]?.textContent.includes('Synthetic parameter preset renamed');
  setValue('#model-parameter-preset-name', 'Temporary preset');
  presetCreate.click();
  await waitForStatus(targetLocale.gui_personal_preset_created);
  presetDelete.click();
  const presetDeleteDialogOpened = presetDeleteDialog.open
    && presetDeleteMessage.textContent.includes('Temporary preset');
  const presetDeleteDialogLayout = inspectConfirmationLayout(presetDeleteDialog, presetDeleteCancel, presetDeleteConfirm);
  const presetDeleteCancelFocused = document.activeElement === presetDeleteCancel;
  presetDeleteCancel.click();
  const presetDeleteCancelled = !presetDeleteDialog.open
    && (await window.ataraxia.models.getParameterPresets()).presets.some((preset) => preset.name === 'Temporary preset');
  presetDelete.click();
  presetDeleteConfirm.click();
  await waitForStatus(targetLocale.gui_personal_preset_deleted);
  const afterPresetDelete = await window.ataraxia.models.getParameterPresets();
  const presetDeleted = status.textContent === targetLocale.gui_personal_preset_deleted
    && !afterPresetDelete.presets.some((preset) => preset.name === 'Temporary preset')
    && afterPresetDelete.active_preset_id !== ''
    && afterPresetDelete.presets.some((preset) => preset.id === afterPresetDelete.active_preset_id && preset.origin === 'builtin');
  const waitForPresetDeleteFocus = async () => {
    return waitForDom(() => document.activeElement === presetSelect && !presetSelect.disabled && !presetDeleteDialog.open,
      { timeoutMs: 2000, events: ['focusin'] });
  };
  const presetDeleteFocusReturned = await waitForPresetDeleteFocus();
  if (!presetDeleteFocusReturned) console.error('Preset focus diagnostic: ' + JSON.stringify({
    active: document.activeElement?.id, selectDisabled: presetSelect.disabled,
    selectVisible: presetSelect.getClientRects().length > 0, dialogOpen: presetDeleteDialog.open,
  }));
  const renamedPreset = afterPresetDelete.presets.find((preset) => preset.name === 'Synthetic parameter preset renamed');
  presetSelect.value = renamedPreset?.id ?? '';
  presetSelect.dispatchEvent(new Event('change', { bubbles: true }));
  window.__ataraxiaGuiSmokeManualSettingsReview = true;
  try {
    presetApply.click();
    await waitForReview();
    reviewAction('save').click();
    await waitForStatus(targetLocale.gui_model_preset_applied);
  } finally {
    if (reviewDialog.open) reviewAction('cancel').click();
    window.__ataraxiaGuiSmokeManualSettingsReview = false;
  }
  const presetDeleteFallbackApplied = Boolean(renamedPreset)
    && (await window.ataraxia.models.getParameterPresets()).active_preset_id === renamedPreset.id;

  const presetSelectedId = presetSelect.value;
  const presetActiveId = afterApply.active_preset_id;
  const presetSettingsMatch = JSON.stringify(appliedSettings.request_parameters) === JSON.stringify(appliedPreset?.request_parameters);
  const passed = presetsLoaded && reviewShown && reviewCancelled && presetApplied && personalPresetCreated && personalPresetSaved && personalPresetRenamed
    && presetDeleteDialogOpened && presetDeleteDialogLayout.valid && presetDeleteCancelFocused && presetDeleteCancelled
    && presetDeleted && presetDeleteFocusReturned && presetDeleteFallbackApplied && presetSettingsMatch;
  if (!passed) throw new Error('Preset checks failed: ' + JSON.stringify({ presetsLoaded, reviewShown, reviewCancelled,
    presetApplied, personalPresetCreated, personalPresetSaved, personalPresetRenamed, presetDeleteDialogOpened,
    layout: presetDeleteDialogLayout.valid, presetDeleteCancelFocused, presetDeleteCancelled, presetDeleted,
    presetDeleteFocusReturned, presetDeleteFallbackApplied, presetSettingsMatch }));
  return { passed, presetsLoaded, reviewShown, reviewCancelled, presetApplied, presetSelectedId, presetActiveId, presetSettingsMatch,
    personalPresetCreated, personalPresetSaved, personalPresetRenamed, presetDeleteDialogOpened,
    presetDeleteDialogLayout, presetDeleteCancelFocused, presetDeleteCancelled, presetDeleted,
    presetDeleteFocusReturned, presetDeleteFallbackApplied };
}

export async function inspectModelPresetImport(messages, waitForDom) {
  const find = (id) => document.getElementById(id);
  const button = find('model-parameter-preset-import');
  const dialog = find('model-parameter-preset-import-dialog');
  const message = find('model-parameter-preset-import-message');
  const review = find('model-parameter-preset-import-review');
  const cancel = find('model-parameter-preset-import-cancel');
  const confirm = find('model-parameter-preset-import-confirm');
  const status = find('model-settings-status');
  if ([button, dialog, message, review, cancel, confirm, status].some((control) => !control)) {
    throw new Error('Model preset import controls are missing.');
  }
  const waitFor = async (predicate, description) => {
    if (!await waitForDom(predicate, { timeoutMs: 5000 })) throw new Error('Model preset import timed out: ' + description);
  };
  const before = await window.ataraxia.models.getParameterPresets();
  const settingsBefore = await window.ataraxia.models.getSettings();
  button.click();
  await waitFor(() => dialog.open, 'open');
  const presetImportDialogOpened = review.value.includes('Synthetic imported model') && message.textContent.includes('system_prompt');
  const presetImportCancelFocused = document.activeElement === cancel;
  cancel.click();
  await waitFor(() => !dialog.open, 'cancel');
  const afterCancel = await window.ataraxia.models.getParameterPresets();
  const presetImportCancelled = JSON.stringify(afterCancel) === JSON.stringify(before)
    && JSON.stringify((await window.ataraxia.models.getSettings()).request_parameters) === JSON.stringify(settingsBefore.request_parameters);
  button.click();
  await waitFor(() => dialog.open, 'reopen');
  const reviewed = JSON.parse(review.value);
  reviewed[0].name = 'Synthetic imported model reviewed';
  review.value = JSON.stringify(reviewed, null, 2);
  review.dispatchEvent(new Event('input', { bubbles: true }));
  confirm.click();
  await waitFor(() => status.textContent === messages['モデルプリセット {0} 件を取り込みました。選択中のプリセットと生成設定は変更していません。'].replace('{0}', '1'), 'save');
  const after = await window.ataraxia.models.getParameterPresets();
  const settingsAfter = await window.ataraxia.models.getSettings();
  const personalPresetImported = after.active_preset_id === before.active_preset_id
    && after.presets.some((preset) => preset.name === 'Synthetic imported model reviewed' && preset.origin === 'user')
    && JSON.stringify(settingsAfter.request_parameters) === JSON.stringify(settingsBefore.request_parameters);
  return { passed: presetImportDialogOpened && presetImportCancelFocused && presetImportCancelled && personalPresetImported,
    presetImportDialogOpened, presetImportCancelFocused, presetImportCancelled, personalPresetImported };
}
