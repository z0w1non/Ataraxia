export async function inspectPromptComponentEditor(projectName, sessionId) {
  const projectRow = [...document.querySelectorAll('#project-list > li[data-project-name]')]
    .find((row) => row.dataset.projectName === projectName);
  const sessionRow = [...(projectRow?.querySelectorAll('[data-session-select]') ?? [])]
    .find((button) => button.dataset.sessionId === sessionId)?.closest('li');
  const waitFor = async (predicate) => {
    const deadline = Date.now() + 5000;
    while (Date.now() < deadline) {
      if (predicate()) return;
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    throw new Error('Prompt component editor did not reach the expected state.');
  };
  const inspect = async (scope, target, row) => {
    const original = await window.ataraxia.promptComponents.prepareEdit({ scope, target });
    const trigger = row?.querySelector(scope === 'project' ? '[data-project-actions-trigger]' : '[data-session-actions-trigger]');
    if (!trigger) throw new Error('Prompt component menu trigger missing: ' + scope);
    if (!row.querySelector('.project-context-menu')?.matches(':popover-open')) trigger.click();
    const commonTarget = scope === 'project' ? { scope, projectName: target }
      : { scope, projectName: target.projectName, sessionId: target.sessionId };
    const commonOriginal = await window.ataraxia.promptVersions.getCommon(commonTarget);
    const commonButton = row.querySelector('[data-edit-common-prompt="' + scope + '"]');
    if (!commonButton || commonButton.dataset.promptProject !== commonTarget.projectName
      || (scope === 'session' && commonButton.dataset.promptSession !== commonTarget.sessionId)) {
      throw new Error('Common prompt target mismatch: ' + scope);
    }
    commonButton.click();
    const commonDialog = document.querySelector('#common-prompt-dialog');
    const commonText = document.querySelector('#common-prompt-text');
    await waitFor(() => commonDialog?.open);
    if (commonText.value !== commonOriginal) throw new Error('Common prompt readback failed.');
    commonText.value = 'Synthetic common prompt';
    document.querySelector('#common-prompt-save').click();
    await waitFor(() => !commonDialog.open);
    const savedCommon = await window.ataraxia.promptVersions.getCommon(commonTarget);
    if (savedCommon !== 'Synthetic common prompt' || commonDialog.returnValue !== 'saved') throw new Error('Common prompt save failed: ' + scope);
    await window.ataraxia.promptVersions.setCommon({ ...commonTarget, text: commonOriginal });
    if (!row.querySelector('.project-context-menu')?.matches(':popover-open')) trigger.click();
    const edit = row.querySelector('[data-edit-prompt-components="' + scope + '"]');
    if (!edit) throw new Error('Prompt component menu item missing: ' + scope);
    edit.click();
    const dialog = document.querySelector('#prompt-component-import-dialog');
    const field = document.querySelector('#prompt-component-import-json');
    const save = document.querySelector('#prompt-component-import-save');
    const status = document.querySelector('#prompt-component-import-status');
    await waitFor(() => dialog?.open);
    field.value = JSON.stringify([{ id: 'smoke-invalid', name: 'Invalid', content: 'Test', order: 0, enabled: true, roles: ['core'] }]);
    save.click();
    await waitFor(() => status?.textContent);
    const invalidRejected = dialog.open && Boolean(status.textContent);
    const afterInvalid = await window.ataraxia.promptComponents.prepareEdit({ scope, target });
    const component = { id: 'smoke-edit', name: 'Smoke edit', content: 'Synthetic component.', order: 0, enabled: true, roles: [] };
    field.value = JSON.stringify([component]);
    save.click();
    await waitFor(() => !dialog.open);
    const saved = await window.ataraxia.promptComponents.prepareEdit({ scope, target });
    await window.ataraxia.promptComponents.saveImport({ scope, target, catalogFingerprint: saved.catalog_fingerprint, components: original.components });
    const restored = await window.ataraxia.promptComponents.prepareEdit({ scope, target });
    return { invalidRejected: invalidRejected && afterInvalid.catalog_fingerprint === original.catalog_fingerprint,
      saved: saved.components[0]?.id === component.id,
      restored: restored.catalog_fingerprint === original.catalog_fingerprint };
  };
  const project = await inspect('project', projectName, projectRow);
  const session = await inspect('session', { projectName, sessionId }, sessionRow);
  return { project, session, passed: [project, session].every((result) => Object.values(result).every(Boolean)) };
}
