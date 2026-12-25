import { parseAst } from 'rolldown/parseAst';

// 直接遅延を囲むループと、その終了条件を構文木から取得する。
export function describeDirectWaitContexts(file, text, candidates) {
  const tree = parseAst(text, undefined, file);
  const wanted = new Set(candidates.map(({ line }) => line));
  const lineStarts = [0];
  for (let i = 0; i < text.length; i++) if (text[i] === '\n') lineStarts.push(i + 1);
  const lineAt = (offset) => {
    let low = 0, high = lineStarts.length;
    while (low + 1 < high) {
      const middle = (low + high) >> 1;
      if (lineStarts[middle] <= offset) low = middle; else high = middle;
    }
    return low + 1;
  };
  const snippet = (node) => node ? text.slice(node.start, node.end) : null;
  const loops = new Set(['WhileStatement', 'DoWhileStatement', 'ForStatement', 'ForOfStatement', 'ForInStatement']);
  const functions = new Set(['FunctionDeclaration', 'FunctionExpression', 'ArrowFunctionExpression']);
  const entries = [];
  const visit = (node, ancestors) => {
    if (!node || typeof node.type !== 'string') return;
    if (node.type === 'AwaitExpression' && wanted.has(lineAt(node.start))
      && node.argument?.type === 'NewExpression' && node.argument.callee?.name === 'Promise') {
      const enclosing = [...ancestors].reverse();
      const boundary = enclosing.findIndex((item) => functions.has(item.type));
      const local = boundary < 0 ? enclosing : enclosing.slice(0, boundary);
      const loop = local.find((item) => loops.has(item.type));
      const guards = [];
      const collectGuards = (item, conditions = []) => {
        if (!item || typeof item.type !== 'string' || functions.has(item.type) || loops.has(item.type)) return;
        if (item.type === 'BreakStatement' || item.type === 'ReturnStatement' || item.type === 'ThrowStatement') {
          guards.push({ line: lineAt(item.start), conditions: [...conditions], exit: item.type });
          return;
        }
        if (item.type === 'IfStatement') {
          collectGuards(item.consequent, [...conditions, snippet(item.test)]);
          collectGuards(item.alternate, [...conditions, '!(' + snippet(item.test) + ')']);
          return;
        }
        for (const value of Object.values(item)) {
          if (Array.isArray(value)) for (const child of value) collectGuards(child, conditions);
          else if (value && typeof value === 'object') collectGuards(value, conditions);
        }
      };
      if (loop) collectGuards(loop.body);
      const owner = enclosing.find((item) => functions.has(item.type));
      entries.push({ file, line: lineAt(node.start), functionName: owner?.id?.name ?? null,
        loop: loop ? { type: loop.type, condition: snippet(loop.test), line: lineAt(loop.start), exits: guards } : null,
        expression: snippet(node) });
    }
    const next = [...ancestors, node];
    for (const value of Object.values(node)) {
      if (Array.isArray(value)) for (const child of value) visit(child, next);
      else if (value && typeof value === 'object') visit(value, next);
    }
  };
  visit(tree, []);
  return entries;
}

// executeJavaScriptへ渡すテンプレートは補間を同じ位置の仮値にして解析する。
// 解析できない断片と補間内の候補は未判定のまま返す。
function describeExecutableTemplateContexts(file, text, candidates, describe) {
  const tree = parseAst(text, undefined, file);
  const lineAt = (offset) => text.slice(0, offset).split('\n').length;
  const entries = [], failures = [];
  const visit = (node) => {
    if (!node || typeof node.type !== 'string') return;
    if (node.type === 'CallExpression' && node.callee?.type === 'MemberExpression'
      && node.callee.property?.name === 'executeJavaScript' && node.arguments[0]?.type === 'TemplateLiteral') {
      const template = node.arguments[0];
      const first = lineAt(template.start + 1);
      const last = lineAt(template.end - 1);
      const selected = candidates.filter(({ line }) => line >= first && line <= last);
      if (selected.length) {
        let fragment = text.slice(template.start + 1, template.end - 1);
        for (let i = template.quasis.length - 2; i >= 0; i--) {
          const start = template.quasis[i].end - template.start - 1;
          const end = template.quasis[i + 1].start - template.start - 1;
          // UTF-16の位置を維持するため、サロゲートもコード単位で置換する。
          const masked = fragment.slice(start, end).replace(/[^\r\n]/g, ' ');
          fragment = fragment.slice(0, start) + '0' + masked.slice(1) + fragment.slice(end);
        }
        try {
          for (const entry of describe(file, fragment, selected.map((candidate) => ({ ...candidate, line: candidate.line - first + 1 })))) {
            entries.push({ ...entry, line: entry.line + first - 1, embedded: true,
              ...(entry.loop ? { loop: { ...entry.loop, line: entry.loop.line + first - 1,
                exits: entry.loop.exits.map((exit) => ({ ...exit, line: exit.line + first - 1 })) } } : {}) });
          }
        } catch { failures.push({ first, last }); }
      }
    }
    for (const value of Object.values(node)) {
      if (Array.isArray(value)) for (const child of value) visit(child);
      else if (value && typeof value === 'object') visit(value);
    }
  };
  visit(tree);
  return { entries, failures };
}

