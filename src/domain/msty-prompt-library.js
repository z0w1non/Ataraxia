import { validatePromptComponents } from './prompt-components.js';
import { validateQuickRequestTemplates } from './quick-request.js';
import { validateResponseRefinementTemplates } from './response-refinement-templates.js';

function invalid(message) {
  return Object.assign(new TypeError(message), { code: 'MSTY_PROMPT_INVALID' });
}
function sizeLimit(message) {
  return Object.assign(new RangeError(message), { code: 'MSTY_PROMPT_SIZE_LIMIT' });
}
function stableId(category, relativePath, hashText) {
  const source = `${category.toLowerCase()}\n${relativePath.replaceAll('\\', '/').toLowerCase()}`;
  const digest = hashText(source);
  if (typeof digest !== 'string' || !/^[a-f0-9]{64}$/u.test(digest)) throw invalid('Msty SHA-256 port returned an invalid digest.');
  return `msty-${digest.slice(0, 20)}`;
}

export function convertMstyPromptLibraryFiles({ files, availableRoleIds, hashText } = {}) {
  if (!Array.isArray(files) || files.length > 192) throw sizeLimit('Msty import accepts at most 192 files.');
  if (typeof hashText !== 'function') throw invalid('Msty import requires a SHA-256 port.');
  if (!Array.isArray(availableRoleIds) || !availableRoleIds.length
      || availableRoleIds.some((role) => typeof role !== 'string' || !role.trim())) {
    throw invalid('Msty import requires available workflow roles.');
  }
  const components = []; const requests = []; const refinements = []; const ignored = [];
  const seen = new Set(); let totalBytes = 0; const encoder = new TextEncoder();
  for (const file of files) {
    if (!file || typeof file !== 'object' || typeof file.relative_path !== 'string' || typeof file.content !== 'string') {
      throw invalid('Msty files require relative_path and content strings.');
    }
    const path = file.relative_path;
    if (path.length > 256 || path.includes('\\') || path.startsWith('/') || /^[A-Za-z]:/u.test(path)) throw invalid('Msty path is unsafe.');
    const parts = path.split('/');
    if (parts.length !== 2 || !parts[0] || ['.', '..'].includes(parts[0]) || parts[0].length > 64
        || /[\u0000-\u001f\u007f]/u.test(parts[0]) || /[/\\:]/u.test(parts[1])) throw invalid('Msty path must contain one prompt folder and one filename.');
    const filename = parts[1]; const extension = filename.slice(filename.lastIndexOf('.')).toLowerCase();
    if (extension !== '.md') { ignored.push(`${path} (unsupported extension)`); continue; }
    const category = filename.slice(0, -3).toLowerCase();
    if (!['system', 'user', 'refinement'].includes(category)) { ignored.push(`${path} (unsupported file)`); continue; }
    const key = `${parts[0].toLowerCase()}/${category}`;
    if (seen.has(key)) throw invalid(`Duplicate Msty prompt: ${path}`);
    seen.add(key);
    const bytes = encoder.encode(file.content).byteLength;
    if (bytes > 16_384) throw sizeLimit(`Msty prompt exceeds 16 KiB: ${path}`);
    totalBytes += bytes;
    if (totalBytes > 1_048_576) throw sizeLimit('Msty prompt contents exceed 1 MiB.');
    if (typeof file.content.isWellFormed === 'function' && !file.content.isWellFormed()) throw invalid('Msty content contains invalid Unicode.');
    if (/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/u.test(file.content)) throw invalid('Msty content contains control characters.');
    const name = parts[0].trim();
    if (!name || name.length > 64) throw invalid('Msty prompt folder name must contain 1 to 64 characters.');
    const id = stableId(category, path, hashText);
    if (category === 'system') components.push({ id, name, content: file.content, order: components.length * 10, enabled: true, roles: availableRoleIds });
    else if (category === 'user') requests.push({ id, name, request: file.content });
    else refinements.push({ id, name, prompt: file.content });
  }
  if ([components, requests, refinements].some((catalog) => catalog.length > 64)) throw sizeLimit('Msty catalog exceeds 64 items.');
  let prompt_components; let quick_requests;
  try {
    prompt_components = validatePromptComponents(components, availableRoleIds);
    quick_requests = validateQuickRequestTemplates(requests);
  } catch (cause) { throw Object.assign(invalid('Msty prompts do not satisfy Ataraxia catalog contracts.'), { cause }); }
  let response_refinements;
  try { response_refinements = validateResponseRefinementTemplates(refinements); }
  catch (cause) { throw Object.assign(invalid('Msty refinement prompts do not satisfy the Ataraxia catalog contract.'), { cause }); }
  return { prompt_components, quick_requests, response_refinements, ignored_files: ignored };
}
