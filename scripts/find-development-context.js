import { readFile, realpath, stat } from 'node:fs/promises';
import { createHash } from 'node:crypto';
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
    else if (flag === '--expected-sha256' && options.expectedSha256 === undefined && /^[a-f0-9]{64}$/u.test(value)) options.expectedSha256 = value;
    else if (flag === '--offset' && options.offset === undefined && /^\d+$/u.test(value)) options.offset = Number(value);
    else if (flag === '--document-sha256' && options.documentSha256 === undefined && /^[a-f0-9]{64}$/u.test(value)) options.documentSha256 = value;
    else throw new TypeError('未対応または重複した引数です。');
  }
  validateOptions(options);
  return options;
}

function validateOptions({ ids = [], files = [], query, lines, characters, expectedSha256, offset, documentSha256, limit = 12, fullLines = false }) {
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
  if (expectedSha256 !== undefined && (!characters || typeof expectedSha256 !== 'string' || !/^[a-f0-9]{64}$/u.test(expectedSha256))) {
    throw new TypeError('指紋は単一行の文字範囲とともに指定してください。');
  }
  if ((offset !== undefined || documentSha256 !== undefined) && (lines || ids.length + files.length !== 1
      || (offset !== undefined && (!Number.isSafeInteger(offset) || offset < 0))
      || typeof documentSha256 !== 'string' || !/^[a-f0-9]{64}$/u.test(documentSha256))) {
    throw new TypeError('一致行の継続には単一資料と資料の指紋を指定してください。');
  }
}

export async function findDevelopmentContext({ ids = [], files = [], query, lines, characters, expectedSha256, offset, documentSha256, limit = 12, fullLines = false, read = readDocument }) {
  validateOptions({ ids, files, query, lines, characters, expectedSha256, offset, documentSha256, limit, fullLines });
  const requests = ids.length ? ids.map((id) => ({ file: developmentContextDocuments[id.split('-')[0]], id }))
    : files.map((file) => ({ file }));
  const results = [];
  const documents = new Map();
  for (let { file, id } of requests) {
    if (!documents.has(file)) documents.set(file, await read(file));
    const source = documents.get(file);
    if (id?.startsWith('REQ-') && typeof source === 'string'
        && source.split(/\r?\n/u).some(line => line.startsWith('| ' + id + ' |') && /\| 廃止 \|/u.test(line))) {
      const historyFile = 'docs/DEVELOPMENT_EXECUTION_HISTORY.md';
      if (!documents.has(historyFile)) documents.set(historyFile, await read(historyFile));
      if (typeof documents.get(historyFile) === 'string') file = historyFile;
    } else if (id?.startsWith('DEV-') && typeof documents.get(file) === 'string'
        && documents.get(file).includes('### 現在の進捗')
        && !documents.get(file).split('### 現在の進捗')[1].split(/^#{1,3} /mu)[0]
          .split(/\r?\n/u).some(line => line.startsWith('| ' + id + ' '))) {
      const historyFile = 'docs/DEVELOPMENT_EXECUTION_HISTORY.md';
      if (!documents.has(historyFile)) documents.set(historyFile, await read(historyFile));
      const history = documents.get(historyFile);
      if (typeof history === 'string' && history.includes('### 開発計画の完了・対象外記録')
          && history.split(/\r?\n/u).some(line => line.startsWith('| ' + id + ' '))) file = historyFile;
    }
    const content = documents.get(file);
    if (typeof content !== 'string') throw new Error('資料を読み取れません。');
    const hashDocument = () => createHash('sha256').update(content, 'utf8').digest('hex');
    if (documentSha256 !== undefined && hashDocument() !== documentSha256) {
      throw new Error('資料の指紋が変化しました。先頭から取得し直してください。');
    }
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
      if (total <= (offset ?? 0)) continue;
      const lineSha256 = () => createHash('sha256').update(text, 'utf8').digest('hex');
      if (expectedSha256 && lineSha256() !== expectedSha256) throw new Error('指定行の指紋が変化しました。先頭から取得し直してください。');
      const maxChars = fullLines ? 4096 : 320;
      if (matches.length < (lines ? 80 : limit)) {
        if (characters) {
          // 明示した単一行の UTF-16 範囲を返し、続きの位置を通知する。
          const start = Math.min(characters[0], text.length);
          const end = Math.min(characters[1], text.length);
          matches.push({ line, heading, text: text.slice(start, end), truncated: start > 0 || end < text.length, line_sha256: lineSha256(),
            character_range: { start, end, total: text.length, next: end < text.length ? end : null } });
        } else matches.push({ line, heading, text: text.slice(0, maxChars), truncated: text.length > maxChars,
          ...(text.length > maxChars ? { line_sha256: lineSha256(),
            character_range: { start: 0, end: maxChars, total: text.length, next: maxChars } } : {}) });
      }
    }
    if (expectedSha256 && !total) throw new Error('指定行の指紋を確認できません。先頭から取得し直してください。');
    if ((offset ?? 0) > 0 && offset >= total) throw new RangeError('一致行の継続位置が範囲外です。');
    const next = (offset ?? 0) + matches.length;
    results.push({ file, ...(id ? { id } : {}), total, omitted: total - matches.length, matches,
      ...(!lines && next < total ? { continuation: { offset: next, document_sha256: hashDocument() } } : {}) });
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