export function describeEmbeddedDirectWaitContexts(file, text, candidates) {
  return describeExecutableTemplateContexts(file, text, candidates, describeDirectWaitContexts);
}

export function describeEmbeddedGuiWaitCallContexts(file, text, candidates) {
  return describeExecutableTemplateContexts(file, text, candidates, describeGuiWaitCallContexts);
}

// GUI補助関数の呼出しを構文木から取り出す。注入引数の実体は呼出し元の確認が必要。
export function describeGuiWaitCallContexts(file, text, candidates) {
  const tree = parseAst(text, undefined, file);
  const wanted = new Set(candidates.map(({ line, helper }) => line + ':' + helper));
  const lines = [0];
  for (let i = 0; i < text.length; i++) if (text[i] === '\n') lines.push(i + 1);
  const lineAt = (offset) => {
    let low = 0, high = lines.length;
    while (low + 1 < high) {
      const middle = (low + high) >> 1;
      if (lines[middle] <= offset) low = middle; else high = middle;
    }
    return low + 1;
  };
  const snippet = (node) => node ? text.slice(node.start, node.end) : null;
  const calls = [];
  const functionTypes = new Set(['FunctionDeclaration', 'FunctionExpression', 'ArrowFunctionExpression']);
  const visit = (node, scope, parent) => {
    if (!node || typeof node.type !== 'string') return;
    if (node.type === 'FunctionDeclaration' && node.id) scope.bindings.set(node.id.name,
      { kind: 'function', value: snippet(node) });
    if (node.type === 'VariableDeclarator' && node.id.type === 'Identifier') scope.bindings.set(node.id.name,
      { kind: 'local', value: snippet(node.init) });
    let current = scope;
    if (node.type === 'Program' || node.type === 'BlockStatement' || functionTypes.has(node.type)) {
      const isFunction = functionTypes.has(node.type);
      const name = isFunction ? node.id?.name ?? (parent?.type === 'VariableDeclarator' ? parent.id?.name : null) : null;
      current = { parent: scope, bindings: new Map(), purpose: name ?? scope?.purpose ?? null };
      if (isFunction) for (const param of node.params) {
        const id = param.type === 'AssignmentPattern' ? param.left : param;
        if (id.type === 'Identifier') current.bindings.set(id.name, { kind: 'parameter', value: snippet(param) });
      }
    }
    if (node.type === 'CallExpression' && node.callee.type === 'Identifier') {
      const helper = node.callee.name, line = lineAt(node.start);
      if (wanted.has(line + ':' + helper)) calls.push({ line, helper, scope: current,
        arguments: node.arguments.map(snippet), purpose: current?.purpose });
    }
    for (const value of Object.values(node)) {
      if (Array.isArray(value)) for (const child of value) visit(child, current, node);
      else if (value && typeof value === 'object') visit(value, current, node);
    }
  };
  visit(tree, null, null);
  return calls.map(({ line, helper, scope, arguments: args, purpose }) => {
    let binding = null;
    for (let current = scope; current && !binding; current = current.parent) binding = current.bindings.get(helper) ?? null;
    return { file, line, helper, purpose, arguments: args, binding };
  });
}
