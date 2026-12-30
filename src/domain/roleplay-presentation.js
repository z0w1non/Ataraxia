import { assertJsonSchema } from './json-schema-validation.js';

export function matchesRoleplayOrder(kinds, order) {
  if (!Array.isArray(kinds) || !kinds.length || kinds.some(kind => !['dialogue', 'narration'].includes(kind))) return false;
  if (!order || order.mode === 'free') return true;
  const expected = order.kinds;
  if (!Array.isArray(expected) || expected.some(kind => !['dialogue', 'narration'].includes(kind))) return false;
  if (order.mode === 'first') return expected.length === 1 && kinds[0] === expected[0];
  if (order.mode === 'last') return expected.length === 1 && kinds.at(-1) === expected[0];
  if (order.mode === 'ends') return expected.length === 2 && kinds[0] === expected[0] && kinds.at(-1) === expected[1];
  const actual = order.mode === 'grouped' ? kinds.filter((kind, index) => index === 0 || kind !== kinds[index - 1]) : kinds;
  return ['grouped', 'exact'].includes(order.mode) && actual.length === expected.length
    && actual.every((kind, index) => kind === expected[index]);
}

export const roleplayFormatSchema = { type: 'object', additionalProperties: false,
  required: ['dialogue_template', 'narration_template', 'separator', 'voice', 'dialogue_policy', 'narration_policy'],
  properties: { dialogue_template: { type: 'string', maxLength: 70 }, narration_template: { type: 'string', maxLength: 70 },
    separator: { type: 'string', maxLength: 16 }, voice: { type: 'string', maxLength: 512 },
    dialogue_policy: { type: 'string', enum: ['required', 'optional', 'forbidden'] },
    narration_policy: { type: 'string', enum: ['required', 'optional', 'forbidden'] } } };

const formatPartsSchema = { type: 'object', additionalProperties: false,
  required: ['dialogue_prefix', 'dialogue_suffix', 'narration_prefix', 'narration_suffix', 'separator', 'voice', 'dialogue_policy', 'narration_policy', 'order'],
  properties: { dialogue_prefix: { type: 'string', maxLength: 32 }, dialogue_suffix: { type: 'string', maxLength: 32 },
    narration_prefix: { type: 'string', maxLength: 32 }, narration_suffix: { type: 'string', maxLength: 32 },
    separator: roleplayFormatSchema.properties.separator, voice: roleplayFormatSchema.properties.voice,
    dialogue_policy: roleplayFormatSchema.properties.dialogue_policy, narration_policy: roleplayFormatSchema.properties.narration_policy,
    order: { type: 'object', additionalProperties: false, required: ['mode', 'kinds'], properties: {
      mode: { type: 'string', enum: ['free', 'first', 'last', 'ends', 'grouped', 'exact'] },
      kinds: { type: 'array', maxItems: 16, items: { type: 'string', enum: ['dialogue', 'narration'] } },
    } } } };

const sourceSchema = { type: 'object', additionalProperties: false, required: ['scope', 'quote'], properties: {
  scope: { type: 'string', enum: ['current', 'project', 'session', 'none'] }, quote: { type: 'string', maxLength: 512 },
} };
const markingSchema = { type: 'object', additionalProperties: false, required: ['mode', 'scope', 'quote'], properties: {
  mode: { type: 'string', enum: ['literal', 'conventional', 'plain', 'unspecified'] }, ...sourceSchema.properties,
} };
const evidenceSchema = { type: 'object', additionalProperties: false, required: ['dialogue', 'narration', 'order'],
  properties: { dialogue: markingSchema, narration: markingSchema, order: sourceSchema } };

const settingsSchema = { type: 'object', additionalProperties: false, required: ['separator', 'voice', 'dialogue_policy', 'narration_policy'],
  properties: Object.fromEntries(['separator', 'voice', 'dialogue_policy', 'narration_policy'].map(key => [key, formatPartsSchema.properties[key]])) };
