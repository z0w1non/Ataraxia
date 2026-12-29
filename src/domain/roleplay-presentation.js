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
  required: ['dialogue_prefix', 'dialogue_suffix', 'narration_prefix', 'narration_suffix', 'separator', 'voice', 'dialogue_policy', 'narration_policy'],
  properties: { dialogue_prefix: { type: 'string', maxLength: 32 }, dialogue_suffix: { type: 'string', maxLength: 32 },
    narration_prefix: { type: 'string', maxLength: 32 }, narration_suffix: { type: 'string', maxLength: 32 },
    separator: roleplayFormatSchema.properties.separator, voice: roleplayFormatSchema.properties.voice,
    dialogue_policy: roleplayFormatSchema.properties.dialogue_policy, narration_policy: roleplayFormatSchema.properties.narration_policy } };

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
    purpose: 'Interpret only the requested presentation of a roleplay response. Read current_request and presentation_conditions in the supplied context. '
      + 'Copy the exact opening and closing marks into dialogue_prefix and dialogue_suffix. '
      + 'Copy narration marks into narration_prefix and narration_suffix. '
      + 'For unmarked text or an unused kind, use empty strings for both marks. '
      + 'Set separator to the requested spacing between segments, or a newline by default. '
      + 'Describe the requested character voice in voice. Use the character description only for defaults. '
      + 'Session conditions override conflicting project conditions, and explicit current instructions override conflicting defaults, including voice. '
      + 'Set dialogue_policy and narration_policy to required, optional or forbidden according to the requested scene. '
      + 'For a request for only spoken words, forbid narration. For an explicitly requested action, require narration. '
      + 'For an ordinary reply require dialogue unless the user requests narration alone. '
      + 'Do not write the scene or infer new formatting requirements. Return the required JSON with result and role_text in the configured output language.',
    input_schema: { type: 'object', additionalProperties: false,
      required: ['goal', 'current_request', 'presentation_conditions', 'character', 'user_output_language', 'internal_language'],
      properties: { goal: string, current_request: string,
        presentation_conditions: { type: 'array', items: { type: 'object', additionalProperties: false,
          required: ['scope', 'text'], properties: { scope: { type: 'string', enum: ['project', 'session'] }, text: string } } },
        character: { type: 'object', additionalProperties: false, required: ['name', 'description'],
          properties: { name: string, description: string } },
        user_output_language: string, internal_language: string } },
    output_schema: { type: 'object', additionalProperties: false, required: ['result', 'role_text', 'format'],
      properties: { result: string, role_text: string, format: structuredClone(formatPartsSchema) } } };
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

}

// 区切りと文章はモデルが選ぶ。描画時に言語や特定の書式を推測しない。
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
  schema.properties.presentation = { type: 'object', additionalProperties: false,
    required: format ? ['segments'] : ['separator', 'segments'], properties: {
      ...(format ? {} : { separator: { type: 'string', maxLength: 16 } }),
      segments: { type: 'array', minItems: 1, maxItems: 64, items: {
        type: 'object', additionalProperties: false, required: Object.keys(segmentProperties), properties: segmentProperties,
      } },
    } };
  schema.required = [...schema.required.filter(key => key !== 'response_text'), 'presentation'];
  return schema;
}

export function normalizeRoleplayPresentation(value, originalSchema, format) {
  if (format) assertRoleplayFormat(format);
  assertJsonSchema(value, createRoleplayPresentationSchema(originalSchema, format));
  const { presentation, ...result } = value;
  if (format) {
    for (const kind of ['dialogue', 'narration']) {
      if (format[kind + '_policy'] === 'required' && !presentation.segments.some(segment => segment.kind === kind)) {
        throw new TypeError('Missing required roleplay segment: ' + kind);
      }
    }

  }
  const response_text = presentation.segments.map(segment => {
    if (!format || segment.kind === 'other') return (segment.prefix ?? '') + segment.text + (segment.suffix ?? '');
    const [prefix, suffix] = format[segment.kind + '_template'].split('{text}');
    let text = segment.text;
    // モデルが指定された外側の区切りも含めた場合は二重に描画しない。
    if (prefix && suffix && text.length > prefix.length + suffix.length
        && text.startsWith(prefix) && text.endsWith(suffix)) text = text.slice(prefix.length, -suffix.length);
    return prefix + text + suffix;
  }).join(format ? format.separator : presentation.separator);
  if (!response_text.trim() || response_text.length > 65536) throw new TypeError('Invalid roleplay presentation length.');
  result.response_text = response_text;
  assertJsonSchema(result, originalSchema);
  return result;
}
