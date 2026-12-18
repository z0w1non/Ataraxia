export async function inspectRagSettings(projectName, sessionId) {
  const wait = async (predicate) => {
    const deadline = Date.now() + 4000;
    while (!predicate()) {
      if (Date.now() > deadline) throw new Error('RAG settings UI did not reach the expected state.');
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
  };
  const findDialog = () => document.querySelector('.rag-settings-dialog[open]');
  const open = async (scope) => {
    const project = [...document.querySelectorAll('[data-project-row]')].find((item) => item.dataset.projectName === projectName);
    const trigger = scope === 'project' ? project?.querySelector('[data-project-actions-trigger]')
      : [...document.querySelectorAll('[data-session-actions-trigger]')].find((item) => item.dataset.sessionActionsTrigger === sessionId);
    if (!trigger) throw new Error('RAG settings menu trigger was not found.');
    trigger.click();
    const menu = document.getElementById(trigger.getAttribute('popovertarget'));
    const button = menu?.querySelector(scope === 'project' ? '[data-project-rag-settings]' : '[data-session-rag-settings]');
    if (!button) throw new Error('RAG settings menu action was not found.');
    button.click();
    await wait(() => {
      const save = findDialog()?.querySelector('.project-agent-profile-actions button');
      return save && !save.disabled;
    });
    return findDialog();
  };
  const save = async (dialog, value) => {
    const input = dialog.querySelector('[data-rag-setting="reference_max_results"]');
    input.value = String(value);
    dialog.querySelector('.project-agent-profile-actions button').click();
    await wait(() => !dialog.isConnected);
  };
  const initial = await window.ataraxia.ragSettings.get(projectName, sessionId);
  try {
    const projectDialog = await open('project');
    projectDialog.querySelector('[data-rag-setting="reference_semantic_required"]').value = 'true';
    await save(projectDialog, 3);
    const sessionDialog = await open('session');
    const workspaceStatus = sessionDialog.querySelector('[data-workspace-index-status]');
    const rebuild = sessionDialog.querySelector('[data-workspace-index-rebuild]');
    await wait(() => Boolean(workspaceStatus?.textContent) && rebuild && !rebuild.disabled);
    rebuild.click();
    await wait(() => !rebuild.disabled);
    const workspaceRebuilt = (await window.ataraxia.ragSettings.workspaceIndex.status({ projectName, sessionId })).state === 'ready';
    const query = sessionDialog.querySelector('[data-workspace-index-query]');
    const search = sessionDialog.querySelector('[data-workspace-index-search]');
    const results = sessionDialog.querySelector('[data-workspace-index-results]');
    query.value = 'zzzzataraxiasmokeunmatchedzzzz';
    search.click();
    await wait(() => Boolean(results?.children.length));
    const workspaceSearch = Boolean(results.textContent) && !search.disabled;
    const indexStatus = sessionDialog.querySelector('[data-conversation-index-status]');
    const retryIndex = sessionDialog.querySelector('[data-conversation-index-retry]');
    await wait(() => retryIndex && !retryIndex.disabled && Boolean(indexStatus?.textContent));
    retryIndex.click();
    await wait(() => !retryIndex.disabled);
    const indexRecalculated = Boolean(indexStatus.textContent) &&
      (await window.ataraxia.ragSettings.getIndexStatus(projectName, sessionId))?.state === 'complete';
    const inherited = sessionDialog.querySelector('[data-rag-setting="reference_max_results"]').placeholder === '3';
    const semantic = sessionDialog.querySelector('[data-rag-setting="reference_semantic_required"]');
    const semanticInherited = semantic.value === '';
    semantic.value = 'false';
    await save(sessionDialog, 2);
    const saved = await window.ataraxia.ragSettings.get(projectName, sessionId);
    const resetDialog = await open('session');
    resetDialog.querySelectorAll('.project-agent-profile-actions button')[1].click();
    await wait(() => !resetDialog.isConnected);
    const reset = await window.ataraxia.ragSettings.get(projectName, sessionId);
    const cancelDialog = await open('project');
    cancelDialog.querySelectorAll('.project-agent-profile-actions button')[2].click();
    await wait(() => !cancelDialog.isConnected);
    return { inherited, semanticInherited, semanticSaved: saved.project?.reference_semantic_required === true
      && saved.session?.reference_semantic_required === false && saved.effective.reference_semantic_required === false
      && reset.effective.reference_semantic_required === true,
      indexRecalculated, workspaceRebuilt, workspaceSearch, projectSaved: saved.project?.reference_max_results === 3,
      sessionSaved: saved.session?.reference_max_results === 2 && saved.effective.reference_max_results === 2,
      sessionReset: reset.session === null && reset.effective.reference_max_results === 3,
      cancelClosed: !findDialog() };
  } finally {
    findDialog()?.close('cancelled');
    await window.ataraxia.ragSettings.setSession(projectName, sessionId, initial.session);
    await window.ataraxia.ragSettings.setProject(projectName, initial.project);
  }
}

export async function runRagSettingsSmoke(webContents, projectName, sessionId) {
  const result = await webContents.executeJavaScript(
    `(${inspectRagSettings.toString()})(${JSON.stringify(projectName)}, ${JSON.stringify(sessionId)})`, true);
  if (!Object.values(result).every((value) => value === true)) throw new Error('RAG settings smoke failed: ' + JSON.stringify(result));
  return result;
}