const markingDecisionSchema = { type: 'object', additionalProperties: false, required: ['mode', 'scope', 'quote', 'prefix', 'suffix'],
  properties: { ...markingSchema.properties, prefix: { type: 'string', maxLength: 32 }, suffix: { type: 'string', maxLength: 32 } } };
const orderDecisionSchema = { type: 'object', additionalProperties: false, required: ['mode', 'kinds', 'scope', 'quote'],
  properties: { ...formatPartsSchema.properties.order.properties, ...sourceSchema.properties } };

export function createRoleplayFormatSources({ current = '', conditions = [] }) {
  const sources = [];
  for (const { scope, text } of [{ scope: 'current', text: current }, ...conditions]) {
    if (typeof text !== 'string' || !text.trim()) continue;
    let pieces = [...new Intl.Segmenter(undefined, { granularity: 'sentence' }).segment(text)].map(part => part.segment);
    // 長い条件も欠落させず、各入力の後半をまとめて候補数を抑える。
    if (pieces.length > 32) pieces = [...pieces.slice(0, 31), pieces.slice(31).join('')];
    for (const piece of pieces) if (piece.trim()) sources.push({ id: 'P' + (sources.length + 1), scope, text: piece });
  }
  if (sources.length > 128) throw Object.assign(new RangeError('Too many presentation scopes.'), { code: 'ROLEPLAY_FORMAT_INVALID' });
  return sources;
}

export function createRoleplayFormatSourceRole(kind, sources) {
  if (!['dialogue', 'narration', 'order'].includes(kind)) throw new TypeError('Invalid presentation part.');
  const role = createRoleplayFormatPartRole(kind, sources);
  const subject = kind === 'order' ? 'the sequence or count of dialogue and narration' : 'the punctuation or marks around ' + kind;
  return { ...role, id: 'roleplay_format_source_' + kind,
    purpose: 'Select the source that explicitly instructs ' + subject + ' in the response. '
      + 'Read only the supplied sources. A request for content, repetition, or inclusion of a kind does not specify its punctuation or order. '
      + 'A statement that a kind must be unmarked is an explicit marking instruction. An explicit free order is an order instruction. '
      + 'For example, "Continue speaking" gives no punctuation instruction. "Put dialogue in brackets [ ]" specifies dialogue marks only. '
      + '"Narration before dialogue" specifies order only. Apply these distinctions to the supplied language. '
      + 'Copy the shortest exact clause that assigns the instruction to this kind, excluding clauses about other kinds. '
      + 'When no source instructs this property, select none and return an empty quote. '
      + 'Do not infer a formatting instruction from the scene.',
    output_schema: { type: 'object', additionalProperties: false, required: ['result', 'source_id', 'quote'], properties: {
      result: { type: 'string' }, source_id: { type: 'string', enum: ['none', ...sources.map(source => source.id)] },
      quote: { type: 'string', maxLength: 512 },
    } } };
}

export function selectRoleplayFormatSource({ source_id, quote }, sources) {
  if (source_id === 'none' && quote === '') return [];
  const source = sources.find(item => item.id === source_id);
  if (!source || typeof quote !== 'string' || !quote.trim() || !source.text.includes(quote)) {
    throw Object.assign(new TypeError('Copy an exact instruction clause from the selected source.'), { code: 'ROLEPLAY_FORMAT_INVALID' });
  }
  return [{ ...source, text: quote }];
}

export function createRoleplaySeparatorSourceRole(sources) {
  const role = createRoleplayFormatSourceRole('dialogue', sources);
  return { ...role, id: 'roleplay_format_source_separator',
    purpose: 'Select an explicit instruction for the text placed between successive response segments. '
      + 'Enclosing marks around dialogue or narration are not separators. Select none unless a source explicitly '
      + 'assigns a separator between segments. Prefer current over session over project. '
      + 'Copy the shortest exact instruction clause into quote, or use none and an empty quote.' };
}

export function resolveRoleplaySeparator(separator, selection, sources) {
  const selected = selectRoleplayFormatSource(selection, sources);
  return selected[0]?.text.includes(separator) ? separator : '\n';
}

