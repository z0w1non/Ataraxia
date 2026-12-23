export function createWorkspaceFileOpener({ projectRoot, paths, fileSystem, shell }) {
  return async (sessionPath, item, action) => {
    const workspace = paths.resolveWorkspacePath(sessionPath);
    const target = paths.resolveWorkspaceFilePath(workspace, item.relative_path);
    if (!paths.isWithinDirectory(projectRoot, workspace) || !paths.isWithinDirectory(workspace, target)
        || item.relative_path.split('/').some(part => /[. ]$/u.test(part) || /^(?:con|prn|aux|nul|com\d|lpt\d)(?:\.|$)/iu.test(part))) {
      throw new Error('Invalid workspace path.');
    }
    const verify = async () => {
      let current = projectRoot;
      const parts = paths.pathApi.relative(projectRoot, target).split(paths.pathApi.sep);
      for (const part of ['', ...parts]) {
        current = paths.pathApi.join(current, part);
        const info = await fileSystem.inspectPath(current);
        if (!info || info.isSymbolicLink || (current === target
          ? !info.isFile || info.size !== item.byte_length : !info.isDirectory)) throw new Error('Unsafe workspace entry.');
      }
    };
    await verify();
    if (await fileSystem.hashFile(target) !== item.sha256) throw new Error('Workspace file changed.');
    await verify();
    if (action === 'reveal') shell.showItemInFolder(target);
    else if (action !== 'open' || await shell.openPath(target)) throw new Error('Cannot open workspace file.');
    return action;
  };
}
