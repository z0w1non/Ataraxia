import { updateStructuredStateValues } from './structured-state.js';

export function createStructuredStateReportSchema(schema, snapshot) {
  const result = structuredClone(schema);
  if (!snapshot?.definitions?.length) return result;
  result.properties.structured_state_changes = { type: 'string' };
  result.required = [...new Set([...result.required, 'structured_state_changes'])];
  return result;
}

export function readStructuredStateProposal(snapshot, json, runId) {
  if (!snapshot?.definitions?.length || json === undefined) return null;
  const invalid = () => Object.assign(new TypeError('Invalid structured state changes.'), { code: 'STRUCTURED_STATE_INVALID' });
  if (typeof json !== 'string' || json.length > 1_048_576) throw invalid();
  let changes;
  try { changes = JSON.parse(json); } catch { throw invalid(); }
  if (!changes || typeof changes !== 'object' || Array.isArray(changes)
      || Object.keys(changes).some((id) => !snapshot.definitions.some((definition) => definition.id === id))) throw invalid();
  if (!Object.keys(changes).length) return null;
  updateStructuredStateValues({ schema_version: 1, definitions: snapshot.definitions },
    { schema_version: 1, revision: snapshot.revision, selected_ids: snapshot.definitions.map(({ id }) => id),
      values: snapshot.values }, changes, snapshot.revision);
  return { project: snapshot.project, session: snapshot.session, revision: snapshot.revision,
    definitions: structuredClone(snapshot.definitions), changes, run_id: runId };
}
