import { expandRoleplayTags, resolveRoleplaySelection } from '../domain/roleplay.js';

export function createRoleplayApplication({ store, getSelection, setSelection, setWorkflowSelection }) {
  const resolve = async (project, session) => {
    const [selection, profiles] = await Promise.all([getSelection(project, session), store.list()]);
    // 削除されたプロフィールは未選択として扱う。
    const current = Object.fromEntries(['persona', 'character'].map((kind) => [kind,
      profiles.some((profile) => profile.kind === kind && profile.id === selection[kind]) ? selection[kind] : '']));
    return { selection: current, profiles: resolveRoleplaySelection(current, profiles) };
  };
  return Object.freeze({
    list: () => store.list(),
    save: (profile) => store.save(profile),
    remove: (kind, id) => store.remove(kind, id),
    icon: (kind, id) => store.icon(kind, id),
    iconSource: (kind, id) => store.iconSource(kind, id),
    getSession: resolve,
    async setSession(project, session, selection) {
      const profiles = await store.list();
      resolveRoleplaySelection(selection, profiles);
      return setSelection(project, session, { persona: selection.persona || '', character: selection.character || '' });
    },
    async setWorkflowSession(project, session, selection) {
      if (typeof setWorkflowSelection !== 'function') throw new TypeError('Workflow selection port is required.');
      resolveRoleplaySelection(selection, await store.list());
      return setWorkflowSelection(project, session, { persona: selection.persona || '', character: selection.character || '' });
    },
    async promptForSession(project, session) {
      const { profiles } = await resolve(project, session);
      if (!profiles.character && !profiles.persona) return null;
      return {
        persona: profiles.persona ? { name: profiles.persona.name,
          description: expandRoleplayTags(profiles.persona.description, profiles) } : null,
        character: profiles.character ? { name: profiles.character.name,
          description: expandRoleplayTags(profiles.character.description, profiles) } : null,
      };
    },
  });
}
