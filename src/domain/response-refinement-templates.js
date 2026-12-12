import { utf8ByteLength } from './utf8-byte-length.js';

function invalid(message) {
  return Object.assign(new TypeError(message), { code: 'RESPONSE_REFINEMENT_TEMPLATES_INVALID' });
}

export function validateResponseRefinementTemplates(templates = []) {
  if (!Array.isArray(templates) || templates.length > 64) throw invalid('Response refinement catalog is invalid or exceeds 64 entries.');
  const ids = new Set(); let totalBytes = 0;
  return templates.map((item) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) throw invalid('Response refinement entries must be objects.');
    const { id, name, prompt } = item;
    if (typeof id !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/u.test(id) || ids.has(id)) throw invalid('Response refinement IDs must be unique safe identifiers.');
    ids.add(id);
    if (typeof name !== 'string' || !name.trim() || name.length > 64 || /[\u0000-\u001f\u007f]/u.test(name)) throw invalid('Response refinement names are invalid.');
    if (typeof prompt !== 'string' || !prompt.trim() || (typeof prompt.isWellFormed === 'function' && !prompt.isWellFormed())
        || /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/u.test(prompt)) throw invalid('Response refinement prompt is invalid.');
    const bytes = utf8ByteLength(prompt);
    if (bytes > 16_384) throw invalid('Response refinement prompt exceeds 16 KiB.');
    totalBytes += bytes;
    if (totalBytes > 65_536) throw invalid('Response refinement prompts exceed 64 KiB combined.');
    return { id, name: name.trim(), prompt };
  });
}
