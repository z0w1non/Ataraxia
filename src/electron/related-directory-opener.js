import { getModelDirectoryKind } from '../domain/koboldcpp-model-directories.js';
import { resolveKoboldCppRuntimePaths } from '../composition/koboldcpp-runtime-paths.js';

export function createRelatedDirectoryOpener({ pathApi, repositoryRoot, configurationRoot, getConfig,
  getModelSettings, getModelStorageDirectory, folderId, listProjects, listSessions, paths, projectRoot, inspectPath, openPath }) {
  return async function openRelatedDirectory(target) {
    if (!target || typeof target !== 'object' || Array.isArray(target)) throw new TypeError('Invalid directory target.');
    const allowed = { resources: ['kind'], 'model-storage': ['kind'], koboldcpp: ['kind'], model: ['kind', 'modelKind', 'index', 'directory'],
      'media-model': ['kind', 'index', 'directory'], background: ['kind', 'id'], project: ['kind', 'projectName'], session: ['kind', 'projectName', 'sessionId'] };
    if (!Object.hasOwn(allowed, target.kind) || Object.keys(target).some(key => !allowed[target.kind].includes(key))) {
      throw new TypeError('Invalid directory target.');
    }
    const config = getConfig();
    let directory;
    if (target.kind === 'resources') {
      const user = /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/u.test(config.resources_user ?? '') ? config.resources_user : 'default-user';
      directory = typeof config.resources_root === 'string' && config.resources_root.trim()
        ? pathApi.resolve(repositoryRoot, config.resources_root) : pathApi.join(repositoryRoot, 'data', user);
    } else if (target.kind === 'model-storage') {
      directory = getModelStorageDirectory?.();
    } else if (target.kind === 'koboldcpp') {
      directory = resolveKoboldCppRuntimePaths({ configurationRoot, settings: config.koboldcpp,
        assetName: 'koboldcpp.exe', pathApi }).installDirectory;
    } else if (target.kind === 'model') {
      const key = getModelDirectoryKind(target.modelKind).directories;
      if (!Number.isSafeInteger(target.index) || target.index < 0) throw new TypeError('Invalid directory index.');
      directory = getModelSettings()[key]?.[target.index];
      if (typeof target.directory !== 'string' || directory !== target.directory) throw new Error('Directory selection changed.');
    } else if (target.kind === 'media-model') {
      if (!Number.isSafeInteger(target.index) || target.index < -1) throw new TypeError('Invalid directory index.');
      directory = target.index === -1 ? getModelStorageDirectory?.() : config.media_model_search_directories?.[target.index];
      if (typeof target.directory !== 'string' || directory !== target.directory) throw new Error('Directory selection changed.');
    } else if (target.kind === 'background') {
      directory = (config.gui?.background_folders ?? []).find(path => folderId(path) === target.id);
    } else {
      if (typeof target.projectName !== 'string' || !(await listProjects()).includes(target.projectName)) {
        throw new TypeError('Unknown project.');
      }
      const project = paths.resolveProjectPath(projectRoot, target.projectName);
      if (!paths.isWithinDirectory(projectRoot, project)) throw new TypeError('Invalid project path.');
      directory = project;
      if (target.kind === 'session') {
        if (typeof target.sessionId !== 'string' || !(await listSessions(target.projectName)).some(s => s.id === target.sessionId)) {
          throw new TypeError('Unknown session.');
        }
        directory = paths.resolveSessionPath(paths.resolveSessionRoot(project), target.sessionId);
        if (!paths.isWithinDirectory(project, directory)) throw new TypeError('Invalid session path.');
      }
    }
    if (typeof directory !== 'string' || !pathApi.isAbsolute(directory)) throw new Error('Directory is unavailable.');
    if (target.kind === 'project' || target.kind === 'session') {
      let current = projectRoot;
      const parts = pathApi.relative(projectRoot, directory).split(pathApi.sep);
      for (const part of ['', ...parts]) {
        current = pathApi.join(current, part);
        const entry = await inspectPath(current);
        if (!entry?.isDirectory || entry.isSymbolicLink || entry.isReparsePoint) throw new Error('Unsafe project directory.');
      }
    }
    const info = await inspectPath(directory);
    if (!info?.isDirectory || info.isSymbolicLink || info.isReparsePoint) throw new Error('Directory is unavailable.');
    const error = await openPath(directory);
    if (error) throw new Error('Cannot open directory.');
    return { status: 'opened' };
  };
}
