import { createHash, randomUUID } from 'node:crypto';
import { lstat, realpath, readFile, writeFile, rename, unlink } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parsePlanProgress } from './development-progress.js';
import { parseWorkSelectionRules, selectAvailableWork } from './development-work-selection.js';

const root = fileURLToPath(new URL('../', import.meta.url));
const digest = value => createHash('sha256').update(value).digest('hex');
const terminal = state => ['完了', '対象外'].includes(state);
const states = ['候補', '承認済み', '実施中', '保留', '検証済み', '完了', '対象外'];
const paths = ['docs/DEVELOPMENT_PLAN.md', 'docs/DEVELOPMENT_EXECUTION_HISTORY.md'];

function one(source, expression, name) {
  const matches = [...source.matchAll(expression)];
  if (matches.length !== 1) throw new Error(name + 'を一意に特定できません。');
  return matches[0];
}
function selectionBlock(source, archived) {
  return one(source, archived ? /<!-- archived-development-work-selection -->\s*```json\s*([\s\S]*?)```/gu
    : /<!-- development-work-selection -->\s*```json\s*([\s\S]*?)```/gu, '選択条件');
}
function moveRule(source, archived, id, insert) {
  const block = selectionBlock(source, archived);
  const line = new RegExp('^  "' + id + '": \\{[^\\n]*\\},?$', 'gmu');
  let body = block[1];
  if (insert) {
    if (Object.hasOwn(JSON.parse(body), id)) throw new Error('選択条件が重複しています。');
    body = body.replace('{', '{\n  "' + id + '": ' + JSON.stringify(insert) + ',');
  } else {
    const match = one(body, line, '移動する選択条件');
    const value = JSON.parse('{' + match[0].trim().replace(/,$/u, '') + '}')[id];
    body = body.slice(0, match.index) + body.slice(match.index + match[0].length).replace(/^\n/u, '');
    // 最終行の末尾カンマにも対応する。
    body = body.replace(/,\s*\}\s*$/u, '\n}');
    return { source: source.replace(block[0], block[0].replace(block[1], body)), value };
  }
  return source.replace(block[0], block[0].replace(block[1], body));
}

function replaceRule(source, id, rule) {
  const block = selectionBlock(source, false);
  const line = one(block[1], new RegExp('^  "' + id + '": \\{[^\\n]*\\},?$', 'gmu'), '更新する選択条件');
  const replacement = '  "' + id + '": ' + JSON.stringify(rule) + (line[0].endsWith(',') ? ',' : '');
  return source.replace(block[0], block[0].replace(block[1], block[1].replace(line[0], replacement)));
}

