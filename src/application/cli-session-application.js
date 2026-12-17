const projectNamePattern = /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/;

export function createCliSessionApplication({ projectStore, sessionApplication } = {}) {
  if (typeof projectStore?.listProjectNames !== 'function'
      || typeof projectStore?.createProject !== 'function'
      || typeof projectStore?.removeEmptyProject !== 'function'
      || typeof sessionApplication?.createSession !== 'function') {
    throw new TypeError('CLI session application requires project and session applications.');
  }

  return Object.freeze({
    async createSession({ projectName, title } = {}) {
      if (typeof projectName !== 'string' || !projectNamePattern.test(projectName)) {
        throw Object.assign(new TypeError('CLI project name is invalid.'), { code: 'CLI_PROJECT_NAME_INVALID' });
      }
      if (typeof title !== 'string' || !title.trim() || title.trim().length > 256
          || /[\u0000-\u001f\u007f]/u.test(title.trim())) {
        throw Object.assign(new TypeError('CLI session title must contain 1 to 256 printable characters.'), {
          code: 'CLI_SESSION_TITLE_INVALID',
        });
      }
      const existingProjects = await projectStore.listProjectNames();
      const existingName = existingProjects.find((name) => name.toLowerCase() === projectName.toLowerCase());
      const selectedProjectName = existingName ?? projectName;
      if (!existingName) await projectStore.createProject(selectedProjectName);
      try {
        const session = await sessionApplication.createSession(selectedProjectName, title);
        return { projectName: selectedProjectName, session };
      } catch (error) {
        if (!existingName) {
          try { await projectStore.removeEmptyProject(selectedProjectName); }
          catch (cleanupError) {
            throw Object.assign(new AggregateError([error, cleanupError], 'Session creation and empty project cleanup failed.', { cause: error }),
              { code: 'CLI_PROJECT_CLEANUP_FAILED' });
          }
        }
        throw error;
      }
    },
  });
}