export function createRoleplayFormatPartRole(kind, sources) {
  if (!['dialogue', 'narration', 'order'].includes(kind)) throw new TypeError('Invalid presentation part.');
  const base = createRoleplayFormatRole();
  const instructions = kind === 'order'
    ? 'Identify only the requested sequence of dialogue and narration. Use free unless a sequence or count is explicitly requested. '
      + 'A requirement to include or omit a kind does not specify an order or count. '
      + 'For a sequence select its source_id from sources. First and last have one kind, ends has two, grouped and exact list the sequence.'
    : 'Identify only the marks requested around ' + kind + '. Use the current request over session over project when instructions conflict. '
      + 'Select a source that actually instructs how to mark this kind. A request to answer or repeat content does not cancel a formatting instruction. '
      + 'When marks are visible in the instruction, use literal and copy both marks. Do not quote or generate scene content. '
      + 'A request to include or omit a kind does not specify its punctuation. Marks for the other kind do not apply here. '
      + 'An instruction to leave this kind unquoted or unmarked is plain. If the source names marks without showing them, use conventional and supply them. '
      + 'Select the source_id of the instruction from sources. Copy literal opening and closing marks into prefix and suffix. '
      + 'Use literal for marks shown, conventional for marks named, plain for explicitly unmarked, unspecified when no marking instruction exists. '
      + 'Plain and unspecified have empty prefix and suffix. Use none only when unspecified.';
  const decision = structuredClone(kind === 'order' ? orderDecisionSchema : markingDecisionSchema);
  delete decision.properties.scope;
  delete decision.properties.quote;
  decision.required = decision.required.filter(key => !['scope', 'quote'].includes(key));
  decision.properties.source_id = { type: 'string', enum: ['none', ...sources.map(source => source.id)] };
  decision.required.push('source_id');
  const inputSchema = structuredClone(base.input_schema);
  inputSchema.properties.sources = { type: 'array', maxItems: 128, items: { type: 'object', additionalProperties: false,
    required: ['id', 'scope', 'text'], properties: { id: { type: 'string' }, scope: { type: 'string', enum: ['current', 'project', 'session'] },
      text: { type: 'string' } } } };
  inputSchema.required.push('sources');
  return { ...base, id: 'roleplay_format_' + kind,
    purpose: 'Inspect only the supplied sources at this scope. Identify an explicit presentation instruction, not a preference inferred from the scene. '
      + instructions + ' If this scope gives no instruction for this part, use unspecified or free and source_id none. Return the decision, not a scene.',
    input_schema: inputSchema,
    output_schema: { type: 'object', additionalProperties: false, required: ['result', 'decision'],
      properties: { result: { type: 'string' }, decision } } };
}

export function assertRoleplayFormatPart(kind, decision, context) {
  const { source_id, ...fields } = decision;
  const source = context.sources.find(item => item.id === source_id);
  if (source_id !== 'none' && !source) throw Object.assign(new TypeError('Select an existing source_id.'), { code: 'ROLEPLAY_FORMAT_INVALID' });
  if (kind !== 'order' && fields.mode === 'unspecified' && source_id !== 'none') {
    throw Object.assign(new TypeError('Use none for an unspecified marking instruction.'), { code: 'ROLEPLAY_FORMAT_INVALID' });
  }
  decision = { ...fields, scope: source?.scope ?? 'none', quote: source?.text ?? '' };
  const empty = { mode: 'unspecified', scope: 'none', quote: '' };
  const parts = { dialogue_prefix: '', dialogue_suffix: '', narration_prefix: '', narration_suffix: '',
    separator: '\n', voice: '', dialogue_policy: 'optional', narration_policy: 'optional', order: { mode: 'free', kinds: [] } };
  const evidence = { dialogue: { ...empty }, narration: { ...empty }, order: { scope: 'none', quote: '' } };
  assertJsonSchema(decision, kind === 'order' ? orderDecisionSchema : markingDecisionSchema);
  const { scope, quote, ...values } = decision;
  if (kind === 'order') {
    // 自由順序では列挙された種類を順序制約として扱わない。
    parts.order = values.mode === 'free' ? { mode: 'free', kinds: [] } : values;
    evidence.order = { scope, quote };
  } else {
    parts[kind + '_prefix'] = values.prefix;
    parts[kind + '_suffix'] = values.suffix;
    evidence[kind] = { mode: values.mode, scope, quote };
  }
  return assertRoleplayFormatEvidence(parts, evidence, {
    current: source?.scope === 'current' ? source.text : '',
    conditions: source && source.scope !== 'current' ? [source] : [],
  });
}

