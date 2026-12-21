import { utf8ByteLength } from './utf8-byte-length.js';
import { expandRoleplayTags } from './roleplay.js';

const supportedNames = new Set(['project', 'session', 'request', 'date', 'time']);
const textLimitBytes = 1_048_576;

function validUnicode(value) {
  for (let index = 0; index < value.length; index += 1) {
    const code = value.charCodeAt(index);
    if (code >= 0xd800 && code <= 0xdbff) {
      const next = value.charCodeAt(index + 1);
      if (!(next >= 0xdc00 && next <= 0xdfff)) return false;
      index += 1;
    } else if (code >= 0xdc00 && code <= 0xdfff) return false;
  }
  return true;
}

function validateText(value, label) {
  if (typeof value !== 'string' || !validUnicode(value) || utf8ByteLength(value) > textLimitBytes) {
    throw new TypeError(`${label} must be valid Unicode text no larger than 1 MiB.`);
  }
  return value;
}

function twoDigits(value) { return String(value).padStart(2, '0'); }

export function createPromptMacroContext({ project, session, request, now } = {}) {
  validateText(project, 'Prompt macro project');
  validateText(session, 'Prompt macro session');
  validateText(request, 'Prompt macro request');
  if (!(now instanceof Date) || !Number.isFinite(now.getTime())) throw new TypeError('Prompt macro clock must return a valid Date.');
  const offsetMinutes = -now.getTimezoneOffset();
  const sign = offsetMinutes < 0 ? '-' : '+';
  const absoluteOffset = Math.abs(offsetMinutes);
  const local = (part) => twoDigits(part);
  return Object.freeze({
    project,
    session,
    request,
    date: `${now.getFullYear()}-${local(now.getMonth() + 1)}-${local(now.getDate())}`,
    time: `${local(now.getHours())}:${local(now.getMinutes())}:${local(now.getSeconds())} ${sign}${local(Math.floor(absoluteOffset / 60))}:${local(absoluteOffset % 60)}`,
  });
}

export function getUnsupportedPromptMacros(text) {
  validateText(text, 'Prompt macro source text');
  const unsupported = [];
  for (const match of text.matchAll(/\{\{([^{}]{1,128})\}\}/gu)) {
    const name = match[1].trim();
    if (!/^[A-Za-z][A-Za-z0-9_]*$/u.test(name) || !supportedNames.has(name.toLowerCase())) unsupported.push(name);
  }
  for (const match of text.matchAll(/<(USER|BOT|CHAR|GROUP|CHARIFNOTGROUP)>/giu)) unsupported.push(match[0]);
  const recognizedRemoved = text.replace(/\{\{\s*(?:project|session|request|date|time)\s*\}\}/giu, '');
  if (recognizedRemoved.includes('{{') && unsupported.length === 0) unsupported.push('malformed');
  return unsupported;
}

export function expandPromptMacros(text, context, { commonPrompt = false, roleplay } = {}) {
  validateText(text, 'Prompt macro source text');
  if (!context || typeof context !== 'object' || Array.isArray(context)) throw new TypeError('Prompt macro context must be an object.');
  const unsupported = getUnsupportedPromptMacros(commonPrompt ? text.replace(/\{\{(?:user|char)\}\}/gu, ' ') : text);
  if (unsupported.length) throw new TypeError(`Unsupported prompt macro: ${unsupported.join(', ')}`);
  // 名前や依頼本文に含まれるタグを再解釈しないよう、元の本文だけを一度走査する。
  const expanded = text.replace(/\{\{\s*(project|session|request|date|time|user|char)\s*\}\}/giu, (match, rawName) => {
    const name = rawName.toLowerCase();
    if (name === 'user' || name === 'char') return expandRoleplayTags(match, roleplay ?? {});
    if (typeof context[name] !== 'string' || !validUnicode(context[name])) {
      throw new TypeError(`Prompt macro context is missing or invalid for '${name}'.`);
    }
    return context[name];
  });
  validateText(expanded, 'Expanded prompt');
  return expanded;
}

export function expandPromptComponentMacros(components, context) {
  if (!Array.isArray(components) || components.length > 64) throw new RangeError('Prompt macro component count exceeds the 64 item limit.');
  return components.map((component) => {
    if (!component || typeof component !== 'object' || Array.isArray(component) || typeof component.content !== 'string') {
      throw new TypeError('Prompt macro component must be an object with string content.');
    }
    return { ...structuredClone(component), content: expandPromptMacros(component.content, context) };
  });
}
