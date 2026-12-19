import { getRequestedEvaluationItems, requiresFailureHandling, getFailureHandlingSubject, hasRequestedEvaluationDetail } from './verification-criteria.js';

export function isRecoverySectionHeading(heading) {
  return typeof heading === 'string' && /^(?:復旧(?:手順|方針)?|切り戻し(?:手順|方針)?|rollback(?: procedure| plan)?|recovery(?: procedure| plan)?)$/iu.test(heading);
}

export function hasRecoverySectionAction(text) {
  return typeof text === 'string' && /戻(?:す|し|せ|る)|切り戻|復元|再試行|再開|ロールバック|復旧する|代替手段を使用|\b(?:revert|restore|retry|rollback|roll back|recover|resume)\b/iu.test(text);
}

function formatFailureHandling(item, value) {
  const text = value.trim();
  const subject = getFailureHandlingSubject(item);
  // 対象名は実行基盤が付けるため、モデルが繰り返した見出しだけを取り除く。
  const separator = text.search(/[:：]/u);
  if (subject && separator > 0 && separator <= 48 && text.startsWith(subject + 'の検証')) {
    const body = text.slice(separator + 1).trim();
    if (body.includes(subject)) return body;
  }
  return text;
}

const quotedValues = /「(?<corner>[^」\r\n]{1,120})」|『(?<doubleCorner>[^』\r\n]{1,120})』|“(?<curly>[^”\r\n]{1,120})”|"(?<double>[^"]{1,120})"|`(?<tick>[^`\r\n]{1,120})`/gu;
const headingContext = /\b(?:headings?|sections?|section headers?)\b|見出し|章題|セクション名/iu;
const orderContext = /\b(?:in this order|in the requested order)\b|この順|順番に|順に/iu;
const artifactPath = /^(?:[\p{L}\p{N}_.-]+[\\/])*[\p{L}\p{N}_-]+\.[\p{L}\p{N}]{1,12}$/u;
const artifactPathInText = /(?:[\p{L}\p{N}_.-]+[\\/])*[\p{L}\p{N}_-]+\.[A-Za-z0-9]{1,12}(?![A-Za-z0-9_])/gu;