export function assembleRoleplayFormat(settings, decisions) {
  const parts = { ...settings };
  for (const kind of ['dialogue', 'narration']) {
    parts[kind + '_prefix'] = decisions[kind].prefix;
    parts[kind + '_suffix'] = decisions[kind].suffix;
  }
  parts.order = { mode: decisions.order.mode, kinds: decisions.order.mode === 'free' ? [] : decisions.order.kinds };
  return compileRoleplayFormat(parts);
}

// 引用は入力に実在する範囲だけを認め、明示された区切りと並びを契約へ結び付ける。
export function assertRoleplayFormatEvidence(parts, evidence, { current = '', conditions = [] } = {}) {
  assertJsonSchema(parts, formatPartsSchema);
  assertJsonSchema(evidence, evidenceSchema);
  const invalid = detail => Object.assign(new TypeError('Roleplay format evidence is inconsistent. ' + detail), { code: 'ROLEPLAY_FORMAT_INVALID' });
  const source = scope => scope === 'current' ? current : conditions.find(condition => condition.scope === scope)?.text;
  const checkSource = ({ scope, quote }, required) => {
    if (scope === 'none') { if (required || quote !== '') throw invalid('Use an exact source quote and its scope for every specified instruction.'); return; }
    if (!quote.trim() || typeof source(scope) !== 'string' || !source(scope).includes(quote)) throw invalid('Copy the quote verbatim from the selected source.');
  };
  for (const kind of ['dialogue', 'narration']) {
    const item = evidence[kind], prefix = parts[kind + '_prefix'], suffix = parts[kind + '_suffix'];
    checkSource(item, item.mode !== 'unspecified');
    if (['plain', 'unspecified'].includes(item.mode) && (prefix || suffix)) throw invalid(kind + ': plain or unspecified marks must be empty.');
    if (item.mode === 'literal' && ((!prefix && !suffix) || (prefix && !item.quote.includes(prefix))
        || (suffix && !item.quote.includes(suffix)))) throw invalid(kind + ': copy the literal marks from the cited instruction into its prefix and suffix.');
    if (item.mode === 'conventional' && !prefix && !suffix) throw invalid(kind + ': supply the requested conventional marks.');
  }
  const { mode, kinds } = parts.order;
  const validOrder = mode === 'free' ? kinds.length === 0 : ['first', 'last'].includes(mode) ? kinds.length === 1
    : mode === 'ends' ? kinds.length === 2 : mode === 'exact' ? kinds.length >= 1 : kinds.length >= 2;
  if (!validOrder) throw invalid('Order kinds do not match the selected order mode.');
  checkSource(evidence.order, mode !== 'free');
  if (parts.dialogue_policy === 'forbidden' && kinds.includes('dialogue')
      || parts.narration_policy === 'forbidden' && kinds.includes('narration')) throw invalid('Order includes a forbidden kind.');
  return true;
}

export function compileRoleplayFormat(parts) {
  assertJsonSchema(parts, formatPartsSchema);
  const { dialogue_prefix, dialogue_suffix, narration_prefix, narration_suffix, ...settings } = parts;
  const format = { ...settings, dialogue_template: dialogue_prefix + '{text}' + dialogue_suffix,
    narration_template: narration_prefix + '{text}' + narration_suffix };
  assertRoleplayFormat(format);
  return format;
}

