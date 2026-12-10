import { validateKnowledgeNoteCatalog } from '../domain/knowledge-notes.js';

const emptyCatalog = () => ({ schema_version: 1, scan_depth: 1, recursive_scan_enabled: false,
  max_recursion_steps: 2, notes: [] });

export function createProjectKnowledgeNoteStore({ root, fileSystem, paths } = {}) {
  if (typeof root !== 'string' || !root || typeof fileSystem?.listDirectories !== 'function'
      || typeof fileSystem?.inspectPath !== 'function' || typeof fileSystem?.readJson !== 'function'
      || typeof fileSystem?.writeJsonAtomically !== 'function'
      || typeof paths?.resolveProjectPath !== 'function' || typeof paths?.resolveProjectKnowledgeNotesPath !== 'function'
      || typeof paths?.isWithinDirectory !== 'function') {
    throw new TypeError('Project knowledge note store requires filesystem and path ports.');
  }

  async function resolvePaths(projectName) {
    if (typeof projectName !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/u.test(projectName)) {
      throw Object.assign(new TypeError('Project name is invalid.'), { code: 'PROJECT_NAME_INVALID' });
    }
    const projects = await fileSystem.listDirectories(root);
    const entry = projects.find((candidate) => candidate.isDirectory && !candidate.isSymbolicLink
      && /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/u.test(candidate.name)
      && candidate.name.toLocaleLowerCase('en-US') === projectName.toLocaleLowerCase('en-US'));
    if (!entry) throw Object.assign(new Error('Project does not exist.'), { code: 'PROJECT_NOT_FOUND' });
    const projectPath = paths.resolveProjectPath(root, entry.name);
    const catalogPath = paths.resolveProjectKnowledgeNotesPath(root, entry.name);
    if (!paths.isWithinDirectory(root, projectPath) || !paths.isWithinDirectory(projectPath, catalogPath)) {
      throw Object.assign(new RangeError('Knowledge note path is outside its project.'), { code: 'UNSAFE_KNOWLEDGE_PATH' });
    }
    const projectInfo = await fileSystem.inspectPath(projectPath);
    if (!projectInfo?.isDirectory || projectInfo.isSymbolicLink) {
      throw Object.assign(new Error('Project path is not a regular directory.'), { code: 'UNSAFE_PROJECT_PATH' });
    }
    return { projectPath, catalogPath };
  }

  async function getCatalog(projectName) {
    const { catalogPath } = await resolvePaths(projectName);
    const info = await fileSystem.inspectPath(catalogPath);
    if (!info) return emptyCatalog();
    if (!info.isFile || info.isSymbolicLink || info.size > 1_048_576) {
      throw Object.assign(new Error('Knowledge note catalog is linked, oversized, or not a regular file.'), { code: 'KNOWLEDGE_CATALOG_INVALID' });
    }
    return validateKnowledgeNoteCatalog(await fileSystem.readJson(catalogPath));
  }

  async function saveCatalog(projectName, input) {
    const catalog = validateKnowledgeNoteCatalog(input);
    const { catalogPath } = await resolvePaths(projectName);
    const existing = await fileSystem.inspectPath(catalogPath);
    if (existing && (!existing.isFile || existing.isSymbolicLink)) {
      throw Object.assign(new Error('Knowledge note catalog is not a regular file.'), { code: 'UNSAFE_KNOWLEDGE_PATH' });
    }
    await fileSystem.writeJsonAtomically(catalogPath, catalog);
    return structuredClone(catalog);
  }

  return Object.freeze({ getCatalog, saveCatalog });
}
