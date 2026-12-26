import { readFile } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';

// CSS の文字列、コメント、関数内の区切りを除いて規則を読み取る。
export function collectStyleOverrides(css) {
  const rules = [];
  function scan(source, context = []) {
    let start = 0, body = 0, depth = 0, quote = '', comment = false, parentheses = 0;
    for (let i = 0; i < source.length; i++) {
      const char = source[i], next = source[i + 1];
      if (comment) { if (char === '*' && next === '/') { comment = false; i++; } continue; }
      if (quote) { if (char === '\\') i++; else if (char === quote) quote = ''; continue; }
      if (char === '/' && next === '*') { comment = true; i++; continue; }
      if (char === '"' || char === "'") { quote = char; continue; }
      if (char === '(') parentheses++;
      else if (char === ')') parentheses--;
      if (parentheses) continue;
      if (char === ';' && depth === 0) start = i + 1;
      if (char === '{') { if (depth++ === 0) body = i + 1; }
      else if (char === '}' && --depth === 0) {
        const selector = source.slice(start, body - 1).replace(/\/\*[\s\S]*?\*\//gu, '').trim();
        const declarations = source.slice(body, i);
        if (/^@(media|supports|container|layer)\b/u.test(selector)) scan(declarations, [...context, selector]);
        else if (!selector.startsWith('@') && /(?:\.ui-(?:button|input|select|textarea|checkbox)\b|\b(?:button|input|select|textarea)(?=[.#[:\s>+~]|$))/u.test(selector)
          && /(?:^|[;\n])\s*(?:color|background(?:-color)?|border(?:-[\w-]+)?|(?:min-|max-)?height|padding(?:-[\w-]+)?|font(?:-[\w-]+)?|box-shadow|outline(?:-[\w-]+)?)\s*:/u.test(declarations)) {
          rules.push({ selector, declarations: declarations.trim().replace(/\s+/gu, ' '), context });
        }
        start = i + 1;
      }
    }
  }
  scan(css);
  return rules;
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
  const rules = collectStyleOverrides(await readFile(path.join(root, 'src/electron/styles.css'), 'utf8'));
  process.stdout.write(JSON.stringify(rules, null, 2) + '\n');
}