export function createRoleplayFormatRole() {
  const string = { type: 'string' };
  return { id: 'roleplay_format', system_prompt: '',
    purpose: 'Interpret the voice, spacing and required kinds of a roleplay response. Read current_request and presentation_conditions. '
      + 'Set separator to the requested spacing between segments, or a newline by default. '
      + 'Enclosing marks are never separators. Set forbidden only when a kind is explicitly excluded. '
      + 'Describe the requested character voice in voice. Use the character description only for defaults. '
      + 'Session conditions override conflicting project conditions, and explicit current instructions override conflicting defaults, including voice. '
      + 'Set dialogue_policy and narration_policy to required, optional or forbidden according to the requested scene. '
      + 'For a request for only spoken words, forbid narration. For explicitly requested action or narration, require narration. '
      + 'For an ordinary reply require dialogue unless the user requests narration alone. '
      + 'Do not write the scene or infer new formatting requirements. Return the settings.',
    input_schema: { type: 'object', additionalProperties: false,
      required: ['goal', 'current_request', 'presentation_conditions', 'character', 'user_output_language', 'internal_language'],
      properties: { goal: string, current_request: string,
        presentation_conditions: { type: 'array', items: { type: 'object', additionalProperties: false,
          required: ['scope', 'text'], properties: { scope: { type: 'string', enum: ['project', 'session'] }, text: string } } },
        character: { type: 'object', additionalProperties: false, required: ['name', 'description'],
          properties: { name: string, description: string } },
        user_output_language: string, internal_language: string } },
    output_schema: { type: 'object', additionalProperties: false, required: ['result', 'settings'],
      properties: { result: string, settings: structuredClone(settingsSchema) } } };
}
export function assertRoleplayFormat(format) {
  for (const key of ['dialogue_template', 'narration_template']) {
    if (typeof format?.[key] !== 'string' || format[key].split('{text}').length !== 2) {
      throw Object.assign(new TypeError('Each roleplay template must contain exactly one {text} placeholder.'), { code: 'ROLEPLAY_FORMAT_INVALID' });
    }
  }
  if (format.dialogue_policy === 'forbidden' && format.narration_policy === 'forbidden') {
    throw Object.assign(new TypeError('At least one roleplay segment kind must be allowed.'), { code: 'ROLEPLAY_FORMAT_INVALID' });
  }
  if (format.order && !['free', 'first', 'last', 'ends', 'grouped', 'exact'].includes(format.order.mode)) {
    throw Object.assign(new TypeError('Invalid roleplay order.'), { code: 'ROLEPLAY_FORMAT_INVALID' });
  }
  if (format.order) {
    const { mode, kinds } = format.order;
    const valid = Array.isArray(kinds) && kinds.every(kind => ['dialogue', 'narration'].includes(kind))
      && (mode === 'free' ? kinds.length === 0 : ['first', 'last'].includes(mode) ? kinds.length === 1
        : mode === 'ends' ? kinds.length === 2 : mode === 'exact' ? kinds.length > 0 : kinds.length >= 2);
    if (!valid) throw Object.assign(new TypeError('Invalid roleplay order kinds.'), { code: 'ROLEPLAY_FORMAT_INVALID' });
  }
  if (format.order && ['dialogue', 'narration'].some(kind =>
    format[kind + '_policy'] === 'forbidden' && format.order.kinds.includes(kind))) {
    throw Object.assign(new TypeError('Roleplay order includes a forbidden kind.'), { code: 'ROLEPLAY_FORMAT_INVALID' });
  }

}

