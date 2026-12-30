export async function inspectModelProfileManagement(waitForDom, messages) {
  const { targetLocale } = await window.ataraxia.ui.getLocale();
  const waitUntil = (predicate, deadline) => {
    const timeoutMs = deadline - Date.now();
    return timeoutMs > 0 ? waitForDom(predicate, { timeoutMs, events: ['toggle', 'focusin', 'input', 'change'] })
      : Promise.resolve(Boolean(predicate()));
  };
  const setValue = (selector, value) => {
    const control = typeof selector === 'string' ? document.querySelector(selector) : selector;
    if (!control || control.disabled || control.readOnly) throw new Error('Unavailable profile control: ' + selector);
    control.value = String(value);
    control.dispatchEvent(new Event(control instanceof HTMLSelectElement ? 'change' : 'input', { bubbles: true }));
  };
  const setChecked = (selector, checked) => {
    const control = document.querySelector(selector);
    if (!control || control.disabled || control.type !== 'checkbox') throw new Error('Unavailable profile checkbox: ' + selector);
    control.checked = checked;
    control.dispatchEvent(new Event('change', { bubbles: true }));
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
  const manager = document.querySelector('#model-profile-manager');
  const settingsPanel = document.querySelector('#settings-panel');
  if (settingsPanel.hidden) document.querySelector('#settings-view-toggle')?.click();
  document.querySelector('#settings-tab-media-generation')?.click();
  document.querySelector('[data-settings-subpage-button="environment"]')?.click();
  const modelSettingsDetails = document.querySelector('#model-settings-details');
  const capacityButton = document.querySelector('#media-capacity-check');
  const capacityResults = document.querySelector('#media-capacity-results');
  if (!capacityButton || !capacityResults || !capacityButton.checkVisibility()) throw new Error('Capacity diagnostics are unavailable: '
    + JSON.stringify({ selected: document.querySelector('[data-settings-subpage-button][aria-current="page"]')?.dataset.settingsSubpageButton,
      modelTab: document.querySelector('#settings-tab-media-generation')?.getAttribute('aria-selected'),
      groupHidden: document.querySelector('#managed-media-assets')?.hidden,
      panelHidden: document.querySelector('#settings-page-media-generation')?.hidden,
      buttonFound: Boolean(document.querySelector('[data-settings-subpage-button="environment"]')) }));
  capacityButton.click();
  await waitUntil(() => !capacityButton.disabled && capacityResults.children.length >= 3, Date.now() + 5000);
  const capacityText = capacityResults.textContent;
  if (capacityResults.getAttribute('role') !== 'status'
      || !capacityText.includes(targetLocale.gui_capacity_ram.split('{0}')[0])
      || !capacityText.includes(targetLocale.gui_capacity_destination.split('{0}')[0])
      || !capacityText.includes(targetLocale.gui_capacity_temporary.split('{0}')[0])) {
    throw new Error('Capacity diagnostics did not display the expected observations.');
  }
  document.querySelector('#settings-tab-model-connection')?.click();
  document.querySelector('[data-settings-subpage-button="connection"]')?.click();
  const editorForm = document.querySelector('#model-profile-editor-form');
  const managerSelect = document.querySelector('#model-profile-select');
  const profileName = document.querySelector('#model-profile-name');
  const profileHost = document.querySelector('#model-profile-host');
  const profilePort = document.querySelector('#model-profile-port');
  const profileProtocol = document.querySelector('#model-profile-protocol');
  const profileModel = document.querySelector('#model-profile-model-id');
  const profileGeneratePath = document.querySelector('#model-profile-generate-path');
  const profileTokenPath = document.querySelector('#model-profile-token-path');
  const profileTokenFormat = document.querySelector('#model-profile-token-format');
  const profileTokenField = document.querySelector('#model-profile-token-field');
  const profileEmbeddingId = document.querySelector('#model-profile-embedding-id');
  const profileEmbeddingPath = document.querySelector('#model-profile-embedding-path');
  const profileSave = document.querySelector('#model-profile-save');
  const profileDelete = document.querySelector('#model-profile-delete');
  const profileTestConnection = document.querySelector('#model-profile-test-connection');
  const profileStatus = document.querySelector('#model-profile-status');
  const mediaAudio = document.querySelector('#model-profile-media-types input[value="audio"]');
  const mediaImage = document.querySelector('#model-profile-media-types input[value="image"]');
  const deleteDialog = document.querySelector('#model-profile-delete-dialog');
  const deleteMessage = document.querySelector('#model-profile-delete-message');
  const deleteStatus = document.querySelector('#model-profile-delete-status');
  const deleteCancel = document.querySelector('#model-profile-delete-cancel');
  const deleteConfirm = document.querySelector('#model-profile-delete-confirm');
  const initialOptionCount = managerSelect.options.length;
  const initialProfiles = (await window.ataraxia.models.getSettings()).connection_profiles;
  const managerDeadline = Date.now() + 3000;
  await waitUntil(() => manager.checkVisibility(), managerDeadline);
  if (!manager.checkVisibility()) throw new Error('Model profile manager is not visible: '
    + JSON.stringify({ visible: manager.checkVisibility(), settingsHidden: settingsPanel.hidden,
      selected: document.querySelector('#settings-tab-model-connection')?.getAttribute('aria-selected') }));
  const profileEndpointFieldIds = ['model-profile-generate-path', 'model-profile-token-path',
    'model-profile-embedding-id', 'model-profile-embedding-path'];
  const editorFormRect = editorForm.getBoundingClientRect();
  const profileEndpointFieldsGeometry = profileEndpointFieldIds.map((id) => {
    const input = document.getElementById(id);
    const label = editorForm.querySelector('label[for="' + id + '"]');
    const inputRect = input.getBoundingClientRect();
    const labelRect = label.getBoundingClientRect();
    return { id, label: { left: labelRect.left, top: labelRect.top, right: labelRect.right, bottom: labelRect.bottom },
      input: { left: inputRect.left, top: inputRect.top, right: inputRect.right, bottom: inputRect.bottom } };
  });
  const modelProfileEndpointFieldsLayout = getComputedStyle(editorForm).display === 'grid'
    && profileEndpointFieldsGeometry.every((field, index) => {
      const input = document.getElementById(field.id);
      const label = editorForm.querySelector('label[for="' + field.id + '"]');
      const parent = input.parentElement.getBoundingClientRect();
      const previous = profileEndpointFieldsGeometry[index - 1]?.input;
      const nextLabel = profileEndpointFieldIds[index + 1]
        ? editorForm.querySelector('label[for="' + profileEndpointFieldIds[index + 1] + '"]')?.getBoundingClientRect()
        : null;
      const sameRow = Math.min(field.label.bottom, field.input.bottom) - Math.max(field.label.top, field.input.top) > 1;
      const fits = parent.width >= field.label.right - field.label.left + 12 * parseFloat(getComputedStyle(document.documentElement).fontSize)
        + (parseFloat(getComputedStyle(input.parentElement).columnGap) || 0);
      return label?.nextElementSibling === input
        && field.input.left >= parent.left - 1 && field.input.right <= parent.right + 1
        && (fits ? sameRow && field.input.left >= field.label.right - 1 : sameRow || field.input.top >= field.label.bottom - 1)
        && (!previous || previous.bottom <= field.label.top + 1)
        && (!nextLabel || field.input.bottom <= nextLabel.top + 1);
    });
  const profileEndpointFieldsGeometryReport = {
    valid: modelProfileEndpointFieldsLayout,
    form: { left: editorFormRect.left, top: editorFormRect.top,
      right: editorFormRect.right, bottom: editorFormRect.bottom },
    fields: profileEndpointFieldsGeometry,
    viewport: { width: innerWidth, height: innerHeight },
  };
  const llamaProfile = initialProfiles.find(profile => profile.token_count_request_format === 'llama-cpp');
  if (!llamaProfile) throw new Error('Default llama.cpp profile is missing.');
  setValue(managerSelect, llamaProfile.id);
  const otherProfile = initialProfiles.find(profile => profile.id !== llamaProfile.id);
  if (!otherProfile) throw new Error('An alternate connection profile is required.');
  setValue(managerSelect, otherProfile.id);
  const selectedProfileReflected = profileName.value === otherProfile.name
    && profilePort.value === String(otherProfile.port) && profileProtocol.value === otherProfile.protocol
    && profileTokenFormat.value === otherProfile.token_count_request_format;
  setValue(managerSelect, llamaProfile.id);
  const resetButton = document.querySelector('#model-profiles-reset');
  const resetDialog = document.querySelector('#model-profiles-reset-dialog');
  resetButton.click();
  const resetCancelled = resetDialog.open && document.querySelector('#model-profiles-reset-cancel') === document.activeElement;
  document.querySelector('#model-profiles-reset-cancel').click();
  const llamaPresetApplied = resetCancelled && !resetDialog.open && profileName.value === llamaProfile.name
    && profilePort.value === String(llamaProfile.port) && profileProtocol.value === llamaProfile.protocol
    && profileModel.value === llamaProfile.model_id && profileTokenFormat.value === llamaProfile.token_count_request_format
    && JSON.stringify((await window.ataraxia.models.getSettings()).connection_profiles) === JSON.stringify(initialProfiles);
  document.querySelector('#model-profile-new').click();
  setValue('#model-profile-name', 'Synthetic profile');
  setValue('#model-profile-host', '127.0.0.3');
  setValue('#model-profile-port', '5003');
  setValue('#model-profile-protocol', 'openai-chat-completions');
  setValue('#model-profile-model-id', 'smoke-profile-model');
  setValue('#model-profile-generate-path', '/smoke/v1/chat/completions');
  setValue('#model-profile-token-path', '/smoke/api/tokencount');
  setValue('#model-profile-token-format', 'lmstudio-sdk');
  setValue('#model-profile-embedding-id', 'smoke-embedding-model');
  setValue('#model-profile-embedding-path', '/smoke/v1/embeddings');
  setChecked('#model-profile-media-types input[value="audio"]', true);
  setChecked('#model-profile-media-types input[value="image"]', true);
  profileSave.click();
  let crudDeadline = Date.now() + 5000;
  await waitUntil(() => profileStatus.textContent === targetLocale.gui_connection_profile_added_you_can_enable_it_from_the_selection_list, crudDeadline);
  const profileId = managerSelect.value;
  const profileCreated = managerSelect.options.length === initialOptionCount + 1 && Boolean(profileId)
    && mediaAudio.checked && mediaImage.checked && editorForm.checkValidity()
    && profileStatus.textContent === targetLocale.gui_connection_profile_added_you_can_enable_it_from_the_selection_list;
  const alternateProfile = (await window.ataraxia.models.getSettings()).connection_profiles
    .find((profile) => profile.id !== profileId);
  if (!alternateProfile) throw new Error('No alternate connection profile is available for selection smoke.');
  setValue(managerSelect, alternateProfile.id);
  const alternateProfileSelected = profileName.value === alternateProfile.name;
  setValue(managerSelect, profileId);
  const createdProfileReselected = managerSelect.value === profileId && profileName.value === 'Synthetic profile';
  const profileSelectionRoundTrip = alternateProfileSelected && createdProfileReselected;
  const createdProfile = (await window.ataraxia.models.getSettings()).connection_profiles
    .find((profile) => profile.id === profileId);
  const modelProfileMediaTypesRoundTrip = createdProfile?.input_media_types?.includes('audio')
    && createdProfile?.input_media_types?.includes('image');
  const modelProfileEndpointPathsRoundTrip = createdProfile?.generate_path === '/smoke/v1/chat/completions'
    && createdProfile?.token_count_path === '/smoke/api/tokencount'
    && createdProfile?.embedding_model_id === 'smoke-embedding-model'
    && createdProfile?.embedding_path === '/smoke/v1/embeddings'
    && profileGeneratePath.value === createdProfile.generate_path
    && profileTokenPath.value === createdProfile.token_count_path
    && profileEmbeddingId.value === createdProfile.embedding_model_id
    && profileEmbeddingPath.value === createdProfile.embedding_path;
  setValue('#model-profile-name', 'Synthetic profile edited');
  setValue('#model-profile-token-field', 'count');
  profileSave.click();
  crudDeadline = Date.now() + 5000;
  await waitUntil(() => profileStatus.textContent === targetLocale.gui_connection_profile_saved, crudDeadline);
  const profileEdited = profileStatus.textContent === targetLocale.gui_connection_profile_saved
    && managerSelect.selectedOptions[0].textContent.includes('Synthetic profile edited');
  const profileEditStatus = profileStatus.textContent;
  const useConnection = document.querySelector('#model-settings-save-connection');
  const discardDialog = document.querySelector('#model-profile-discard-dialog');
  const savedProfileCanBeUsed = !useConnection.disabled;
  setValue(profileName, 'Unsaved synthetic profile');
  const unsavedProfileCannotBeUsed = useConnection.disabled;
  setValue(managerSelect, alternateProfile.id);
  const discardCancel = document.querySelector('#model-profile-discard-cancel');
  const discardConfirm = document.querySelector('#model-profile-discard-confirm');
  const discardOpened = discardDialog.open && document.activeElement === discardCancel;
  const cancelledDiscard = new Promise(resolve => discardDialog.addEventListener('close', resolve, { once: true }));
  discardCancel.click();
  await cancelledDiscard;
  const cancelPreservedEdits = managerSelect.value === profileId && profileName.value === 'Unsaved synthetic profile';
  setValue(managerSelect, alternateProfile.id);
  const confirmedDiscard = new Promise(resolve => discardDialog.addEventListener('close', resolve, { once: true }));
  discardConfirm.click();
  await confirmedDiscard;
  await waitUntil(() => managerSelect.value === alternateProfile.id, Date.now() + 3000);
  const discardSwitched = profileName.value === alternateProfile.name;
  setValue(managerSelect, profileId);
  const discardRestored = profileName.value === 'Synthetic profile edited' && !useConnection.disabled;
  const discardPassed = savedProfileCanBeUsed && unsavedProfileCannotBeUsed && discardOpened
    && cancelPreservedEdits && discardSwitched && discardRestored;
  profileTestConnection.click();
  crudDeadline = Date.now() + 3000;
  const expectedConnection = messages.connection.replace('{0}', 'Synthetic profile edited')
    .replace('{1}', '1').replace('{2}', '7').replace('{3}', '');
  await waitUntil(() => profileStatus.textContent.startsWith(expectedConnection), crudDeadline);
  const connectionTestPassed = profileStatus.textContent.startsWith(expectedConnection);
  const profileDeleteEnabled = !profileDelete.disabled;
  profileDelete.click();
  const profileDeleteDialogOpened = deleteDialog.open;
  const deleteFocusActual = document.activeElement === deleteCancel;
  const deleteMessageMatches = deleteMessage.textContent.includes('Synthetic profile edited');
  const deleteCancelFocused = profileDeleteDialogOpened && deleteFocusActual && deleteMessageMatches;
  const profileDeleteDialogLayout = inspectConfirmationLayout(deleteDialog, deleteCancel, deleteConfirm);
  deleteCancel.click();
  const afterCancelProfiles = (await window.ataraxia.models.getSettings()).connection_profiles;
  const profileDeleteCancelled = !deleteDialog.open && managerSelect.options.length === initialOptionCount + 1
    && afterCancelProfiles.some((profile) => profile.id === profileId && profile.name === 'Synthetic profile edited');
  profileDelete.click();
  deleteConfirm.click();
  const deleteEscapeEvent = new Event('cancel', { cancelable: true });
  deleteDialog.dispatchEvent(deleteEscapeEvent);
  const deleteBusyEscapeBlocked = deleteDialog.open && deleteCancel.disabled
    && deleteStatus.textContent === messages.deleting && deleteEscapeEvent.defaultPrevented;
  crudDeadline = Date.now() + 5000;
  await waitUntil(() => !deleteDialog.open && managerSelect.options.length === initialOptionCount, crudDeadline);
  const remainingProfiles = (await window.ataraxia.models.getSettings()).connection_profiles;
  const profileDeleted = !deleteDialog.open && managerSelect.options.length === initialOptionCount
    && [...managerSelect.options].every((option) => option.value !== profileId)
    && JSON.stringify(remainingProfiles) === JSON.stringify(initialProfiles);
  const passed = selectedProfileReflected && discardPassed && llamaPresetApplied && profileCreated && profileEdited && profileSelectionRoundTrip && modelProfileMediaTypesRoundTrip
    && modelProfileEndpointPathsRoundTrip && modelProfileEndpointFieldsLayout && connectionTestPassed
    && profileDeleteEnabled && profileDeleteDialogOpened && profileDeleteDialogLayout.valid
    && deleteCancelFocused && profileDeleteCancelled && deleteBusyEscapeBlocked && profileDeleted;
  if (!passed) console.warn('Connection profile checks failed: ' + JSON.stringify({ selectedProfileReflected,
    savedProfileCanBeUsed, unsavedProfileCannotBeUsed, discardOpened, cancelPreservedEdits, discardSwitched, discardRestored,
    llamaPresetApplied, profileCreated, profileEdited, profileSelectionRoundTrip, modelProfileMediaTypesRoundTrip,
    modelProfileEndpointPathsRoundTrip, modelProfileEndpointFieldsLayout, connectionTestPassed, profileDeleteEnabled,
    profileDeleteDialogOpened, deleteCancelFocused, profileDeleteCancelled, deleteBusyEscapeBlocked, profileDeleted,
    deleteDialogLayout: profileDeleteDialogLayout.valid, deleteFocusActual, deleteMessageMatches,
    remainingCount: remainingProfiles.length, initialCount: initialProfiles.length,
    remainingHasCreated: remainingProfiles.some(profile => profile.id === profileId),
    selectCount: managerSelect.options.length }));
  return { passed, selectedProfileReflected, discardPassed, savedProfileCanBeUsed, unsavedProfileCannotBeUsed,
    discardOpened, cancelPreservedEdits, discardSwitched, discardRestored,
    initialProfileCount: initialProfiles.length, llamaPresetApplied, profileCreated, profileEdited, profileSelectionRoundTrip, modelProfileMediaTypesRoundTrip,
    profileEditStatus, connectionTestPassed, profileDeleteEnabled, modelProfileEndpointPathsRoundTrip,
    modelProfileEndpointFieldsLayout, profileEndpointFieldsGeometryReport, profileDeleteDialogOpened,
    profileDeleteDialogLayout, deleteCancelFocused, profileDeleteCancelled, profileDeleted, deleteBusyEscapeBlocked };
}
