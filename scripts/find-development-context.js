import { readFile, realpath, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const developmentContextDocuments = Object.freeze({
  REQ: 'docs/REQUIREMENTS.md', POL: 'docs/DESIGN_PRINCIPLES.md',
  KNW: 'docs/ENGINEERING_KNOWLEDGE.md', DEV: 'docs/DEVELOPMENT_PLAN.md',
  MIG: 'docs/ARCHITECTURE_REDESIGN.md',
});

export function isDevelopmentContextId(id) {
  return typeof id === 'string' && /^(?:(?:REQ|POL|KNW|DEV)-\d{3,}|MIG-\d{2,})$/u.test(id);
}

function allowedFile(file) {
  return typeof file === 'string' && !file.includes('\\') && !file.split('/').some((part) => !part || part === '.' || part === '..')
    && (file === 'AGENTS.md' || /^docs\/(?:[\w.-]+\/)*[\w.-]+\.md$/u.test(file)
      || /^\.agents\/skills\/[\w-]+\/(?:SKILL\.md|references\/[\w-]+\.md)$/u.test(file));
}

async function readDocument(file) {
  const target = await realpath(path.join(root, file));
  const relative = path.relative(root, target).split(path.sep).join('/');
  if (relative !== file || !allowedFile(relative)) throw new Error('資料の実パスが対象範囲外です。');
  const info = await stat(target);
  if (!info.isFile() || info.size > 2 * 1024 * 1024) throw new Error('資料が通常ファイル以外か読取上限を超えています。');
  return readFile(target, 'utf8');
}

export function parseContextArguments(args) {
  const options = { ids: [], files: [] };
  for (let index = 0; index < args.length; index++) {
    const flag = args[index];
    if (flag === '--full-lines' && options.fullLines === undefined) {
      options.fullLines = true;
      continue;
    }
    const value = args[++index];
    if (!value || value.startsWith('--')) throw new TypeError('引数の値が必要です。');
    if (flag === '--id') options.ids.push(value);
    else if (flag === '--file') options.files.push(value);
    else if (flag === '--query' && options.query === undefined) options.query = value;
    else if (flag === '--limit' && options.limit === undefined && /^\d+$/u.test(value)) options.limit = Number(value);
    else if (flag === '--lines' && options.lines === undefined && /^\d+:\d+$/u.test(value)) options.lines = value.split(':').map(Number);
    else if (flag === '--characters' && options.characters === undefined && /^\d+:\d+$/u.test(value)) options.characters = value.split(':').map(Number);
    else throw new TypeError('未対応または重複した引数です。');
  }
  validateOptions(options);
  return options;
}

function validateOptions({ ids = [], files = [], query, lines, characters, limit = 12, fullLines = false }) {
  if (!Array.isArray(ids) || !Array.isArray(files) || ids.length + files.length < 1 || ids.length + files.length > 12
      || (ids.length && files.length) || ids.some((id) => !isDevelopmentContextId(id))
      || files.some((file) => !allowedFile(file)) || !Number.isSafeInteger(limit) || limit < 1 || limit > 50
      || typeof fullLines !== 'boolean' || (fullLines && !ids.length && !lines)
      || (query !== undefined && (typeof query !== 'string' || !query.length || query.length > 120 || ids.length || lines))
      || (lines && (files.length !== 1 || !Array.isArray(lines) || lines.length !== 2
        || !lines.every(Number.isSafeInteger) || lines[0] < 1 || lines[1] < lines[0] || lines[1] - lines[0] >= 80))
      || (characters !== undefined && (!lines || lines[0] !== lines[1] || fullLines
        || !Array.isArray(characters) || characters.length !== 2 || !characters.every(Number.isSafeInteger)
        || characters[0] < 0 || characters[1] <= characters[0] || characters[1] - characters[0] > 4096))) {
    throw new TypeError('資料、識別子、検索条件または範囲が不正です。');
  }
}

export async function findDevelopmentContext({ ids = [], files = [], query, lines, characters, limit = 12, fullLines = false, read = readDocument }) {
  validateOptions({ ids, files, query, lines, characters, limit, fullLines });
  const requests = ids.length ? ids.map((id) => ({ file: developmentContextDocuments[id.split('-')[0]], id }))
    : files.map((file) => ({ file }));
  const results = [];
  const documents = new Map();
  for (const { file, id } of requests) {
    if (!documents.has(file)) documents.set(file, await read(file));
    const content = documents.get(file);
    if (typeof content !== 'string') throw new Error('資料を読み取れません。');
    const matches = [];
    let heading = null;
    let total = 0;
    const pattern = id ? new RegExp('(?<![A-Za-z0-9-])' + id + '(?![A-Za-z0-9-])', 'u') : null;
    for (const [index, text] of content.split(/\r?\n/u).entries()) {
      const line = index + 1;
      if (/^#{1,6} /u.test(text)) heading = text.slice(0, 160);
      const selected = lines ? line >= lines[0] && line <= lines[1]
        : pattern ? pattern.test(text) : query ? text.toLocaleLowerCase().includes(query.toLocaleLowerCase()) : /^#{1,6} /u.test(text);
      if (!selected) continue;
      total++;
      const maxChars = fullLines ? 4096 : 320;
      if (matches.length < (lines ? 80 : limit)) {
        if (characters) {
          // 明示した単一行の UTF-16 範囲を返し、続きの位置を通知する。
          const start = Math.min(characters[0], text.length);
          const end = Math.min(characters[1], text.length);
          matches.push({ line, heading, text: text.slice(start, end), truncated: start > 0 || end < text.length,
            character_range: { start, end, total: text.length, next: end < text.length ? end : null } });
        } else matches.push({ line, heading, text: text.slice(0, maxChars), truncated: text.length > maxChars });
      }
    }
    results.push({ file, ...(id ? { id } : {}), total, omitted: total - matches.length, matches });
  }
  return results;
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  try {
    const result = await findDevelopmentContext(parseContextArguments(process.argv.slice(2)));
    for (const entry of result) process.stdout.write(JSON.stringify(entry) + '\n');
    if (result.some(({ total }) => total === 0)) process.exitCode = 1;
  } catch (error) {
    process.stderr.write(error.message + '\n');
    process.exitCode = 2;
  }
}