// 厳密な順序が指定された場合、区間種別は位置から決定する。
export function createRoleplayPresentationSchema(outputSchema, format) {
  if (!outputSchema?.properties?.response_text || !Array.isArray(outputSchema.required)) {
    throw new TypeError('A final answer schema is required.');
  }
  const schema = structuredClone(outputSchema);
  delete schema.properties.response_text;
  const kinds = format ? ['dialogue', 'narration'].filter(kind => format[kind + '_policy'] !== 'forbidden') : ['dialogue', 'narration', 'other'];
  if (!kinds.length) throw new TypeError('At least one roleplay segment kind is required.');
  const segmentProperties = { kind: { type: 'string', enum: kinds },
    text: { type: 'string', minLength: 1, maxLength: 16384 } };
  if (!format) Object.assign(segmentProperties, { prefix: { type: 'string', maxLength: 32 }, suffix: { type: 'string', maxLength: 32 } });
  const exactKinds = format?.order?.mode === 'exact' ? format.order.kinds : null;
  const segments = exactKinds
    ? { type: 'array', minItems: exactKinds.length, maxItems: exactKinds.length, items: segmentProperties.text }
    : { type: 'array', minItems: 1, maxItems: 64, items: {
      type: 'object', additionalProperties: false, required: Object.keys(segmentProperties), properties: segmentProperties,
    } };
  schema.properties.presentation = { type: 'object', additionalProperties: false,
    required: format ? ['segments'] : ['separator', 'segments'], properties: {
      ...(format ? {} : { separator: { type: 'string', maxLength: 16 } }),
      segments,
    } };
  schema.required = [...schema.required.filter(key => key !== 'response_text'), 'presentation'];
  return schema;
}

export function normalizeRoleplayPresentation(value, originalSchema, format, onSegments) {
  if (format) assertRoleplayFormat(format);
  assertJsonSchema(value, createRoleplayPresentationSchema(originalSchema, format));
  const { presentation: generatedPresentation, ...result } = value;
  const presentation = format?.order?.mode === 'exact'
    ? { segments: generatedPresentation.segments.map((text, index) => ({ kind: format.order.kinds[index], text })) }
    : generatedPresentation;
  if (format) {
    for (const kind of ['dialogue', 'narration']) {
      if (format[kind + '_policy'] === 'required' && !presentation.segments.some(segment => segment.kind === kind)) {
        throw new TypeError('Missing required roleplay segment: ' + kind);
      }
    }
    if (!matchesRoleplayOrder(presentation.segments.map(segment => segment.kind), format.order)) {
      throw Object.assign(new TypeError('Roleplay segments do not follow the requested order.'), { code: 'ROLEPLAY_ORDER_INVALID' });
    }
  }
  const rendered = presentation.segments.map(segment => {
    if (!format || segment.kind === 'other') {
      const prefix = segment.prefix ?? '', suffix = segment.suffix ?? '';
      let text = segment.text;
      // 生成側が宣言した囲みを本文にも含めた場合は一度だけ描画する。
      if (prefix && suffix && text.length > prefix.length + suffix.length
          && text.startsWith(prefix) && text.endsWith(suffix)) text = text.slice(prefix.length, -suffix.length);
      if (!text.trim()) throw new TypeError('Roleplay segment text must not be empty.');
      return prefix + text + suffix;
    }
    const [prefix, suffix] = format[segment.kind + '_template'].split('{text}');
    let text = segment.text;
    // モデルが指定された外側の区切りも含めた場合は二重に描画しない。
    if (prefix && suffix && text.length > prefix.length + suffix.length
        && text.startsWith(prefix) && text.endsWith(suffix)) text = text.slice(prefix.length, -suffix.length);
    const otherKind = segment.kind === 'dialogue' ? 'narration' : 'dialogue';
    const [otherPrefix, otherSuffix] = format[otherKind + '_template'].split('{text}');
    if (!text.trim() || (otherPrefix && otherSuffix && (otherPrefix !== prefix || otherSuffix !== suffix)
        && text.trim().startsWith(otherPrefix) && text.trim().endsWith(otherSuffix))) {
      throw Object.assign(new TypeError('Return nonempty segment text without the other kind’s enclosing marks. '
        + 'Use the kind matching the text and leave enclosing marks to the application.'), { code: 'ROLEPLAY_SEGMENT_INVALID' });
    }
    return prefix + text + suffix;
  });
  const separator = format ? format.separator : presentation.separator;
  const response_text = rendered.join(separator);
  if (!response_text.trim() || response_text.length > 65536) throw new TypeError('Invalid roleplay presentation length.');
  result.response_text = response_text;
  assertJsonSchema(result, originalSchema);
  onSegments?.(rendered.map((text, index) => ({ id: 'S' + (index + 1), kind: presentation.segments[index].kind,
    text: text + (index < rendered.length - 1 ? separator : '') })));
  return result;
}
