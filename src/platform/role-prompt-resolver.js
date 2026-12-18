const roleIdPattern = /^[A-Za-z][A-Za-z0-9_-]{0,63}$/;
const maximumPromptBytes = 1_048_576;
const promptFields = ['content', 'description', 'prompt', 'text'];

// 設定は実行中にも更新されるため、各ロールの解決時点でルートを選ぶ。
export function createConfiguredRolePromptResolver({ getConfiguration, repositoryRoot, userDataRoot, pathApi, fileSystem, paths } = {}) {
  if (typeof getConfiguration !== 'function' || !pathApi || !repositoryRoot || !userDataRoot) {
    throw new TypeError('Configured role prompt resolver requires configuration and root paths.');
  }
  return (role) => {
    const config = getConfiguration();
    const user = typeof config?.resources_user === 'string' && /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/u.test(config.resources_user)
      ? config.resources_user : 'default-user';
    const base = typeof config?.resources_root === 'string' && config.resources_root.trim()
      ? pathApi.resolve(repositoryRoot, config.resources_root) : pathApi.join(repositoryRoot, 'data', user);
    return createRolePromptResolver({ defaultRoot: pathApi.join(base, 'sysprompt'),
      userRoot: pathApi.join(userDataRoot, 'data', user, 'sysprompt'), fileSystem, paths })(role);
  };
}

export function createRolePromptResolver({ defaultRoot, userRoot = '', fileSystem, paths } = {}) {
  if (typeof defaultRoot !== 'string' || !defaultRoot
      || typeof fileSystem?.readUtf8Text !== 'function'
      || typeof paths?.resolveRolePromptPath !== 'function'
      || typeof paths?.isWithinDirectory !== 'function') {
    throw new TypeError('Role prompt resolver requires prompt roots, filesystem, and path ports.');
  }

  return async function resolveSystemPrompt(role) {
    if (!role || typeof role !== 'object' || !roleIdPattern.test(role.id ?? '')
        || typeof role.purpose !== 'string') {
      throw new TypeError('A valid role definition is required to resolve its system prompt.');
    }
    let name = typeof role.system_prompt === 'string' ? role.system_prompt : '';
    if (name.startsWith('agent_')) name = name.slice(6);
    if (name) {
      if (name.length > 128 || /[\\/:\x00-\x1f\x7f]/.test(name) || name === '.' || name === '..') {
        throw new TypeError('Role prompt must be a safe file name.');
      }
      const fileName = /\.[A-Za-z0-9]{1,12}$/.test(name) ? name : `${name}.json`;
      const roots = [...new Set([userRoot, defaultRoot].filter(Boolean))];
      for (const root of roots) {
        const promptPath = paths.resolveRolePromptPath(root, fileName);
        if (!paths.isWithinDirectory(root, promptPath)) {
          throw Object.assign(new RangeError('Role prompt path is outside its configured root.'), { code: 'UNSAFE_PROMPT_PATH' });
        }
        let text;
        try {
          text = await fileSystem.readUtf8Text(promptPath, maximumPromptBytes);
        } catch (error) {
          if (error?.code === 'ENOENT') continue;
          throw error;
        }
        if (typeof text !== 'string') throw new TypeError('Role prompt adapter returned non-text data.');
        let prompt = text.trim();
        if (/\.json$/i.test(fileName)) {
          let parsed;
          try { parsed = JSON.parse(prompt.replace(/^\uFEFF/, '')); }
          catch { throw new TypeError(`Role prompt JSON is invalid for role '${role.id}'.`); }
          prompt = '';
          for (const field of promptFields) {
            if (typeof parsed?.[field] === 'string' && parsed[field].trim()) {
              prompt = parsed[field].trim();
              break;
            }
          }
          if (!prompt) throw new TypeError(`Role prompt content is missing for role '${role.id}'.`);
        }
        if (prompt) return prompt;
      }
    }
    return role.purpose;
  };
}