function normalizeArtifactPath(value) {
  return value.replaceAll('\\', '/').replace(/^\.\//u, '');
}

// 明示的な引用を付けた証拠だけ、実ファイルの文字列と照合する。
export function checkArtifactQuoteEvidence(evidence, artifacts) {
  if (!Array.isArray(evidence) || !Array.isArray(artifacts)) throw new TypeError('Invalid artifact quote evidence.');
  const marker = '[[artifact-quote]]';
  return evidence.filter((entry) => {
    if (typeof entry !== 'string' || !entry.includes(marker)) return false;
    const parts = entry.split(marker);
    if (parts.length !== 2) return true;
    let citation;
    try { citation = JSON.parse(parts[1].trim()); } catch { return true; }
    if (!citation || typeof citation.path !== 'string' || typeof citation.quote !== 'string' || !citation.quote.trim()) return true;
    const matches = artifacts.filter((artifact) => typeof artifact?.path === 'string'
      && normalizeArtifactPath(artifact.path) === normalizeArtifactPath(citation.path));
    return matches.length !== 1 || typeof matches[0].content !== 'string' || !matches[0].content.includes(citation.quote);
  });
}

// 別ディレクトリ、追加拡張子、子パスを要求パスと誤認しない。
export function mentionsExactArtifactPath(evidence, path) {
  if (typeof evidence !== 'string' || typeof path !== 'string' || !path) return false;
  const target = normalizeArtifactPath(path);
  if (!target) return false;
  const text = evidence.replaceAll('\\', '/');
  const pathCharacter = /[\p{L}\p{N}_./-]/u;
  let index = text.indexOf(target);
  while (index !== -1) {
    const start = text.slice(Math.max(0, index - 2), index) === './' ? index - 2 : index;
    const before = [...text.slice(0, start)].at(-1);
    const after = text.slice(index + target.length);
    const next = [...after][0];
    // 日本語の文章ではファイル名の直後に助詞が続くことがある。
    const japaneseProse = /^(?:(?:内(?:の|に|で|は|を|が)|の)[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]+(?:が|を|は|に|で)|内の(?=[\s"'「『\x60]))/u.test(after);
    const suffixIsPath = !japaneseProse && next && (next !== '.' ? pathCharacter.test(next)
      : Boolean(after[1] && pathCharacter.test(after[1])));
    if ((!before || !pathCharacter.test(before)) && !suffixIsPath) return true;
    index = text.indexOf(target, index + 1);
  }
  return false;
}

function artifactAction(word) {
  word = word?.toLocaleLowerCase('en-US');
  if (!word) return null;
  if (['delete', 'remove', '削除', '消去'].includes(word)) return 'delete';
  if (['update', 'modify', 'edit', 'fix', 'repair', 'correct', 'patch', '更新', '編集', '修正', '変更'].includes(word)) return 'modify';
  return 'create';
}

function actionForPath(text, match, previous) {
  const prefix = text.slice(Math.max(0, match.index - 100), match.index);
  const direct = /\b(create|write|save|add|generate|produce|update|modify|edit|fix|repair|correct|patch|delete|remove)\b\s+(?:(?:only|the|a|an|new|file|files|named|to)\s+)*[`"'“「『]*$/iu.exec(prefix);
  if (direct) {
    const before = prefix.slice(0, direct.index);
    const forbidden = /\b(?:do not|don't|must not|should not|never|not)\s+$/iu.test(before);
    return { action: artifactAction(direct[1]), forbidden };
  }
  const suffix = text.slice(match.index + match[0].length, match.index + match[0].length + 24);
  const japanese = /^[`"'”」』]*\s*(?:ファイル)?(?:を|の)?(作成|書き|保存|追加|生成|出力|更新|編集|修正|変更|作る|記録|削除|消去)/u.exec(suffix);
  if (japanese) return { action: artifactAction(japanese[1]), forbidden: /^(?:しない|しません|するな)/u.test(suffix.slice(japanese[0].length)) };
  if (previous?.action) {
    const between = text.slice(previous.end, match.index);
    if (/^[`"'”」』]*\s*(?:,\s*(?:and\s+)?|and\s+|&\s*|、\s*|と\s*)[`"'“「『]*$/iu.test(between))
      return { action: previous.action, forbidden: previous.forbidden };
  }
  return null;
}

function collectArtifactActions(text) {
  const actions = [];
  let previous;
  for (const match of text.matchAll(artifactPathInText)) {
    const association = actionForPath(text, match, previous);
    if (association) actions.push({ path: match[0], ...association });
    previous = { end: match.index + match[0].length, ...association };
  }
  return actions;
}

function taskText(task) {
  if (!task || typeof task !== 'object' || Array.isArray(task)) return '';
  const constraints = Array.isArray(task.constraints) ? task.constraints.filter((item) => typeof item === 'string') : [];
  return [typeof task.goal === 'string' ? task.goal : '', ...constraints].join('\n');
}

function requiresImplementationUncertainty(task, headings) {
  const text = taskText(task);
  return headings.some((heading) => /未確認|unknowns|assumptions/iu.test(heading))
    && /実装(?:資料|情報|コード)(?:が|は)?(?:ない|なく|未提供|不足)|(?:no|without|missing)\s+implementation\s+(?:evidence|documentation|details|code)/iu.test(text);
}

// Preserve line positions while excluding fenced examples from structural checks.
function structuralLines(content, state = { fence: null }) {
  return content.split(/\r\n|\n|\r/u).map((line) => {
    const marker = /^ {0,3}(`{3,}|~{3,})(.*)$/u.exec(line);
    if (state.fence) {
      if (marker && marker[1][0] === state.fence.character && marker[1].length >= state.fence.length && !marker[2].trim()) state.fence = null;
      return '';
    }
    if (marker && (marker[1][0] !== '`' || !marker[2].includes('`'))) {
      state.fence = { character: marker[1][0], length: marker[1].length };
      return '';
    }
    return line;
  });
}

function scopedBulletLabels(text) {
  const scopes = [];
  for (const line of text.matchAll(/[^\r\n]+/gu)) {
    if (!/(?:bullet|箇条書き)/iu.test(line[0])) continue;
    const range = /第\s*(\d+)\s*[〜～–-]\s*第?\s*(\d+)\s*(?:見出し|項)/u.exec(line[0]);
    const first = /\bfirst\s+(\d+)\s+headings?\b/iu.exec(line[0]);
    if (!range && !first) continue;
    const labels = [...line[0].matchAll(quotedValues)].map((match) =>
      Object.values(match.groups).find((value) => typeof value === 'string')?.trim())
      .filter((value) => value && /[:：]$/u.test(value));
    const start = range ? Number(range[1]) : 1;
    const end = range ? Number(range[2]) : Number(first[1]);
    if (labels.length && start >= 1 && end >= start && end <= 100) {
      scopes.push({ start, end, labels, textStart: line.index, textEnd: line.index + line[0].length });
    }
  }
  return scopes;
}

function scopedBulletSections(content, headings, scope) {
  const lines = structuralLines(content);
  const found = [];
  for (const [index, line] of lines.entries()) {
    const markdown = /^\s*#{1,6}\s+(.+?)\s*#*\s*$/u.exec(line);
    const value = markdown?.[1].trim() ?? line.trim();
    if (markdown || headings.includes(value)) found.push({ value, index });
  }
  return found.slice(scope.start - 1, scope.end).map((heading) => {
    const next = found.find((item) => item.index > heading.index)?.index ?? lines.length;
    const bullets = lines.slice(heading.index + 1, next)
      .map((line) => /^\s*(?:[-*+]|\d+[.)])\s+(.+?)\s*$/u.exec(line)?.[1]).filter(Boolean);
    return { heading: heading.value, bullets };
  });
}

function headingDistance(left, right) {
  const a = [...left];
  const b = [...right];
  if (Math.abs(a.length - b.length) > 1) return 2;
  let previous = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let i = 1; i <= a.length; i += 1) {
    const current = [i];
    for (let j = 1; j <= b.length; j += 1) {
      current[j] = Math.min(current[j - 1] + 1, previous[j] + 1, previous[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    previous = current;
  }
  return previous[b.length];
}

function parseHeadingLine(line, headings) {
  const match = /^(?<prefix>\s*#{1,6}\s+)?(?<text>.*?)(?<suffix>\s*#*\s*)$/u.exec(line);
  if (!match) return null;
  const text = match.groups.text.trim();
  const exact = headings.find((heading) => heading === text);
  if (exact) return { heading: exact, line };
  const close = headings.filter((heading) => headingDistance(text, heading) === 1);
  if (close.length !== 1) return null;
  return { heading: close[0], line: `${match.groups.prefix ?? ''}${close[0]}${match.groups.suffix ?? ''}` };
}

export function getRequiredArtifactContract(task) {
  const text = taskText(task);
  const scopedLabels = scopedBulletLabels(text);
  const headings = [];
  const bulletLabels = [];
  const paths = [];
  const pathActions = [];
  for (const { path, action, forbidden } of collectArtifactActions(text)) {
    if (forbidden) continue;
    const existing = pathActions.find((item) => normalizeArtifactPath(item.path) === normalizeArtifactPath(path));
    // A newly created file can include subsequent edits in its final content.
    const editsNewFile = existing?.action === 'create' && action === 'modify';
    if (existing && existing.action !== action && !editsNewFile) throw Object.assign(
      new TypeError(`Conflicting explicit artifact operations for ${path}: ${existing.action} and ${action}.`),
      { code: 'ARTIFACT_ACTION_CONFLICT' });
    if (!existing) { paths.push(path); pathActions.push({ path, action }); }
  }
  for (const match of text.matchAll(quotedValues)) {
    const heading = Object.values(match.groups ?? {}).find((value) => typeof value === 'string')?.trim() ?? '';
    if (!heading) continue;
    const surrounding = text.slice(Math.max(0, match.index - 120), Math.min(text.length, match.index + match[0].length + 160));
    if (scopedLabels.some((scope) => match.index >= scope.textStart && match.index < scope.textEnd)
        && /[:：]$/u.test(heading)) continue;
    if (/[:：]$/u.test(heading) && /(?:bullet|箇条書き)/iu.test(surrounding)) {
      if (!bulletLabels.includes(heading)) bulletLabels.push(heading);
      continue;
    }
    if (!headingContext.test(surrounding)) continue;
    const prefix = text.slice(Math.max(0, match.index - 100), match.index);
    if (artifactPath.test(heading) || headings.includes(heading)) continue;
    headings.push(heading);
  }
  if (headings.length === 0) {
    for (const match of text.matchAll(/\bheadings?\s+(?<list>[^.!?\r\n]+)/giu)) {
      const items = match.groups.list.replace(/[「」『』"“”`]/gu, '').split(/\s*,\s*|\s+and\s+|\s*&\s+|；|;|，|、/u);
      for (let item of items) {
        item = item.trim().replace(/^\s*(?:with|including|exactly|the|and)\s+/iu, '').replace(/[:：]+$/u, '').trim();
        if (item && item.length <= 120 && !artifactPath.test(item) && !headings.includes(item)) headings.push(item);
      }
    }
  }
  const lineLimit = /\b(?:at most|up to|maximum of)\s+(\d{1,5})\s+lines?\b|最大\s*(\d{1,5})\s*行|(\d{1,5})\s*行以内/iu.exec(text);
  const maxLines = lineLimit ? Number(lineLimit[1] ?? lineLimit[2] ?? lineLimit[3]) : 0;
  const japaneseSectionBullets = /(?:各見出し(?:の下)?に|見出しごとに)\s*箇条書き(?:を)?\s*(\d{1,5})\s*(?:件|個)/iu.exec(text);
  const totalBulletText = japaneseSectionBullets ? text.replace(japaneseSectionBullets[0], '') : text;
  const bulletLimit = /\bexactly\s+(\d{1,5})\s+bullets?\b|(\d{1,5})\s*箇条書き|箇条書き\s*(\d{1,5})\s*(?:件|個)/iu.exec(totalBulletText);
  const bulletCount = bulletLimit ? Number(bulletLimit[1] ?? bulletLimit[2] ?? bulletLimit[3]) : 0;
  const bulletsPerHeadingMatch = /(?:exactly\s+)?(one|\d{1,5})\s+(?:concise\s+)?bullets?\s+(?:under|beneath|below)\s+each\s+heading|各見出しの下に(?:箇条書きを)?\s*(\d{1,5}|1)\s*(?:件|個)?/iu.exec(text);
  const bulletsPerHeading = japaneseSectionBullets ? Number(japaneseSectionBullets[1]) : bulletsPerHeadingMatch
    ? (bulletsPerHeadingMatch[1]?.toLocaleLowerCase('en-US') === 'one' ? 1 : Number(bulletsPerHeadingMatch[1] ?? bulletsPerHeadingMatch[2])) : 0;
  const unknownHeadings = headings.filter((heading) => /未確認|unknowns|assumptions/iu.test(heading));
  const structuredUnknownsHeading = unknownHeadings.length === 1 && requiresImplementationUncertainty(task, headings)
    ? unknownHeadings[0] : null;
  return { headings, requireOrder: headings.length > 1 && orderContext.test(text), maxLines, bulletLabels,
    bulletCount, bulletsPerHeading, paths, pathActions, ...(structuredUnknownsHeading ? { structuredUnknownsHeading } : {}) };
}

export function canComposeAllArtifactSections(contract, evaluationItems) {
  const headings = contract?.headings?.filter((heading) => heading !== contract.structuredUnknownsHeading) ?? [];
  return Boolean(headings.length && Array.isArray(evaluationItems) && evaluationItems.length >= headings.length
    && !contract.bulletLabels?.length && !contract.bulletCount
    && (!contract.bulletsPerHeading || contract.bulletsPerHeading === 1)
    && headings.every((heading) => !/未確認|unknowns|assumptions/iu.test(heading)));
}

export function normalizeRequiredArtifactChanges(task, result) {
  if (!result || typeof result !== 'object' || Array.isArray(result)) return result;
  const contract = getRequiredArtifactContract(task);
  let source = structuredClone(result);
  if (Object.hasOwn(source, 'artifact_evaluation_sections')) {
    const items = getRequestedEvaluationItems(task);
    const groups = source.artifact_evaluation_sections;
    const headings = contract.headings.filter((heading) => heading !== contract.structuredUnknownsHeading);
    const invalid = () => Object.assign(new TypeError('Each artifact section requires unique requested evaluations.'), {
      code: 'ARTIFACT_EVALUATIONS_INVALID',
    });
    if (!canComposeAllArtifactSections(contract, items) || !groups || typeof groups !== 'object' || Array.isArray(groups)
        || Object.hasOwn(source, 'artifact_sections') || Object.hasOwn(source, 'artifact_evaluations')) throw invalid();
    const missingHeadings = headings.filter(heading => !Array.isArray(groups[heading]) || !groups[heading].length);
    if (missingHeadings.length) {
      throw Object.assign(new TypeError('Include evaluations under each missing heading: ' + missingHeadings.join(' / ')), {
        code: 'ARTIFACT_EVALUATIONS_INVALID', expectedCount: headings.length,
        actualCount: headings.length - missingHeadings.length,
      });
    }
    if (Object.keys(groups).length !== headings.length) throw invalid();
    const supplied = new Set(headings.flatMap(heading => groups[heading].map(entry => entry?.criterion)));
    const missingItems = items.filter(item => !supplied.has(item));
    const evaluations = Object.create(null);
    for (const heading of headings) {
      const entries = groups[heading];
      if (!Array.isArray(entries) || !entries.length || entries.length > items.length) throw invalid();
      for (const entry of entries) {
        if (!entry || typeof entry !== 'object' || !items.includes(entry.criterion)) throw invalid();
        if (Object.hasOwn(evaluations, entry.criterion)) {
          const error = invalid();
          if (missingItems.length) error.message += ' Include missing criteria exactly once: ' + missingItems.join(' / ');
          throw Object.assign(error, { expectedCount: items.length,
            actualCount: Object.keys(evaluations).length + 1, duplicateCount: 1 });
        }
        const { criterion, assessment, conclusion, failure_handling } = entry;
        evaluations[criterion] = { heading, assessment, conclusion,
          ...(requiresFailureHandling(criterion) ? { failure_handling } : {}) };
      }
    }
    if (Object.keys(evaluations).length !== items.length) {
      const error = invalid();
      if (missingItems.length) error.message += ' Include missing criteria exactly once: ' + missingItems.join(' / ');
      throw Object.assign(error, { expectedCount: items.length, actualCount: Object.keys(evaluations).length });
    }
    delete source.artifact_evaluation_sections;
    source.artifact_evaluations = evaluations;
  }
  if (!Object.hasOwn(source, 'artifact_sections') && Object.hasOwn(source, 'artifact_evaluations')
      && canComposeAllArtifactSections(contract, getRequestedEvaluationItems(task))) {
      const headings = contract.headings.filter((heading) => heading !== contract.structuredUnknownsHeading);
      const evaluations = source.artifact_evaluations;
      const missing = headings.filter((heading) => !Object.values(evaluations ?? {}).some((entry) => entry?.heading === heading));
      if (missing.length) {
        throw Object.assign(new Error('Assign an evaluation to each missing substantive heading: ' + missing.join(' / ')), {
          code: 'ARTIFACT_EVALUATION_HEADING_MISSING', expectedCount: headings.length, actualCount: headings.length - missing.length,
          missingHeadings: missing,
        });
      }
    source.artifact_sections = Object.fromEntries(contract.headings
      .filter((heading) => heading !== contract.structuredUnknownsHeading).map((heading) => [heading, '']));
  }
  if (Object.hasOwn(source, 'artifact_sections')) {
    if (Array.isArray(source.file_changes) && source.file_changes.length > 0) {
      throw Object.assign(new TypeError('Executor must return either artifact_sections or file_changes, not both.'), {
        code: 'ARTIFACT_SECTIONS_INVALID',
      });
    }
    if (contract.paths.length !== 1 || contract.pathActions.some(({ action }) => action !== 'create')) {
      throw Object.assign(new TypeError('Structured artifact sections require exactly one explicitly requested create path.'), {
        code: 'ARTIFACT_SECTIONS_UNSUPPORTED',
      });
    }
    const sections = source.artifact_sections;
    if (!sections || typeof sections !== 'object' || Array.isArray(sections)) {
      throw Object.assign(new TypeError('Executor artifact_sections must be an object.'), { code: 'ARTIFACT_SECTIONS_INVALID' });
    }
    // 評価から本文を生成できる節だけ、省略された本文を補う。
    if (!contract.bulletLabels.length && !contract.bulletCount && (!contract.bulletsPerHeading || contract.bulletsPerHeading === 1)) {
      for (const heading of contract.headings) {
        if (heading !== contract.structuredUnknownsHeading && !Object.hasOwn(sections, heading)
            && Object.values(source.artifact_evaluations ?? {}).some((entry) => entry?.heading === heading)) sections[heading] = '';
      }
    }
    if (contract.structuredUnknownsHeading && source.artifact_unknowns !== undefined) {
      const unknowns = source.artifact_unknowns;
      const missingEvidence = unknowns?.missing_evidence;
      const detail = unknowns?.unverified_detail;
      const evidenceNotProvided = missingEvidence === 'implementation_evidence_not_provided';
      if (unknowns?.heading !== contract.structuredUnknownsHeading || Object.hasOwn(sections, unknowns.heading)
          || typeof missingEvidence !== 'string' || /[\r\n]/u.test(missingEvidence)
          || (!evidenceNotProvided && (!/実装(?:資料|情報|コード|の資料)|implementation\s+(?:evidence|documentation|details|code)/iu.test(missingEvidence)
            || !/未提供|不足|ない|なく|不明|missing|unavailable|not provided/iu.test(missingEvidence)))
          || typeof detail !== 'string' || detail.trim().length < 8 || /[\r\n]/u.test(detail)
          || (!evidenceNotProvided && !/未確認|要確認|不明|未検証|確認が必要|unknown|unverified|to be verified|requires? verification/iu.test(detail))) {
        throw Object.assign(new TypeError('Specify the missing implementation evidence and the specific unverified detail in separate single-line fields.'), {
          code: 'ARTIFACT_UNCERTAINTY_INVALID',
        });
      }
      const japanese = /[\p{Script=Hiragana}\p{Script=Katakana}]/u.test(taskText(task));
      sections[unknowns.heading] = evidenceNotProvided
        ? (japanese ? `- 実装資料は未提供。未確認事項：${detail.trim()}` : `- Implementation evidence was not provided. Unverified detail: ${detail.trim()}`)
        : `- ${missingEvidence.trim()} ${detail.trim()}`;
    }
    const keys = Object.keys(sections);
    const missing = contract.headings.filter((heading) => !Object.hasOwn(sections, heading));
    const extra = keys.filter((heading) => !contract.headings.includes(heading));
    if (missing.length || extra.length || keys.length !== contract.headings.length) {
      // 不足節の補完時に、既存の復旧節で操作が欠けていれば同時に再要求する。
      const invalidRecovery = contract.headings.filter((heading) => isRecoverySectionHeading(heading) && !missing.includes(heading)
        && !hasRecoverySectionAction([sections[heading], ...Object.values(source.artifact_evaluations ?? {})
          .filter((entry) => entry?.heading === heading).flatMap((entry) => [entry.assessment, entry.conclusion, entry.failure_handling])]
          .filter((value) => typeof value === 'string').join('\n')));
      const repairHeadings = [...missing, ...invalidRecovery];
      throw Object.assign(new Error(`Executor artifact_sections must contain every exact required heading; missing: ${missing.join(', ') || 'none'}.`), {
        code: 'ARTIFACT_SECTIONS_MISSING', missingHeadings: repairHeadings,
      });
    }
    const evaluationItems = getRequestedEvaluationItems(task);
    const substantiveHeadings = contract.headings.filter((heading) => !/未確認|unknowns|assumptions/iu.test(heading));
    const evaluations = source.artifact_evaluations;
    if (evaluationItems.length && substantiveHeadings.length && evaluations === undefined) {
      throw Object.assign(new TypeError('Structured artifacts require individual evaluations.'), {
        code: 'ARTIFACT_EVALUATIONS_INVALID',
      });
    }
    if (evaluations !== undefined) {
      const invalid = () => Object.assign(new TypeError('Return one evaluation for each requested item.'), {
        code: 'ARTIFACT_EVALUATIONS_INVALID',
      });
      if (!evaluations || typeof evaluations !== 'object' || Array.isArray(evaluations)
          || Object.keys(evaluations).length !== evaluationItems.length) throw invalid();
      const singleLine = (value) => typeof value === 'string' && value.trim().length >= 8 && !/[\r\n]/u.test(value);
      const problems = [];
      for (const item of evaluationItems) {
        const entry = evaluations[item];
        const fields = [];
        if (!substantiveHeadings.includes(entry?.heading)) fields.push('heading');
        if (!singleLine(entry?.assessment)) fields.push('assessment');
        if (!singleLine(entry?.conclusion)) fields.push('conclusion');
        const subject = getFailureHandlingSubject(item);
        if (requiresFailureHandling(item) && (!singleLine(entry?.failure_handling)
            || (subject && !entry.failure_handling.toLocaleLowerCase('en-US').includes(subject.toLocaleLowerCase('en-US'))))) fields.push('failure_handling');
        if (fields.length) problems.push(item + ': ' + fields.join(', '));
      }
      if (problems.length) {
        throw Object.assign(new TypeError('Correct these evaluation fields: ' + problems.join(' / ')
          + '. Use substantive headings and single-line text; name the checked subject in failure_handling.'), {
          code: 'ARTIFACT_EVALUATIONS_INVALID',
        });
      }
      const normalizedAssessments = evaluationItems.map((item) => evaluations[item].assessment.trim()
        .replace(/[\s。.!！?？]+/gu, ''));
      if (new Set(normalizedAssessments).size !== normalizedAssessments.length) {
        throw Object.assign(new Error('Each requested item needs a distinct assessment. Do not repeat another item\'s assessment.'), {
          code: 'ARTIFACT_EVALUATION_DUPLICATE',
        });
      }
      const missingDetails = evaluationItems.filter((item) => !hasRequestedEvaluationDetail(item,
        `${evaluations[item].assessment} ${evaluations[item].conclusion}`,
        { implementationEvidenceUnavailable: Boolean(contract.structuredUnknownsHeading) }));
      if (missingDetails.length) {
        throw Object.assign(new TypeError('Specify the requested records, external interfaces or operational procedures and their checks. '
          + 'When implementation evidence is missing, describe checks conditionally without claiming completion: '
          + missingDetails.join(' / ')), { code: 'ARTIFACT_EVALUATION_DETAIL_MISSING', missingEvaluationItems: missingDetails });
      }
    }
    const lines = [];
    for (const heading of contract.headings) {
      const body = sections[heading];
      const canCompose = evaluationItems.some((item) => evaluations?.[item]?.heading === heading)
        && !contract.bulletLabels.length && !contract.bulletCount
        && (!contract.bulletsPerHeading || contract.bulletsPerHeading === 1);
      if (typeof body !== 'string' || (!body.trim() && !canCompose)) {
        throw Object.assign(new TypeError(`Executor artifact section is empty: ${heading}`), { code: 'ARTIFACT_SECTION_EMPTY' });
      }
      const bodyLines = body.trim() ? body.replace(/\r\n|\r/gu, '\n').split('\n').map((line) => line.trimEnd()) : ['-'];
      const additions = evaluationItems.filter((item) => evaluations?.[item]?.heading === heading)
        .map((item) => `${item}：${evaluations[item].assessment.trim()} ${evaluations[item].conclusion.trim()}`
          + (requiresFailureHandling(item) ? ` ${formatFailureHandling(item, evaluations[item].failure_handling)}` : ''));
      if (additions.length) {
        let index = bodyLines.findLastIndex((line) => /^\s*(?:[-*+]|\d+[.)])\s+\S/u.test(line));
        if (index < 0) index = bodyLines.findLastIndex((line) => line.trim());
        bodyLines[index] += ` ${additions.map((text) => /[。.!?！？]$/u.test(text) ? text : `${text}。`).join(' ')}`;
      }
      if (isRecoverySectionHeading(heading) && !hasRecoverySectionAction(bodyLines.join('\n'))) {
        throw Object.assign(new TypeError('Specify a restoration, rollback or resumption action in the recovery section: ' + heading), {
          code: 'ARTIFACT_SECTION_ACTION_MISSING', heading,
        });
      }
      lines.push(heading, ...bodyLines);
    }
    delete source.artifact_sections;
    delete source.artifact_evaluations;
    delete source.artifact_unknowns;
    delete source.artifact_evidence;
    source.file_changes = [{ path: contract.paths[0], action: 'create',
      base_hash: 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
      operations: [{ op: 'insert', count: 0, lines }] }];
  }
  if (!Array.isArray(source.file_changes)) return source;
  if (!contract.headings.length || (!contract.bulletsPerHeading && !contract.requireOrder)) return source;
  const pathIsTarget = (path) => !contract.paths.length
    || contract.paths.some((item) => normalizeArtifactPath(item) === normalizeArtifactPath(path));
  const fileChanges = source.file_changes.map((change) => {
    if (!change || typeof change !== 'object' || change.action === 'delete' || !pathIsTarget(change.path)
        || !Array.isArray(change.operations)) return structuredClone(change);
    let currentHeading = null;
    let bulletsInSection = 0;
    const structure = { fence: null };
    const operations = change.operations.map((operation) => {
      if (!operation || !Array.isArray(operation.lines) || !['insert', 'replace'].includes(operation.op)) return structuredClone(operation);
      const structural = structuralLines(operation.lines.join('\n'), structure);
      const lines = operation.lines.map((line, index) => {
        if (!structural[index]) return line;
        const heading = parseHeadingLine(line, contract.headings);
        if (heading) {
          currentHeading = heading.heading;
          bulletsInSection = 0;
          return heading.line;
        }
        if (/^\s*#{1,6}\s+/u.test(line)) {
          currentHeading = null;
          bulletsInSection = 0;
          return line;
        }
        if (!currentHeading || !contract.bulletsPerHeading || !line.trim()) return line;
        if (/^\s*(?:[-*+]|\d+[.)])\s+/u.test(line)) {
          bulletsInSection += 1;
          return line;
        }
        if (bulletsInSection === 0) {
          bulletsInSection += 1;
          return `- ${line.trim()}`;
        }
        return line;
      });
      return { ...structuredClone(operation), lines };
    });
    return { ...structuredClone(change), operations };
  });
  return { ...source, file_changes: fileChanges };
}

export function getRequiredArtifactHeadings(task) {
  const { headings, requireOrder } = getRequiredArtifactContract(task);
  return { headings, requireOrder };
}

function normalizedHeadings(content, required) {
  const found = [];
  for (const [index, line] of structuralLines(content).entries()) {
    let value = line.trim();
    const markdownHeading = /^#{1,6}\s+(.+?)\s*#*\s*$/u.exec(value);
    if (markdownHeading) value = markdownHeading[1].trim();
    if (required.includes(value)) found.push({ value, index });
  }
  return found;
}

function sectionEnd(lines, start, headings) {
  for (let index = start; index < lines.length; index += 1) {
    if (/^\s*#{1,6}\s+/u.test(lines[index]) || headings.includes(lines[index].trim())) return index;
  }
  return lines.length;
}

export function assertRequiredArtifactHeadings(task, artifacts, { excludedPaths = [] } = {}) {
  const contract = getRequiredArtifactContract(task);
  if (contract.headings.length === 0) return true;
  if (!Array.isArray(artifacts)) throw new TypeError('Proposed artifacts must be an array.');
  const candidates = artifacts.filter((artifact) => artifact && typeof artifact === 'object'
    && typeof artifact.path === 'string' && typeof artifact.content === 'string');
  const activePaths = contract.paths.filter((path) => !excludedPaths.some((excluded) => normalizeArtifactPath(path) === normalizeArtifactPath(excluded)));
  if (contract.paths.length > 0 && activePaths.length === 0) return true;
  const matchingCandidates = activePaths.length
    ? candidates.filter((artifact) => activePaths.some((path) => normalizeArtifactPath(path) === normalizeArtifactPath(artifact.path)))
    : candidates;
  let bestMissing = contract.headings;
  for (const artifact of matchingCandidates) {
    const found = normalizedHeadings(artifact.content, contract.headings);
    const names = new Set(found.map(({ value }) => value));
    const missing = contract.headings.filter((heading) => !names.has(heading));
    if (missing.length < bestMissing.length) bestMissing = missing;
    if (missing.length > 0) continue;
    if (contract.requireOrder) {
      const positions = contract.headings.map((heading) => found.find(({ value }) => value === heading)?.index ?? -1);
      if (positions.some((position, index) => index > 0 && position <= positions[index - 1])) {
        throw Object.assign(new Error(`Explicit artifact headings must appear in the requested order: ${contract.headings.join(', ')}`), {
          code: 'ARTIFACT_HEADINGS_ORDER_INVALID',
        });
      }
    }
    return true;
  }
  const detail = candidates.length ? bestMissing.join(', ') : contract.headings.join(', ');
  throw Object.assign(new Error(`Executor output is missing explicitly requested artifact heading(s): ${detail}`), {
    code: 'ARTIFACT_HEADINGS_MISSING',
  });
}

export function assertRequiredArtifactContract(task, artifacts, { excludedPaths = [] } = {}) {
  const contract = getRequiredArtifactContract(task);
  const scopedLabels = scopedBulletLabels(taskText(task));
  assertRequiredArtifactHeadings(task, artifacts, { excludedPaths });
  if (!Array.isArray(artifacts)) throw new TypeError('Proposed artifacts must be an array.');
  const candidates = artifacts.filter((artifact) => artifact && typeof artifact === 'object'
    && typeof artifact.path === 'string' && typeof artifact.content === 'string');
  const normalizedAvailablePaths = new Set(candidates.map((artifact) => normalizeArtifactPath(artifact.path)));
  const activePaths = contract.paths.filter((path) => !excludedPaths.some((excluded) => normalizeArtifactPath(path) === normalizeArtifactPath(excluded)));
  const missingPaths = activePaths.filter((path) => !normalizedAvailablePaths.has(normalizeArtifactPath(path)));
  if (missingPaths.length) {
    throw Object.assign(new Error(`Executor output is missing explicitly requested artifact path(s): ${missingPaths.join(', ')}`), {
      code: 'ARTIFACT_PATH_MISSING',
    });
  }
  const requireUncertainty = requiresImplementationUncertainty(task, contract.headings);
  const requireRecovery = contract.headings.some(isRecoverySectionHeading);
  const reviewItems = contract.paths.length === 1 && contract.headings.length
    && contract.pathActions[0]?.action === 'create' ? getRequestedEvaluationItems(task) : [];
  if (!contract.maxLines && !contract.bulletLabels.length && !contract.bulletCount && !contract.bulletsPerHeading && !scopedLabels.length && !requireUncertainty && !reviewItems.length && !requireRecovery) return true;
  if (contract.paths.length > 0 && activePaths.length === 0) return true;
  const targets = contract.paths.length
    ? candidates.filter((artifact) => activePaths.some((path) => normalizeArtifactPath(path) === normalizeArtifactPath(artifact.path)))
    : candidates;
  for (const artifact of targets) {
    const lines = structuralLines(artifact.content);
    if (requireRecovery) {
      for (const heading of normalizedHeadings(artifact.content, contract.headings).filter(({ value }) => isRecoverySectionHeading(value))) {
        const section = lines.slice(heading.index + 1, sectionEnd(lines, heading.index + 1, contract.headings)).join('\n');
        if (!hasRecoverySectionAction(section)) {
          throw Object.assign(new TypeError('Specify a restoration, rollback or resumption action in the recovery section: ' + heading.value), {
            code: 'ARTIFACT_SECTION_ACTION_MISSING', heading: heading.value,
          });
        }
      }
    }
    if (reviewItems.length) {
      const headings = normalizedHeadings(artifact.content, contract.headings);
      const excludedLines = new Set(headings.map((heading) => heading.index));
      for (const heading of headings.filter(({ value }) => /未確認|unknowns|assumptions/iu.test(value))) {
        const end = sectionEnd(lines, heading.index + 1, contract.headings);
        for (let index = heading.index + 1; index < end; index += 1) excludedLines.add(index);
      }
      const body = lines.filter((_, index) => !excludedLines.has(index)).join('\n');
      // 読点などで並べた対象名だけでは、各対象の評価内容を確認できない。
      const escapePattern = (value) => value.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&');
      const names = [...reviewItems].sort((a, b) => b.length - a.length).map(escapePattern).join('|');
      const nameList = new RegExp('(?:' + names + ')(?:\\s*(?:、|，|,|及び|および|と|や|\\band\\b|\\bor\\b)\\s*(?:' + names + '))+', 'giu');
      const individualText = body.replace(nameList, '');
      const missing = reviewItems.filter((item) => /^[A-Za-z]/u.test(item)
        ? !new RegExp('(?<![A-Za-z])' + escapePattern(item) + '(?![A-Za-z])', 'iu').test(individualText)
        : !individualText.includes(item));
      if (missing.length) {
        throw Object.assign(new Error('Include an individual discussion of each explicitly requested evaluation item in the section bodies: '
          + missing.join(', ') + '. A list of names alone does not count.'),
        { code: 'ARTIFACT_EVALUATION_ITEMS_MISSING', missingEvaluationItems: missing });
      }
      // 直接のファイル変更にも、構造化評価と同じ具体性の検査を適用する。
      const mentions = [...individualText.matchAll(new RegExp(names, 'giu'))];
      const missingDetails = !requireUncertainty ? [] : reviewItems.filter((item) => !mentions.some((mention, index) => {
        if (mention[0].toLocaleLowerCase('en-US') !== item.toLocaleLowerCase('en-US')) return false;
        const next = mentions.slice(index + 1).find((match) => match[0].toLocaleLowerCase('en-US') !== item.toLocaleLowerCase('en-US'));
        const detail = individualText.slice(mention.index, next?.index ?? individualText.length);
        return hasRequestedEvaluationDetail(item, detail, { implementationEvidenceUnavailable: requireUncertainty });
      }));
      if (missingDetails.length) {
        throw Object.assign(new Error('Specify concrete checks for the requested evaluation items: ' + missingDetails.join(' / ')), {
          code: 'ARTIFACT_EVALUATION_TEXT_DETAIL_MISSING', missingEvaluationItems: missingDetails,
        });
      }
    }
    if (requireUncertainty) {
      const heading = normalizedHeadings(artifact.content, contract.headings)
        .find(({ value }) => /未確認|unknowns|assumptions/iu.test(value));
      const section = heading ? lines.slice(heading.index + 1, sectionEnd(lines, heading.index + 1, contract.headings)).join('\n') : '';
      if (!/実装(?:資料|情報|コード|の資料)|implementation\s+(?:evidence|documentation|details|code)/iu.test(section)
          || !/未確認|要確認|不明|未検証|確認が必要|unknown|unverified|to be verified|requires? verification/iu.test(section)) {
        throw Object.assign(new Error('The requested unknowns section must name the missing implementation evidence and an unverified detail. '
          + 'For Japanese, use wording such as「実装資料は未提供。対象の仕様は未確認。」with the actual detail requested.'),
          { code: 'ARTIFACT_UNCERTAINTY_MISSING' });
      }
    }
    const bulletItems = lines.filter((line) => /^\s*(?:[-*+]|\d+[.)])\s+/u.test(line));
    for (const scope of scopedLabels) {
      for (const section of scopedBulletSections(artifact.content, contract.headings, scope)) {
        if (section.bullets.some((bullet) => !scope.labels.some((label) => bullet.startsWith(label)))) {
          throw Object.assign(new Error(`Artifact section ${section.heading} requires bullet label: ${scope.labels.join(', ')}.`), {
            code: 'ARTIFACT_BULLET_LABEL_INVALID',
          });
        }
      }
    }
    if (contract.maxLines > 0 && lines.length > contract.maxLines) {
      throw Object.assign(new RangeError(`Explicit artifact exceeds the ${contract.maxLines}-line limit: ${artifact.path}`), {
        code: 'ARTIFACT_LINE_LIMIT_EXCEEDED',
      });
    }
    if (contract.bulletLabels.length) {
      for (const line of bulletItems) {
        const bullet = /^\s*(?:[-*+]|\d+[.)])\s+(.+?)\s*$/u.exec(line);
        if (bullet && !contract.bulletLabels.some((label) => bullet[1].startsWith(label))) {
          throw Object.assign(new Error(`Every artifact bullet must start with one of the required labels: ${contract.bulletLabels.join(', ')}`), {
            code: 'ARTIFACT_BULLET_LABEL_INVALID',
          });
        }
      }
    }
    if (contract.bulletCount > 0 && bulletItems.length !== contract.bulletCount) {
      throw Object.assign(new Error(`Explicit artifact requires exactly ${contract.bulletCount} bullet items: ${artifact.path}`), {
        code: 'ARTIFACT_BULLET_COUNT_INVALID',
      });
    }
    if (contract.bulletsPerHeading > 0) {
      const found = normalizedHeadings(artifact.content, contract.headings);
      for (let index = 0; index < found.length; index += 1) {
        const start = found[index].index + 1;
        const end = sectionEnd(lines, start, contract.headings);
        const count = lines.slice(start, end).filter((line) => /^\s*(?:[-*+]|\d+[.)])\s+/u.test(line)).length;
        if (count !== contract.bulletsPerHeading) {
          throw Object.assign(new Error(`Each requested heading must contain exactly ${contract.bulletsPerHeading} bullet item(s): ${found[index].value}`), {
            code: 'ARTIFACT_SECTION_BULLET_COUNT_INVALID',
          });
        }
      }
    }
  }
  return true;
}

export function createRequiredArtifactEvidence(task, artifacts, { excludedPaths = [] } = {}) {
  const contract = getRequiredArtifactContract(task);
  assertRequiredArtifactContract(task, artifacts, { excludedPaths });
  const activePaths = contract.paths.filter((path) => !excludedPaths.some((excluded) => normalizeArtifactPath(path) === normalizeArtifactPath(excluded)));
  const targets = contract.paths.length
    ? artifacts.filter((artifact) => activePaths.some((path) => normalizeArtifactPath(path) === normalizeArtifactPath(artifact.path)))
    : artifacts;
  const records = [];
  for (const [index, path] of activePaths.entries()) {
    records.push({ criterionId: `artifact-path-${index + 1}`,
      evidence: `${path}: requested artifact exists and its current text is readable.` });
  }
  const headingArtifact = targets.find((artifact) => {
    const headings = normalizedHeadings(artifact.content, contract.headings);
    return contract.headings.every((heading) => headings.some((item) => item.value === heading));
  });
  if (headingArtifact) {
    const lines = structuralLines(headingArtifact.content);
    const positions = new Map();
    for (const [index, line] of lines.entries()) {
      const value = line.trim().replace(/^#{1,6}\s+/u, '').replace(/\s*#*$/u, '').trim();
      if (contract.headings.includes(value) && !positions.has(value)) positions.set(value, index + 1);
    }
    for (const [index, heading] of contract.headings.entries()) {
      records.push({ criterionId: `artifact-heading-${index + 1}`,
        evidence: `${headingArtifact.path}: required heading "${heading}" appears at exact line ${positions.get(heading)}: "${lines[positions.get(heading) - 1].trim()}".` });
    }
    if (contract.requireOrder) {
      const order = contract.headings.map((heading) => `${heading} line ${positions.get(heading)}`).join(' precedes ');
      records.push({ criterionId: 'artifact-heading-order', evidence: `${headingArtifact.path}: required heading order is ${order}.` });
    }
  }
  for (const [index, artifact] of targets.entries()) {
    const lines = structuralLines(artifact.content);
    const bullets = lines.filter((line) => /^\s*(?:[-*+]|\d+[.)])\s+/u.test(line));
    if (requiresImplementationUncertainty(task, contract.headings)) {
      records.push({ criterionId: `artifact-implementation-unknowns${targets.length > 1 ? `-${index + 1}` : ''}`,
        evidence: `${artifact.path}: the requested unknowns section identifies missing implementation evidence.` });
    }
    for (const [scopeIndex, scope] of scopedBulletLabels(taskText(task)).entries()) {
      for (const [sectionIndex, section] of scopedBulletSections(artifact.content, contract.headings, scope).entries()) {
        records.push({ criterionId: `artifact-scoped-bullet-label-${scopeIndex + 1}${targets.length > 1 ? `-${index + 1}` : ''}-${sectionIndex + 1}`,
          evidence: `${artifact.path}: heading ${section.heading} has ${section.bullets.length} bullet items with label ${scope.labels.join(' or ')}.` });
      }
    }
    if (contract.maxLines > 0) records.push({ criterionId: `artifact-line-limit${targets.length > 1 ? `-${index + 1}` : ''}`,
      evidence: `${artifact.path}: ${lines.length} lines; requirement at most ${contract.maxLines} lines.` });
    if (contract.bulletLabels.length) records.push({ criterionId: `artifact-bullet-labels${targets.length > 1 ? `-${index + 1}` : ''}`,
      evidence: `${artifact.path}: ${bullets.length} bullet items; all begin with one of ${contract.bulletLabels.join(', ')}.` });
    if (contract.bulletCount > 0) records.push({ criterionId: `artifact-bullet-count${targets.length > 1 ? `-${index + 1}` : ''}`,
      evidence: `${artifact.path}: ${bullets.length} bullet items; requirement exactly ${contract.bulletCount}.` });
    if (contract.bulletsPerHeading > 0) {
      const found = normalizedHeadings(artifact.content, contract.headings);
      for (const [headingIndex, heading] of contract.headings.entries()) {
        const section = found.find((item) => item.value === heading);
        if (!section) continue;
        const end = sectionEnd(lines, section.index + 1, contract.headings);
        const count = lines.slice(section.index + 1, end).filter((line) => /^\s*(?:[-*+]|\d+[.)])\s+/u.test(line)).length;
        const artifactSuffix = targets.length > 1 ? `-${index + 1}` : '';
        records.push({ criterionId: `artifact-section-bullets${artifactSuffix}-${headingIndex + 1}`,
          evidence: `${artifact.path}: heading ${heading} contains ${count} bullet item${count === 1 ? '' : 's'}; requirement ${contract.bulletsPerHeading}.` });
      }
    }
  }
  return records;
}

export function assertRequiredArtifactChanges(task, changes) {
  const forbidden = collectArtifactActions(taskText(task)).filter((item) => item.forbidden);
  if (forbidden.length && Array.isArray(changes)) {
    for (const change of changes) {
      if (typeof change?.path !== 'string') continue;
      if (forbidden.some((item) => normalizeArtifactPath(item.path).toLocaleLowerCase('en-US') === normalizeArtifactPath(change.path).toLocaleLowerCase('en-US')
          && (item.action === 'modify' || item.action === change.action))) {
        throw Object.assign(new Error(`Executor attempted a prohibited operation on ${change.path}.`), {
          code: 'ARTIFACT_ACTION_FORBIDDEN',
        });
      }
    }
  }
  const contract = getRequiredArtifactContract(task);
  if (!contract.paths.length) return true;
  if (!Array.isArray(changes)) throw new TypeError('Executor file changes must be an array.');
  if (changes.length !== contract.paths.length) {
    throw Object.assign(new Error(`Executor must return exactly ${contract.paths.length} file change(s) for the explicitly requested artifact paths.`), {
      code: 'ARTIFACT_CHANGE_COUNT_INVALID', expectedCount: contract.paths.length, actualCount: changes.length,
    });
  }
  const normalized = changes.map((change) => ({
    path: typeof change?.path === 'string' ? normalizeArtifactPath(change.path) : '', action: change?.action,
  }));
  if (new Set(normalized.map((change) => change.path)).size !== normalized.length) {
    throw Object.assign(new Error('Executor returned duplicate changes for an explicitly requested artifact path.'), {
      code: 'ARTIFACT_CHANGE_DUPLICATE_PATH', duplicateCount: normalized.length - new Set(normalized.map((change) => change.path)).size,
    });
  }
  for (const requestedPath of contract.paths) {
    const change = normalized.find((item) => item.path === normalizeArtifactPath(requestedPath));
    if (!change) throw Object.assign(new Error(`Executor omitted an explicitly requested artifact path: ${requestedPath}`), {
      code: 'ARTIFACT_PATH_MISSING',
    });
    const requested = contract.pathActions.find((item) => normalizeArtifactPath(item.path) === normalizeArtifactPath(requestedPath));
    if (requested && requested.action !== change.action) {
      throw Object.assign(new Error(`Executor used the wrong operation for ${requestedPath}; expected ${requested.action}.`), {
        code: 'ARTIFACT_ACTION_INVALID',
      });
    }
  }
  return true;
}
