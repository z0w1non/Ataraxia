import { defaultBackgroundView, resolveBackgroundSelection } from '../domain/background-viewport.js';

const field = 'background_selection';
const identity = value => typeof value === 'string' && value.length > 0 && value.length <= 256 && !/[\u0000-\u001f\u007f]/u.test(value);
const invalid = () => new TypeError('Invalid background scope.');
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const read = metadata => metadata?.[field] == null ? null : resolveBackgroundSelection(null, metadata[field], null).value;

export function createScopedBackgroundSelection({ getGlobal, saveGlobal, readProject, readSession, mutateProject, mutateSession, mutateWorkflowSession, list, readMedia, folderId }) {
  function check(context = {}) {
    if (!context || typeof context !== 'object' || (context.project !== undefined && !identity(context.project))
        || (context.session !== undefined && (!identity(context.session) || !context.project))) throw invalid();
    return context;
  }
  async function inspect(context = {}) {
    const { project, session } = check(context);
    const [p, s] = await Promise.all([project ? readProject(project) : null, session ? readSession(project, session) : null]);
    const global = { ...defaultBackgroundView(), ...getGlobal().view, image: getGlobal().image ?? '' };
    const projectValue = read(p), sessionValue = read(s);
    const effective = resolveBackgroundSelection(global, projectValue, sessionValue);
    const folders = getGlobal().folders;
    const images = await list(folders);
    const selected = images.some(item => item.id === effective.value.image) ? effective.value.image : '';
    let dataUrl = '', unavailable = false;
    if (selected) {
      try { dataUrl = await readMedia(selected, folders); } catch { unavailable = true; }
    } else unavailable = Boolean(effective.value.image);
    return { images, selected, dataUrl, unavailable, effective, scopes: { global, project: projectValue, session: sessionValue },
      folders: folders.map(path => ({ id: folderId(path), name: path })) };
  }
  async function set({ context = {}, scope, expected, value } = {}, workflow = false) {
    const { project, session } = check(context);
    if (!['global', 'project', 'session'].includes(scope) || (scope !== 'global' && !project) || (scope === 'session' && !session)
        || (scope === 'global' && value === null)) throw invalid();
    const next = value === null ? null : resolveBackgroundSelection(null, value, null).value;
    if (next && Object.keys(next).some(key => !['image', 'x', 'y', 'scale', 'playing', 'autoSelect'].includes(key))) throw invalid();
    if (next?.image) {
      if (!(await list(getGlobal().folders)).some(item => item.id === next.image)) throw invalid();
      await readMedia(next.image, getGlobal().folders);
    }
    const stale = () => Object.assign(new Error('Background selection changed.'), { code: 'BACKGROUND_SELECTION_STALE' });
    if (scope === 'global') {
      const global = { ...defaultBackgroundView(), ...getGlobal().view, image: getGlobal().image ?? '' };
      if (!same(global, expected)) throw stale();
      await saveGlobal(next);
    } else {
      const update = metadata => {
        if (!same(read(metadata), expected)) throw stale();
        const result = structuredClone(metadata);
        if (next === null) delete result[field]; else result[field] = structuredClone(next);
        return result;
      };
      if (scope === 'project') await mutateProject(project, update);
      else if (workflow) {
        if (typeof mutateWorkflowSession !== 'function') throw invalid();
        await mutateWorkflowSession(project, session, update);
      } else await mutateSession(project, session, update);
    }
    return inspect(context);
  }
  return Object.freeze({ getScoped: inspect, setScoped: input => set(input), setWorkflowScoped: input => set(input, true) });
}