// 状態と根拠は呼出側が確定する。文章の意味や承認を推定しない。
export function proposeDevelopmentPlanUpdate(planSource, historySource, request) {
  const { id, state, evidence, date } = request ?? {};
  if (!/^DEV-\d{3,}$/u.test(id ?? '') || !states.includes(state) || typeof evidence !== 'string'
      || !evidence.trim() || /[|\r\n]/u.test(evidence) || !/^\d{4}-\d{2}-\d{2}$/u.test(date ?? '')
      || (terminal(state) && request.rule !== undefined)) {
    throw new TypeError('計画更新のID、状態、根拠、日付が不正です。');
  }
  const newline = planSource.includes('\r\n') ? '\r\n' : '\n';
  let plan = planSource.replaceAll('\r\n', '\n'), history = historySource.replaceAll('\r\n', '\n');
  const before = parsePlanProgress(plan, history);
  const item = before.items.find(entry => entry.id === id);
  if (!item || terminal(item.state)) throw new Error('更新できる現行の計画項目がありません。');
  const row = one(plan, new RegExp('^\\| ' + id + ' [^\\n]*\\|$', 'gmu'), '進捗行');
  const newRow = `| ${id} ${item.title} | ${state} | ${evidence.trim()} |`;
  if (terminal(state)) {
    const detail = one(plan, new RegExp('^### ' + id + ' [^\\n]+\\n[\\s\\S]*?(?=^#{2,3} |^<!-- development-work-selection -->|$(?![\\s\\S]))', 'gmu'), '計画詳細');
    plan = plan.replace(detail[0], '').replace(row[0], '');
    const moved = moveRule(plan, false, id);
    plan = moved.source;
    history = moveRule(history, true, id, moved.value);
    const table = one(history, /^### 開発計画の完了・対象外記録\n[\s\S]*?(?=^\|---[^\n]*\n)/gmu, '履歴進捗表');
    const separator = history.indexOf('\n', table.index + table[0].length) + 1;
    history = history.slice(0, separator) + newRow + '\n' + history.slice(separator);
    history = history.replace('### 開発計画の完了・対象外記録', `<a id="${id.toLowerCase()}"></a>\n\n### ${date} ${id} ${item.title}\n\n${evidence.trim()}\n\n${detail[0].replace(/^### [^\n]+\n/u, '').trim()}\n\n### 開発計画の完了・対象外記録`);
  } else {
    plan = plan.replace(row[0], newRow);
    if (request.rule !== undefined) plan = replaceRule(plan, id, request.rule);
  }
  const after = parsePlanProgress(plan, history);
  selectAvailableWork(after.items, parseWorkSelectionRules(plan, history), 1);
  const restore = (value, original) => original.includes('\r\n') ? value.replaceAll('\n', '\r\n') : value;
  const files = [restore(plan, planSource), restore(history, historySource)];
  return { files, token: digest(JSON.stringify([planSource, historySource, request])), id, state,
    preview: { previousState: item.state, evidence: evidence.trim(),
      action: terminal(state) ? '履歴へ詳細・進捗・選択条件を移動' : '現行の進捗を更新',
      ...(request.rule !== undefined ? { rule: request.rule } : {}) } };
}

async function replaceFile(file, content) {
  const temporary = file + '.' + randomUUID() + '.tmp';
  let created = false;
  try { await writeFile(temporary, content, { flag: 'wx' }); created = true; await rename(temporary, file); }
  finally { if (created) await unlink(temporary).catch(error => { if (error.code !== 'ENOENT') throw error; }); }
}

export async function applyDevelopmentPlanUpdate(read, replace, request, token) {
  const original = await Promise.all(paths.map(read));
  const proposal = proposeDevelopmentPlanUpdate(...original, request);
  if (token !== proposal.token) throw new Error('確認後に計画または入力が変更されました。');
  const written = [];
  try {
    for (let index = 0; index < paths.length; index++) {
      if (await read(paths[index]) !== original[index]) throw new Error('計画が同時に変更されました。');
      if (proposal.files[index] !== original[index]) {
        await replace(paths[index], proposal.files[index]); written.push(index);
      }
    }
  } catch (error) {
    for (const index of written.reverse()) {
      if (await read(paths[index]) !== proposal.files[index]) throw new Error('同時変更のため復元できません。', { cause: error });
      await replace(paths[index], original[index]);
    }
    throw error;
  }
  return { id: proposal.id, state: proposal.state, updated: written.length };
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  try {
    const args = process.argv.slice(2);
    if (args.length && !(args.length === 2 && args[0] === '--apply' && /^[a-f0-9]{64}$/u.test(args[1]))) throw new Error('引数は --apply <確認トークン> です。');
    let input = '';
    for await (const chunk of process.stdin) { input += chunk; if (input.length > 8192) throw new Error('入力が大きすぎます。'); }
    const request = JSON.parse(input);
    const read = async file => {
      if (!paths.includes(file)) throw new Error('対象外の資料です。');
      const absolute = path.join(root, file), info = await lstat(absolute);
      if (!info.isFile() || info.isSymbolicLink() || info.nlink !== 1 || await realpath(absolute) !== absolute) {
        throw new Error('通常の資料ファイルを確認できません。');
      }
      return readFile(absolute, 'utf8');
    };
    const result = args.length ? await applyDevelopmentPlanUpdate(read, (file, value) => replaceFile(path.join(root, file), value), request, args[1])
      : (() => null)();
    if (result) console.log(JSON.stringify(result));
    else {
      const proposal = proposeDevelopmentPlanUpdate(...await Promise.all(paths.map(read)), request);
      console.log(JSON.stringify({ id: proposal.id, state: proposal.state, preview: proposal.preview, token: proposal.token }));
    }
  } catch (error) { process.stderr.write(error.message + '\n'); process.exitCode = 1; }
}
