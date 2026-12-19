// 合成モデル測定用。値や未知のキーを保存せず、切断位置の構造だけを記録する。
import { hasRequestedEvaluationDetail } from '../../src/domain/verification-criteria.js';
import { getRequiredArtifactContract } from '../../src/domain/workspace-artifact-contract.js';

export function isEvaluationRepairShape(value) {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value)
    && Object.keys(value).every((key) => ['format', 'lineCount', 'fieldCount', 'detailValid', 'structure'].includes(key))
    && ['line', 'json', 'other'].includes(value.format)
    && ['lineCount', 'fieldCount'].every((key) => Number.isSafeInteger(value[key]) && value[key] >= 0 && value[key] <= 1_048_576)
    && typeof value.detailValid === 'boolean'
    && (value.structure === undefined || (value.structure && typeof value.structure === 'object'
      && !Array.isArray(value.structure) && Object.keys(value.structure).every((key) =>
        ['asciiPipes', 'fullwidthPipes', 'numberedLines', 'bulletLines', 'fenced'].includes(key))
      && ['asciiPipes', 'fullwidthPipes', 'numberedLines', 'bulletLines'].every((key) =>
        Number.isSafeInteger(value.structure[key]) && value.structure[key] >= 0 && value.structure[key] <= 1_048_576)
      && typeof value.structure.fenced === 'boolean')));
}

// 項目別補完の形式と具体性だけを記録し、生成本文は保存しない。
export function summarizeEvaluationRepairShape(request, response) {
  if (!request?.messages?.[0]?.content?.startsWith('Return one plain text line: E1 | H1 |')) return null;
  let input;
  try { input = JSON.parse(request.messages[1].content); } catch { return null; }
  const item = input?.requested_items?.[0];
  const text = response?.choices?.[0]?.message?.content;
  if (typeof item !== 'string' || typeof text !== 'string' || text.length > 1_048_576) return null;
  const lines = text.split(/\r?\n/u).map((line) => line.trim()).filter((line) => /^E[1-9]\d*\s*\|/u.test(line));
  const fields = lines[0]?.split('|').map((field) => field.trim()) ?? [];
  let format = lines.length ? 'line' : 'other';
  if (!lines.length) { try { JSON.parse(text); format = 'json'; } catch { /* 本文は記録しない。 */ } }
  const allLines = text.split(/\r?\n/u);
  const structure = format === 'other' ? { asciiPipes: (text.match(/\|/gu) ?? []).length,
    fullwidthPipes: (text.match(/｜/gu) ?? []).length,
    numberedLines: allLines.filter((line) => /^\s*(?:[-*+]\s+)?(?:\*\*)?E[1-9]\d*(?:\*\*)?\s*[|｜]/u.test(line)).length,
    bulletLines: allLines.filter((line) => /^\s*[-*+]\s+/u.test(line)).length, fenced: text.includes('```') } : undefined;
  return { format, lineCount: lines.length, fieldCount: fields.length, ...(structure ? { structure } : {}),
    detailValid: fields.length >= 4 && hasRequestedEvaluationDetail(item, fields[2] + ' ' + fields[3],
      { implementationEvidenceUnavailable: Boolean(getRequiredArtifactContract(input.task).structuredUnknownsHeading) }) };
}

const knownFields = new Set(['result', 'role_text', 'file_changes', 'artifact_sections',
  'artifact_assessments', 'artifact_evaluations', 'artifact_evaluation_sections', 'artifact_unknowns', 'workflow', 'summary', 'evidence', 'evaluation',
  'commands', 'status', 'rationale', 'findings', 'risks', 'next_stage']);

export function isPartialJsonShape(value) {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value)
    && Object.keys(value).every((key) => ['fields', 'truncated'].includes(key))
    && typeof value.truncated === 'boolean' && Array.isArray(value.fields) && value.fields.length <= 32
    && value.fields.every((field) => field && typeof field === 'object' && !Array.isArray(field)
      && Object.keys(field).every((key) => ['name', 'characters', 'terminated'].includes(key))
      && (knownFields.has(field.name) || field.name === 'other')
      && Number.isSafeInteger(field.characters) && field.characters >= 0 && field.characters <= 1_048_576
      && typeof field.terminated === 'boolean'));
}

function stringEnd(text, start) {
  for (let index = start + 1; index < text.length; index++) {
    if (text[index] === '\\') index++;
    else if (text[index] === '"') return index + 1;
  }
  return -1;
}

export function summarizePartialJsonShape(value) {
  if (typeof value !== 'string' || value.length > 1_048_576) throw new TypeError('Invalid model response text.');
  const text = value.trim();
  const fields = [];
  if (!text.startsWith('{')) return { fields, truncated: false };
  let index = 1;
  const whitespace = () => { while (/\s/u.test(text[index] ?? '') && index < text.length) index++; };
  while (index < text.length && fields.length < 32) {
    whitespace();
    if (text[index] === '}') return { fields, truncated: false };
    if (text[index] !== '"') break;
    const end = stringEnd(text, index);
    if (end < 0) break;
    let key;
    try { key = JSON.parse(text.slice(index, end)); } catch { break; }
    index = end; whitespace();
    if (text[index++] !== ':') break;
    whitespace();
    const start = index;
    let depth = 0;
    while (index < text.length) {
      const character = text[index];
      if (character === '"') {
        const close = stringEnd(text, index);
        if (close < 0) { index = text.length; break; }
        index = close; continue;
      }
      if (depth === 0 && (character === ',' || character === '}')) break;
      if (character === '{' || character === '[') depth++;
      else if (character === '}' || character === ']') depth--;
      if (depth < 0) break;
      index++;
    }
    const terminated = index < text.length && depth === 0 && [',', '}'].includes(text[index]);
    fields.push({ name: knownFields.has(key) ? key : 'other', characters: index - start, terminated });
    if (!terminated) break;
    if (text[index++] === '}') return { fields, truncated: false };
  }
  return { fields, truncated: true };
}
