import { createStructuredState, inspectStructuredStateCompatibility, selectStructuredStates,
  updateStructuredStateValues, validateStructuredStateCatalog } from '../domain/structured-state.js';

const conflict = () => Object.assign(new Error('Structured state has changed.'), { code: 'STRUCTURED_STATE_STALE' });
const invalid = () => Object.assign(new TypeError('Invalid structured state proposal.'), { code: 'STRUCTURED_STATE_INVALID' });
const equal = (a, b) => JSON.stringify(a) === JSON.stringify(b);

export function createStructuredStateApplication({ loadCatalog, saveCatalog, getSession, mutateSession } = {}) {
  if (![loadCatalog, saveCatalog, getSession, mutateSession].every((port) => typeof port === 'function')) {
    throw new TypeError('Structured state application requires catalog and session ports.');
  }
  let catalogQueue = Promise.resolve();
  function withCatalogQueue(work) {
    const operation = catalogQueue.then(work);
    catalogQueue = operation.catch(() => undefined);
    return operation;
  }
  const catalog = async () => validateStructuredStateCatalog(await loadCatalog() ?? { schema_version: 1, definitions: [] });
  const session = async (project, id) => await getSession(project, id) ?? createStructuredState();
  async function get(project, id) {
    const [definitions, state] = await Promise.all([catalog(), session(project, id)]);
    return { catalog: definitions, state, incompatible: inspectStructuredStateCompatibility(definitions, state) };
  }
  async function forWorkflow(project, id) {
    const { catalog: definitions, state, incompatible } = await get(project, id);
    const selected = definitions.definitions.filter((entry) => state.selected_ids.includes(entry.id));
    if (selected.some((entry) => incompatible.includes(entry.id))) throw conflict();
    return { project, session: id, revision: state.revision, definitions: selected,
      values: Object.fromEntries(selected.map(({ id: key }) => [key, structuredClone(state.values[key])])) };
  }
  async function mutate(project, id, operation, workflow = false) {
    return mutateSession(project, id, (current, receipt) => operation(current ?? createStructuredState(), receipt), { workflow });
  }
  return Object.freeze({
    catalog, get, forWorkflow,
    async saveCatalog(candidate, expected) {
      return withCatalogQueue(async () => {
        const current = await catalog();
        if (!equal(current, expected)) throw conflict();
        const validated = validateStructuredStateCatalog(candidate);
        await saveCatalog(validated);
        return validated;
      });
    },
    async select(project, id, ids, revision) {
      return withCatalogQueue(async () => {
      const definitions = await catalog();
      return mutate(project, id, (state, receipt) => ({ state: selectStructuredStates(definitions, state, ids, revision), receipt }));
      });
    },
    async edit(project, id, changes, revision) {
      return withCatalogQueue(async () => {
      const definitions = await catalog();
      return mutate(project, id, (state, receipt) => ({ state: updateStructuredStateValues(definitions, state, changes, revision), receipt }));
      });
    },
    async configure(project, id, ids, changes, revision) {
      return withCatalogQueue(async () => {
      const definitions = await catalog();
      return mutate(project, id, (state, receipt) => {
        const selected = selectStructuredStates(definitions, state, ids, revision);
        if (!changes || typeof changes !== 'object' || Array.isArray(changes)) throw invalid();
        return { state: Object.keys(changes).length
          ? updateStructuredStateValues(definitions, selected, changes, selected.revision) : selected, receipt };
      });
      });
    },
    async applyWorkflow(project, id, proposal) {
      if (!proposal || proposal.project !== project || proposal.session !== id
          || typeof proposal.run_id !== 'string' || !/^[A-Za-z0-9_.:-]{1,160}$/u.test(proposal.run_id)) throw invalid();
      return withCatalogQueue(async () => {
      const definitions = await catalog();
      return mutate(project, id, (state, receipt) => {
        if (receipt === proposal.run_id || state.revision !== proposal.revision) throw conflict();
        const selected = definitions.definitions.filter((entry) => state.selected_ids.includes(entry.id));
        if (!equal(selected, proposal.definitions)) throw conflict();
        return { state: updateStructuredStateValues(definitions, state, proposal.changes, proposal.revision), receipt: proposal.run_id };
      }, true);
      });
    },
  });
}
