import {
  expandQuickRequestTemplate, getQuickRequestVariables, mergeQuickRequestImports, parseOpenWebUiQuickRequests,
} from '../domain/quick-request.js';

export function createProjectApplication(projectStore, { hashText } = {}) {
  if (typeof projectStore?.listProjectNames !== 'function'
      || typeof projectStore?.createProject !== 'function'
      || typeof projectStore?.renameProject !== 'function'
      || typeof projectStore?.deleteProject !== 'function'
      || typeof projectStore?.getProjectSettings !== 'function'
      || typeof projectStore?.updateProjectSettings !== 'function'
      || typeof projectStore?.getProjectQuickRequests !== 'function'
      || typeof projectStore?.setProjectQuickRequests !== 'function') {
    throw new TypeError('Project application requires a project store.');
  }
  if (typeof hashText !== 'function') throw new TypeError('Project application requires a SHA-256 port.');

  return Object.freeze({
    listProjects: () => projectStore.listProjectNames(),
    async createProject(name) {
      const created = await projectStore.createProject(name);
      return { name: created.name };
    },
    async renameProject(oldName, newName) {
      const renamed = await projectStore.renameProject(oldName, newName);
      return { previousName: renamed.previousName, name: renamed.name };
    },
    async deleteProject(name) {
      const deleted = await projectStore.deleteProject(name);
      return { name: deleted.name };
    },
    getProjectSettings(name) {
      return projectStore.getProjectSettings(name);
    },
    setCoreWorkflowEnabled(name, enabled) {
      if (typeof enabled !== 'boolean') {
        throw Object.assign(new TypeError('Core workflow setting must be a boolean.'), { code: 'PROJECT_SETTINGS_INVALID' });
      }
      return projectStore.updateProjectSettings(name, { core_workflow_enabled: enabled });
    },
    setDefaultAgentProfile(name, profile) {
      if (typeof projectStore.setDefaultAgentProfile !== 'function') throw new TypeError('Project agent profile store is unavailable.');
      return projectStore.setDefaultAgentProfile(name, profile);
    },
    getQuickRequests(name) {
      return projectStore.getProjectQuickRequests(name);
    },
    setQuickRequests(name, templates) {
      return projectStore.setProjectQuickRequests(name, templates);
    },
    async previewOpenWebUiQuickRequestImport(name, jsonText) {
      const imported = parseOpenWebUiQuickRequests(jsonText, hashText);
      const existing = await projectStore.getProjectQuickRequests(name);
      const templates = mergeQuickRequestImports(existing, imported.templates);
      return {
        templates,
        imported_count: imported.templates.length,
        added_count: templates.length - existing.length,
        duplicate_count: imported.templates.length - (templates.length - existing.length),
      };
    },
    getQuickRequestVariables: getQuickRequestVariables,
    expandQuickRequest: expandQuickRequestTemplate,
  });
}
