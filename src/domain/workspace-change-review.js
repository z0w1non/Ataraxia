const hash = (value) => typeof value === 'string' && /^[0-9a-f]{64}$/u.test(value);
const commandId = (value) => typeof value === 'string' && /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/u.test(value);
const safePath = (value) => typeof value === 'string' && value.length > 0 && value.length <= 1024
  && !/^[\\/]|^[A-Za-z]:|[\x00-\x1f\x7f<>:"|?*\\]/u.test(value)
  && value.split('/').every((part) => part && part !== '.' && part !== '..' && !/[. ]$/u.test(part)
    && !/^(?:CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])(?:\..*)?$/iu.test(part)
    && part.toLowerCase() !== '.ataraxia-run-journal.json');
const count = (value) => value === null || (Number.isSafeInteger(value) && value >= 0 && value <= 1_048_576);
const lineNumber = (value) => Number.isSafeInteger(value) && value >= 1 && value <= 1_048_577;

// 離れた変更を別範囲として示す。大きな差分では計算量を制限する。
function changedLineRanges(left, right, start, end) {
  const n = left.length - start - end, m = right.length - start - end;
  if (!n && !m) return [];
  const whole = () => [{ beforeStart: start + 1, afterStart: start + 1, removed: n, added: m }];
  if (n > 256 || m > 256) return whole();
  const lengths = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) {
    lengths[i][j] = left[start + i] === right[start + j] ? lengths[i + 1][j + 1] + 1
      : Math.max(lengths[i + 1][j], lengths[i][j + 1]);
  }
  const ranges = [];
  let i = 0, j = 0, range;
  while (i < n || j < m) {
    if (i < n && j < m && left[start + i] === right[start + j]) {
      range = undefined; i++; j++; continue;
    }
    if (!range) {
      range = { beforeStart: start + i + 1, afterStart: start + j + 1, removed: 0, added: 0 };
      ranges.push(range);
      if (ranges.length > 32) return whole();
    }
    if (i < n && (j === m || lengths[i + 1][j] >= lengths[i][j + 1])) { range.removed++; i++; }
    else { range.added++; j++; }
  }
  return ranges;
}

// 内容は保存せず、共通の先頭・末尾行を除いた範囲の行数を返す。
function changedLineCounts(before, after) {
  try {
    const decoder = new TextDecoder('utf-8', { fatal: true });
    const lines = (bytes) => bytes?.length ? decoder.decode(bytes).split(/\r\n|\n|\r/u) : [];
    const left = lines(before), right = lines(after);
    let start = 0, end = 0;
    while (start < left.length && start < right.length && left[start] === right[start]) start++;
    while (end < left.length - start && end < right.length - start
      && left[left.length - 1 - end] === right[right.length - 1 - end]) end++;
    const ranges = changedLineRanges(left, right, start, end);
    return { startLine: start + 1, removedLines: ranges.reduce((sum, range) => sum + range.removed, 0),
      addedLines: ranges.reduce((sum, range) => sum + range.added, 0), ranges };
  } catch { return { startLine: null, removedLines: null, addedLines: null, ranges: null }; }
}

export function projectWorkspaceChangeReview(value) {
  if (!value || !Array.isArray(value.files) || value.files.length > 100
      || !Array.isArray(value.commandIds) || value.commandIds.length > 64 || !value.commandIds.every(commandId)) return null;
  const files = [];
  for (const file of value.files) {
    if (!file || !safePath(file.path) || !['create', 'modify', 'delete'].includes(file.action)
      || !count(file.removedLines) || !count(file.addedLines)
      || (file.startLine !== undefined && file.startLine !== null && !lineNumber(file.startLine))
      || (file.ranges !== undefined && file.ranges !== null && (!Array.isArray(file.ranges) || file.ranges.length > 32
        || !file.ranges.every((range) => range && typeof range === 'object'
          && Object.keys(range).every((key) => ['beforeStart', 'afterStart', 'removed', 'added'].includes(key))
          && lineNumber(range.beforeStart) && lineNumber(range.afterStart)
          && Number.isSafeInteger(range.removed) && count(range.removed)
          && Number.isSafeInteger(range.added) && count(range.added) && range.removed + range.added > 0))) 
      || !(hash(file.beforeHash) || (file.action === 'create' && file.beforeHash === ''))
      || !(hash(file.afterHash) || (file.action === 'delete' && file.afterHash === ''))) return null;
    const { path, action, removedLines, addedLines, beforeHash, afterHash } = file;
    files.push({ path, action, ...(file.startLine === undefined ? {} : { startLine: file.startLine }),
      ...(file.ranges === undefined ? {} : { ranges: file.ranges === null ? null : file.ranges.map(({ beforeStart, afterStart, removed, added }) =>
        ({ beforeStart, afterStart, removed, added })) }), removedLines, addedLines, beforeHash, afterHash });
  }
  return { files, commandIds: [...value.commandIds] };
}

export function createWorkspaceChangeReview(plan, commands) {
  const files = plan.filter((item) => item.beforeExists !== item.afterExists || item.beforeHash !== item.afterHash)
    .map((item) => ({ path: item.relativePath, action: !item.beforeExists ? 'create' : !item.afterExists ? 'delete' : 'modify',
      ...changedLineCounts(item.beforeBytes, item.afterBytes), beforeHash: item.beforeExists ? item.beforeHash : '',
      afterHash: item.afterExists ? item.afterHash : '' }));
  const review = projectWorkspaceChangeReview({ files, commandIds: commands.map((command) => command.id) });
  if (!review) throw new TypeError('変更確認情報が不正です。');
  return review;
}
