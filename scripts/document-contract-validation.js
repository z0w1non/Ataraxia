import path from 'node:path';

// 対応する Markdown 構文を検査し、元資料は変更しない。
export function validateDocumentStructure(bytes, file) {
  const issues = [];
  const report = (line, reason) => issues.push({ file, line, reason });
  let source;
  try { source = new TextDecoder('utf-8', { fatal: true }).decode(bytes); }
  catch { report(1, 'UTF-8 が不正'); return issues; }
  const lines = source.split(/\r?\n/u);
  let fence = null, table = null;
  const cells = (line) => {
    const result = [];
    let cell = '', escaped = false, ticks = 0;
    for (let index = 0; index < line.length; index++) {
      const char = line[index];
      if (escaped) { cell += char; escaped = false; continue; }
      if (char === '\\') { cell += char; escaped = true; continue; }
      if (char === '`') {
        let end = index + 1;
        while (line[end] === '`') end++;
        const length = end - index;
        ticks = ticks === length ? 0 : ticks || length;
        cell += line.slice(index, end); index = end - 1; continue;
      }
      if (char === '|' && !ticks) { result.push(cell.trim()); cell = ''; }
      else cell += char;
    }
    result.push(cell.trim());
    if (result[0] === '') result.shift();
    if (result.at(-1) === '') result.pop();
    return result;
  };
  for (const [index, line] of lines.entries()) {
    if (/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\ufffd]/u.test(line)) report(index + 1, '不正な制御文字または置換文字');
    const marker = /^ {0,3}(`{3,}|~{3,})(.*)$/u.exec(line);
    if (fence) {
      if (marker && marker[1][0] === fence.char && marker[1].length >= fence.length && !marker[2].trim()) {
        if (fence.json) {
          try { JSON.parse(fence.body.join('\n')); }
          catch { report(fence.line, 'JSON コードブロックが不正'); }
        }
        fence = null;
      } else if (fence.json) fence.body.push(line);
      continue;
    }
    if (marker) {
      fence = { char: marker[1][0], length: marker[1].length, line: index + 1,
        json: marker[2].trim() === 'json', body: [] };
      table = null; continue;
    }
    const trimmed = line.trim();
    if (!trimmed.startsWith('|')) { table = null; continue; }
    const current = cells(trimmed);
    if (current.length && current.every(cell => /^:?-{3,}:?$/u.test(cell))) {
      const header = index > 0 ? cells(lines[index - 1].trim()) : [];
      if (header.length !== current.length) report(index + 1, '表の見出しと区切りの列数が不一致');
      table = current.length;
    } else if (table !== null && current.length !== table) report(index + 1, '表の列数が不一致');
  }
  if (fence) report(fence.line, 'コードブロックが閉じていない');
  return issues;
}

export async function validateDocumentLinks(documents, exists) {
  const anchors = new Map(), links = [], issues = [];
  for (const [file, source] of documents) {
    const headings = new Set(), counts = new Map();
    let fence = null;
    for (const [index, line] of source.split(/\r?\n/u).entries()) {
      const marker = /^ {0,3}(`{3,}|~{3,})(.*)$/u.exec(line);
      if (fence) {
        if (marker && marker[1][0] === fence[0] && marker[1].length >= fence.length && !marker[2].trim()) fence = null;
        continue;
      }
      if (marker) { fence = marker[1]; continue; }
      for (const [, anchor] of line.matchAll(/<a\s+id="([^"]+)"><\/a>/gu)) headings.add(anchor);
      const heading = /^#{1,6} (.+?)\s*#*\s*$/u.exec(line);
      if (heading) {
        const slug = heading[1].toLowerCase().replace(/<[^>]*>/gu, '')
          .replace(/[^\p{L}\p{M}\p{N}_ -]/gu, '').replaceAll(' ', '-');
        const count = counts.get(slug) ?? 0;
        counts.set(slug, count + 1);
        headings.add(count ? slug + '-' + count : slug);
      }
      for (const [, href] of line.matchAll(/\[[^\]]*\]\(([^\s)]+)(?:\s+"[^"]*")?\)/gu)) {
        if (!/^(?:https?:|mailto:|data:)/iu.test(href)) links.push({ file, line: index + 1, href });
      }
    }
    anchors.set(file, headings);
  }
  for (const link of links) {
    const [location, fragment] = link.href.split('#');
    let target, anchor;
    try {
      target = location ? path.posix.normalize(path.posix.join(path.posix.dirname(link.file), decodeURIComponent(location))) : link.file;
      anchor = fragment && decodeURIComponent(fragment);
    } catch { issues.push({ ...link, reason: 'リンクの符号化が不正' }); continue; }
    if (!await exists(target)) issues.push({ ...link, reason: 'リンク先が存在しない' });
    else if (anchor && anchors.has(target) && !anchors.get(target).has(anchor)) issues.push({ ...link, reason: '見出しが存在しない' });
  }
  return issues;
}
