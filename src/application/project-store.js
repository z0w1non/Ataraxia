import { validateQuickRequestTemplates } from '../domain/quick-request.js';
import { validatePromptComponents } from '../domain/prompt-components.js';
import { validateResponseRefinementTemplates } from '../domain/response-refinement-templates.js';
import { validateAgentProfile } from '../domain/agent-profile.js';
import { LEGACY_PROJECT_MIGRATION_MARKER } from '../domain/legacy-project-migration.js';

const projectNamePattern = /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/;

export function validateProjectName(name) {
  if (typeof name !== 'string' || !projectNamePattern.test(name)) {
    throw new TypeError('Invalid project name.');
  }
  return name;
}

export function createProjectStore({ root, fileSystem, paths, acquireProjectMutationLock }) {
  if (typeof root !== 'string' || !root || typeof fileSystem?.listDirectories !== 'function'
      || typeof fileSystem?.createDirectory !== 'function'
      || typeof fileSystem?.ensureDirectory !== 'function'
      || typeof fileSystem?.renameProjectDirectory !== 'function'
      || typeof fileSystem?.removeProjectDirectory !== 'function'
      || typeof fileSystem?.readJson !== 'function'
      || typeof fileSystem?.writeJsonAtomically !== 'function'
      || typeof paths?.resolveProjectPath !== 'function'
      || typeof paths?.resolveProjectMigrationMarkerPath !== 'function'
      || typeof paths?.resolveProjectSettingsPath !== 'function'
      || typeof paths?.isWithinDirectory !== 'function'
      || typeof acquireProjectMutationLock !== 'function') {
    throw new TypeError('Project store requires root, filesystem, and path adapters.');
  }
  let mutationQueue = Promise.resolve();

  function enqueueMutation(operation, prepare = async () => {}) {
    const result = mutationQueue.then(async () => {
      await prepare();
      const release = await acquireProjectMutationLock();
      if (typeof release !== 'function') throw new TypeError('Project mutation lock did not return a release function.');
      let failure;
      try { return await operation(); }
      catch (error) { failure = error; throw error; }
      finally {
        try { await release(); }
        catch (error) {
          if (failure) throw new AggregateError([failure, error], 'Project mutation and lock release failed.');
          throw error;
        }
      }
    });
    mutationQueue = result.catch(() => undefined);
    return result;
  }

  function resolveProjectPath(name) {
    validateProjectName(name);
    const resolved = paths.resolveProjectPath(root, name);
    if (!paths.isWithinDirectory(root, resolved)) {
      throw new RangeError('Project path is outside the projects directory.');
    }
    return resolved;
  }

  async function listProjectNames() {
    const entries = await fileSystem.listDirectories(root);
    const visibleNames = [];
    for (const entry of entries) {
      if (!entry.isDirectory || entry.isSymbolicLink || !projectNamePattern.test(entry.name)) continue;
      if (typeof fileSystem.inspectPath === 'function') {
            const markerPath = paths.resolveProjectMigrationMarkerPath(resolveProjectPath(entry.name), LEGACY_PROJECT_MIGRATION_MARKER);
        if (await fileSystem.inspectPath(markerPath) !== null) continue;
      }
      visibleNames.push(entry.name);
    }
    return visibleNames
      .sort((left, right) => {
        const foldedLeft = left.toLowerCase();
        const foldedRight = right.toLowerCase();
        if (foldedLeft !== foldedRight) return foldedLeft < foldedRight ? -1 : 1;
        return left < right ? -1 : left > right ? 1 : 0;
      });
  }

  async function createProjectExclusive(name) {
    const projectPath = resolveProjectPath(name);
    const existingNames = await listProjectNames();
    if (existingNames.some((existing) => existing.toLowerCase() === name.toLowerCase())) {
      throw Object.assign(new Error('Project already exists.'), { code: 'PROJECT_EXISTS' });
    }
    await fileSystem.createDirectory(projectPath);
    return { name, path: projectPath };
  }

  function createProject(name) {
    return enqueueMutation(() => createProjectExclusive(name), async () => {
      resolveProjectPath(name);
      await fileSystem.ensureDirectory(root);
    });
  }

  async function findExistingProjectName(name) {
    validateProjectName(name);
    const existingName = (await listProjectNames())
      .find((candidate) => candidate.toLowerCase() === name.toLowerCase());
    if (!existingName) {
      throw Object.assign(new Error('Project does not exist.'), { code: 'PROJECT_NOT_FOUND' });
    }
    return existingName;
  }

  function validateProjectSettings(settings) {
    if (settings === null || typeof settings !== 'object' || Array.isArray(settings)) {
      throw Object.assign(new TypeError('Project settings must be a JSON object.'), { code: 'PROJECT_SETTINGS_INVALID' });
    }
    return settings;
  }

  async function readProjectSettings(projectName) {
    const existingName = await findExistingProjectName(projectName);
    const projectPath = resolveProjectPath(existingName);
    const settingsPath = paths.resolveProjectSettingsPath(root, existingName);
    if (!paths.isWithinDirectory(projectPath, settingsPath)) {
      throw new RangeError('Project settings path is outside the projects directory.');
    }
    let settings;
    try {
      settings = validateProjectSettings(await fileSystem.readJson(settingsPath));
    } catch (error) {
      if (error?.code === 'ENOENT') return {};
      throw error;
    }
    const projectSettings = { ...settings };
    delete projectSettings.core_workflow_enabled;
    return projectSettings;
  }

  async function getPromptVersionMetadata(projectName) {
    const existingName = await findExistingProjectName(projectName);
    const projectPath = resolveProjectPath(existingName);
    const settingsPath = paths.resolveProjectSettingsPath(root, existingName);
    if (!paths.isWithinDirectory(projectPath, settingsPath)) throw new RangeError('Project settings path is outside the project directory.');
    try { return await fileSystem.readJson(settingsPath); }
    catch (error) {
      if (error?.code === 'ENOENT') return { schema_version: 1, artifact_type: 'project' };
      throw error;
    }
  }

  function mutatePromptVersionMetadata(projectName, mutate) {
    if (typeof mutate !== 'function') throw new TypeError('Prompt version mutation must be a function.');
    return enqueueMutation(async () => {
      const current = await getPromptVersionMetadata(projectName);
      const updated = await mutate(structuredClone(current));
      if (!updated || typeof updated !== 'object' || Array.isArray(updated)) throw new TypeError('Prompt version metadata mutation returned an invalid object.');
      const existingName = await findExistingProjectName(projectName);
      const projectPath = resolveProjectPath(existingName);
      const settingsPath = paths.resolveProjectSettingsPath(root, existingName);
      if (!paths.isWithinDirectory(projectPath, settingsPath)) throw new RangeError('Project settings path is outside the project directory.');
      await fileSystem.writeJsonAtomically(settingsPath, updated);
      return structuredClone(updated);
    });
  }

  function setDefaultAgentProfile(projectName, profile) {
    if (profile !== null && profile !== undefined) validateAgentProfile(profile);
    return enqueueMutation(async () => {
      const current = await readProjectSettings(projectName);
      const patch = profile == null ? { default_agent_profile_id: '', default_agent_profile_snapshot: null }
        : { default_agent_profile_id: profile.id, default_agent_profile_snapshot: validateAgentProfile(profile) };
      const updated = validateProjectSettings({ ...current, ...patch });
      const existingName = await findExistingProjectName(projectName);
      const projectPath = resolveProjectPath(existingName);
      const settingsPath = paths.resolveProjectSettingsPath(root, existingName);
      if (!paths.isWithinDirectory(projectPath, settingsPath)) throw new RangeError('Project settings path is outside the projects directory.');
      await fileSystem.writeJsonAtomically(settingsPath, updated);
      return { default_agent_profile_id: updated.default_agent_profile_id, default_agent_profile_snapshot: updated.default_agent_profile_snapshot };
    });
  }

  function setProjectRagSettings(projectName, ragSettings) {
    return enqueueMutation(async () => {
      const current = await readProjectSettings(projectName);
      const updated = { ...current };
      if (ragSettings == null) delete updated.rag_settings;
      else updated.rag_settings = structuredClone(ragSettings);
      const name = await findExistingProjectName(projectName);
      const target = paths.resolveProjectSettingsPath(root, name);
      if (!paths.isWithinDirectory(resolveProjectPath(name), target)) throw new RangeError('Project settings path is outside the project directory.');
      await fileSystem.writeJsonAtomically(target, updated);
    });
  }

  async function getProjectQuickRequests(projectName) {
    const settings = await readProjectSettings(projectName);
    try { return validateQuickRequestTemplates(Object.hasOwn(settings, 'quick_requests') ? settings.quick_requests : []); }
    catch (cause) {
      throw Object.assign(new TypeError('Project quick request catalog is invalid.'), {
        code: 'PROJECT_QUICK_REQUESTS_INVALID', cause,
      });
    }
  }

  async function getProjectResponseRefinements(projectName) {
    const settings = await readProjectSettings(projectName);
    return validateResponseRefinementTemplates(Object.hasOwn(settings, 'response_refinements') ? settings.response_refinements : []);
  }

  function setProjectResponseRefinements(projectName, templates) {
    const validated = validateResponseRefinementTemplates(templates);
    return enqueueMutation(async () => {
      const current = await readProjectSettings(projectName);
      const existingName = await findExistingProjectName(projectName);
      const projectPath = resolveProjectPath(existingName);
      const settingsPath = paths.resolveProjectSettingsPath(root, existingName);
      if (!paths.isWithinDirectory(projectPath, settingsPath)) throw new RangeError('Project settings path is outside the project directory.');
      await fileSystem.writeJsonAtomically(settingsPath, { ...current, response_refinements: validated });
      return validated;
    });
  }

  function setProjectQuickRequests(projectName, templates) {
    const validated = validateQuickRequestTemplates(templates);
    return enqueueMutation(async () => {
      const current = await readProjectSettings(projectName);
      const updated = { ...current, quick_requests: validated };
      const existingName = await findExistingProjectName(projectName);
      const projectPath = resolveProjectPath(existingName);
      const settingsPath = paths.resolveProjectSettingsPath(root, existingName);
      if (!paths.isWithinDirectory(projectPath, settingsPath)) {
        throw new RangeError('Project settings path is outside the project directory.');
      }
      await fileSystem.writeJsonAtomically(settingsPath, updated);
      return validated;
    });
  }

  async function getProjectPromptComponents(projectName) {
    const settings = await readProjectSettings(projectName);
    if (!Object.hasOwn(settings, 'prompt_components')) return [];
    if (!Array.isArray(settings.prompt_components)) {
      throw Object.assign(new TypeError('Project prompt components are invalid.'), { code: 'PROJECT_PROMPT_COMPONENTS_INVALID' });
    }
    return structuredClone(settings.prompt_components);
  }

  function setProjectPromptComponents(projectName, components, availableRoleIds) {
    const validated = validatePromptComponents(components, availableRoleIds);
    return enqueueMutation(async () => {
      const current = await readProjectSettings(projectName);
      const updated = { ...current, prompt_components: validated };
      const existingName = await findExistingProjectName(projectName);
      const projectPath = resolveProjectPath(existingName);
      const settingsPath = paths.resolveProjectSettingsPath(root, existingName);
      if (!paths.isWithinDirectory(projectPath, settingsPath)) {
        throw Object.assign(new RangeError('Project settings path is outside the project directory.'), { code: 'UNSAFE_PROJECT_PATH' });
      }
      await fileSystem.writeJsonAtomically(settingsPath, updated);
      return { component_count: validated.length };
    });
  }

  function setProjectPromptCatalog(projectName, catalog, availableRoleIds) {
    const prompt_components = validatePromptComponents(catalog?.prompt_components, availableRoleIds);
    const quick_requests = validateQuickRequestTemplates(catalog?.quick_requests);
    const response_refinements = validateResponseRefinementTemplates(catalog?.response_refinements);
    return enqueueMutation(async () => {
      const current = await readProjectSettings(projectName);
      const updated = { ...current, prompt_components, quick_requests, response_refinements };
      const existingName = await findExistingProjectName(projectName);
      const projectPath = resolveProjectPath(existingName);
      const settingsPath = paths.resolveProjectSettingsPath(root, existingName);
      if (!paths.isWithinDirectory(projectPath, settingsPath)) throw new RangeError('Project settings path is outside the project directory.');
      await fileSystem.writeJsonAtomically(settingsPath, updated);
      return { prompt_component_count: prompt_components.length, quick_request_count: quick_requests.length,
        response_refinement_count: response_refinements.length };
    });
  }

  async function renameProjectExclusive(oldName, newName) {
    validateProjectName(newName);
    const existingOldName = await findExistingProjectName(oldName);
    const existingNames = await listProjectNames();
    if (existingNames.some((candidate) => candidate.toLowerCase() === newName.toLowerCase())) {
      throw Object.assign(new Error('Project already exists.'), { code: 'PROJECT_EXISTS' });
    }
    const sourcePath = resolveProjectPath(existingOldName);
    const targetPath = resolveProjectPath(newName);
    await fileSystem.renameProjectDirectory(root, sourcePath, targetPath);
    return { previousName: existingOldName, name: newName, path: targetPath };
  }

  function renameProject(oldName, newName) {
    return enqueueMutation(() => renameProjectExclusive(oldName, newName));
  }

  function deleteProject(projectName) {
    return enqueueMutation(async () => {
      const existingName = await findExistingProjectName(projectName);
      const projectPath = resolveProjectPath(existingName);
      await fileSystem.removeProjectDirectory(root, projectPath);
      return { name: existingName };
    });
  }

  function removeEmptyProject(projectName) {
    return enqueueMutation(async () => {
      if (typeof fileSystem.removeEmptyProjectDirectory !== 'function') {
        throw new TypeError('Empty project cleanup is unavailable.');
      }
      const existingName = await findExistingProjectName(projectName);
      await fileSystem.removeEmptyProjectDirectory(root, resolveProjectPath(existingName));
    });
  }

  return Object.freeze({
    listProjectNames,
    createProject,
    renameProject,
    deleteProject,
    removeEmptyProject,
    getProjectSettings: readProjectSettings,
    setProjectRagSettings,
    getProjectQuickRequests,
    setProjectQuickRequests,
    getProjectResponseRefinements,
    setProjectResponseRefinements,
    getPromptComponents: getProjectPromptComponents,
    setPromptComponents: setProjectPromptComponents,
    setPromptCatalog: setProjectPromptCatalog,
    getPromptVersionMetadata,
    mutatePromptVersionMetadata,
    setDefaultAgentProfile,
  });
}
