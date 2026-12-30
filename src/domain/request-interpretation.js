import { assertJsonSchema } from './json-schema-validation.js';

const strings = { type: 'array', maxItems: 32, items: { type: 'string', minLength: 1, maxLength: 512 } };
const count = { type: 'integer', minimum: 0, maximum: 10000 };
export const requestInterpretationSchema = {
  type: 'object', additionalProperties: false,
  required: ['modes', 'generation_style'],
  properties: {
    modes: { type: 'array', minItems: 1, maxItems: 3, items: { type: 'string', enum: ['work', 'conversation', 'roleplay'] } },
    output_language: { type: 'string', minLength: 1, maxLength: 64 },
    pre_implementation: { type: 'boolean' },
    purposes: strings,
    generation_style: { type: 'string', enum: ['precise', 'balanced', 'expressive'] },
    answer_review: { type: 'string', enum: ['direct', 'individual'] },
    criteria: strings, evaluation_items: strings, failure_handling_items: strings, quote_evidence: { type: 'boolean' },
    answer_numbers: { type: 'array', maxItems: 5, items: { type: 'string', minLength: 1, maxLength: 64 } },
    disclose_unexecuted_tests: { type: 'boolean' }, allow_verbatim_response: { type: 'boolean' },
    artifact: { type: 'object', additionalProperties: false,
      required: ['headings', 'require_order', 'max_lines', 'bullet_labels', 'bullet_count', 'bullets_per_heading', 'actions', 'unknowns_heading', 'forbidden_paths'],
      properties: { headings: strings, require_order: { type: 'boolean' }, max_lines: count,
        bullet_labels: strings, bullet_count: count, bullets_per_heading: count,
        unknowns_heading: { type: 'string', maxLength: 512 }, forbidden_paths: strings,
        independent_headings: strings,
        scoped_labels: { type: 'array', maxItems: 32, items: { type: 'object', additionalProperties: false,
          required: ['start', 'end', 'labels'], properties: { start: count, end: count, labels: strings } } },
        forbidden_actions: { type: 'array', maxItems: 32, items: { type: 'object', additionalProperties: false,
          required: ['path', 'action'], properties: { path: { type: 'string', minLength: 1, maxLength: 512 },
            action: { type: 'string', enum: ['create', 'modify', 'delete', 'any'] } } } },
        actions: { type: 'array', maxItems: 32, items: { type: 'object', additionalProperties: false,
          required: ['path', 'action'], properties: { path: { type: 'string', minLength: 1, maxLength: 512 },
            action: { type: 'string', enum: ['create', 'modify', 'delete'] } } } } } },
  },
};


// 空の一覧を指す派生参照は成立しない。内容のある一覧との矛盾は検証へ残す。
export function normalizeCoreInterpretationReferences(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return value;
  let result = value;
  // 親一覧が省略されている場合は、モデルが記述した項目を失わずに親一覧へ復元する。
  if (!Object.hasOwn(value, 'evaluation_items') && Array.isArray(value.failure_handling_items)
      && value.failure_handling_items.length > 0 && value.failure_handling_items.length <= 32
      && value.failure_handling_items.every(item => typeof item === 'string' && item.length > 0 && item.length <= 512)) {
    result = { ...result, evaluation_items: [...new Set(value.failure_handling_items)] };
  }
  if (Array.isArray(value.evaluation_items) && value.evaluation_items.length === 0
      && Array.isArray(value.failure_handling_items) && value.failure_handling_items.length) {
    result = { ...result, failure_handling_items: [] };
  }
  const artifact = value.artifact;
  if (Array.isArray(artifact?.headings) && artifact.headings.length === 0) {
    const clearUnknowns = typeof artifact.unknowns_heading === 'string' && artifact.unknowns_heading !== '';
    const clearIndependent = Array.isArray(artifact.independent_headings) && artifact.independent_headings.length > 0;
    if (clearUnknowns || clearIndependent) result = { ...result, artifact: { ...artifact,
      ...(clearUnknowns ? { unknowns_heading: '' } : {}), ...(clearIndependent ? { independent_headings: [] } : {}) } };
  }
  return result;
}

// モデルの解釈は工程と成果物の記述にのみ使い、操作権限には使用しない。
export function validateRequestInterpretation(value) {
  assertJsonSchema(value, requestInterpretationSchema);
  value = { purposes: [], criteria: [], evaluation_items: [], failure_handling_items: [], quote_evidence: false, answer_numbers: [],
    disclose_unexecuted_tests: false, allow_verbatim_response: false, ...structuredClone(value),
    artifact: { headings: [], require_order: false, max_lines: 0, bullet_labels: [], bullet_count: 0,
      bullets_per_heading: 0, actions: [], unknowns_heading: '', independent_headings: [], forbidden_paths: [], ...value.artifact } };
  const referenceError = message => Object.assign(new TypeError(message), { code: 'WORKFLOW_INVALID' });
  if (value.failure_handling_items.some(item => !value.evaluation_items.includes(item))) {
    throw referenceError('failure_handling_items must contain only exact entries from evaluation_items. Copy matching entries exactly or remove unsupported references.');
  }
  if (value.artifact.independent_headings.some(heading => !value.artifact.headings.includes(heading))) {
    throw referenceError('artifact.independent_headings must contain only exact entries from artifact.headings. Copy matching headings exactly or remove unsupported references.');
  }
  if (value.artifact.unknowns_heading && !value.artifact.headings.includes(value.artifact.unknowns_heading)) {
    throw referenceError('artifact.unknowns_heading must be empty or exactly match an entry in artifact.headings.');
  }
  value.modes = [...new Set(value.modes)];
  value.artifact.actions = value.artifact.actions.filter((entry, index, all) => all.findIndex(other =>
    other.path.replaceAll('\\', '/') === entry.path.replaceAll('\\', '/') && other.action === entry.action) === index);
  if (new Set(value.artifact.actions.map(({ path }) => path.replaceAll('\\', '/'))).size !== value.artifact.actions.length
      || value.artifact.actions.some(({ path }) => /^(?:[A-Za-z]:|[\\/])|(?:^|[\\/])\.\.(?:[\\/]|$)|\0/u.test(path))) {
    throw Object.assign(new TypeError('Invalid request interpretation.'), { code: 'WORKFLOW_INVALID' });
  }
  return value;
}

export function artifactFromInterpretation(interpretation) {
  const artifact = interpretation?.artifact;
  return { headings: artifact?.headings ?? [], requireOrder: artifact?.require_order === true,
    maxLines: artifact?.max_lines ?? 0, bulletLabels: artifact?.bullet_labels ?? [],
    bulletCount: artifact?.bullet_count ?? 0, bulletsPerHeading: artifact?.bullets_per_heading ?? 0,
    paths: (artifact?.actions ?? []).map(({ path }) => path), pathActions: artifact?.actions ?? [],
    ...((artifact?.independent_headings?.length ?? 0) ? { independentHeadings: artifact.independent_headings } : {}) };
}
