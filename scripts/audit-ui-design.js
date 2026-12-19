import { readFile, readdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const UI_DESIGN_RULES = Object.freeze(['layout', 'theme', 'controls', 'accessibility', 'interaction']);
export const UI_AUDIT_SURFACES = Object.freeze(['projects', 'conversation', 'settings', 'dialogs', 'menus']);
export const UI_RULE_OBSERVATIONS = Object.freeze({
  layout: Object.freeze(['通常幅', '狭幅', '拡大']),
  theme: Object.freeze(['ライト', 'ダーク'].flatMap((theme) =>
    ['通常', 'ホバー', '選択', '無効', '押下'].map((state) => theme + '/' + state))),
  controls: Object.freeze(['共有外観', '操作状態', '例外']),
  accessibility: Object.freeze(['名前', 'キーボード移動', 'フォーカス復帰']),
  interaction: Object.freeze(['正常', '取消', '失敗', '再表示']),
});

export function parseUiAuditArguments(args) {
  if (args.length === 0) return {};
  if (args.length === 2 && args[0] === '--render-evidence' && typeof args[1] === 'string'
      && args[1].trim() && !args[1].startsWith('--')) return { renderEvidence: args[1] };
  throw new TypeError('描画証拠は --render-evidence <ファイル> で指定してください。');
}

export function evaluateUiSurfaceAudit(checks) {
  if (!Array.isArray(checks)) throw new TypeError('画面別の監査項目が必要です。');
  const seen = new Set(), pending = [];
  const nonempty = (value) => typeof value === 'string' && value.trim().length > 0;
  for (const check of checks) {
    if (!UI_AUDIT_SURFACES.includes(check?.screen) || !UI_DESIGN_RULES.includes(check.rule)
      || !['適合', '不適合', '未確認', '対象外'].includes(check.status)) {
      throw new TypeError('画面別の監査項目が不正です。');
    }
    const key = `${check.screen}/${check.rule}`;
    if (seen.has(key)) throw new TypeError('画面別の監査項目が重複しています。 ' + key);
    seen.add(key);
    if (check.status === '適合' && !nonempty(check.evidence)) throw new TypeError('適合には画面別の証拠が必要です。 ' + key);
    if (check.status === '適合') {
      const required = UI_RULE_OBSERVATIONS[check.rule];
      const observations = check.observations;
      if (!Array.isArray(observations) || observations.length !== required.length
        || new Set(observations.map((item) => item?.dimension)).size !== required.length
        || !observations.some((item) => nonempty(item?.evidence))
        || observations.some((item) => !required.includes(item?.dimension)
          || (!nonempty(item.evidence) && !nonempty(item.not_applicable_reason)))) {
        throw new TypeError('適合には規則ごとの状態別証拠または対象外理由が必要です。 ' + key);
      }
    }
    if (check.status === '対象外' && !nonempty(check.reason)) throw new TypeError('対象外には理由が必要です。 ' + key);
    if (['不適合', '未確認'].includes(check.status)) {
      if (!nonempty(check.reason) || !nonempty(check.next_action)) throw new TypeError('画面別の残作業に理由と対応が必要です。 ' + key);
      pending.push(key);
    }
  }
  if (seen.size !== UI_AUDIT_SURFACES.length * UI_DESIGN_RULES.length) throw new TypeError('画面別の必須監査項目が不足しています。');
  for (const screen of UI_AUDIT_SURFACES) {
    if (checks.filter((check) => check.screen === screen).every((check) => check.status === '対象外')) {
      throw new TypeError('必須画面の全規則を対象外にできません。 ' + screen);
    }
  }
  for (const rule of UI_DESIGN_RULES) {
    if (checks.filter((check) => check.rule === rule).every((check) => check.status === '対象外')) {
      throw new TypeError('必須規則の全画面を対象外にできません。 ' + rule);
    }
  }
  return { complete: pending.length === 0, pending };
}

export function computeUiSourceFingerprint(files) {
  const hash = createHash('sha256');
  for (const file of [...files].sort((a, b) => a.path < b.path ? -1 : a.path > b.path ? 1 : 0)) {
    const content = String(file.content).replace(/\r\n/gu, '\n');
    hash.update(file.path).update('\0').update(createHash('sha256').update(content).digest()).update('\0');
  }
  return hash.digest('hex');
}

export async function readUiSourceFingerprint(root) {
  const files = [];
  async function visit(relative) {
    for (const entry of await readdir(path.join(root, relative), { withFileTypes: true })) {
      const name = `${relative}/${entry.name}`;
      if (entry.isDirectory()) await visit(name);
      else if (entry.isFile()) files.push({ path: name, content: await readFile(path.join(root, name), 'utf8') });
      else throw new Error(`監査対象に通常ファイル以外が含まれます。 ${name}`);
    }
  }
  for (const directory of ['src/electron', 'assets/ui-icons', 'locales']) await visit(directory);
  files.push({ path: 'docs/UI_DESIGN_GUIDELINES.md', content: await readFile(path.join(root, 'docs/UI_DESIGN_GUIDELINES.md'), 'utf8') });
  return computeUiSourceFingerprint(files);
}

// 条件付き規則の内側を常時適用の宣言として数えない。
function topLevelStyleRules(css) {
  const source = css.replace(/\/\*[\s\S]*?\*\//gu, '');
  const rules = [];
  let start = 0, body = 0, depth = 0, quote = '', nested = false;
  for (let i = 0; i < source.length; i += 1) {
    const char = source[i];
    if (quote) {
      if (char === '\\') i += 1;
      else if (char === quote) quote = '';
      continue;
    }
    if (char === '"' || char === "'") { quote = char; continue; }
    if (char === ';' && depth === 0) { start = i + 1; continue; }
    if (char === '{') {
      if (depth === 0) { body = i + 1; nested = false; }
      else nested = true;
      depth += 1;
    } else if (char === '}' && depth > 0) {
      depth -= 1;
      if (depth === 0) {
        const selector = source.slice(start, body - 1).trim();
        if (selector && !selector.startsWith('@') && !nested) {
          rules.push({ selector, declarations: source.slice(body, i) });
        }
        start = i + 1;
      }
    }
  }
  return rules;
}

function declarationParts(source) {
  const parts = [];
  let start = 0, quote = '', depth = 0;
  for (let i = 0; i < source.length; i += 1) {
    const char = source[i];
    if (quote) {
      if (char === '\\') i += 1;
      else if (char === quote) quote = '';
    } else if (char === '"' || char === "'") quote = char;
    else if (char === '(' || char === '[') depth += 1;
    else if (char === ')' || char === ']') depth -= 1;
    else if (char === ';' && depth === 0) { parts.push(source.slice(start, i)); start = i + 1; }
  }
  parts.push(source.slice(start));
  return parts;
}

// 共有CSSの限定した宣言を検査する。実際のカスケードと描画はGUI検証で確認する。
export function inspectUiStyleContracts(css) {
  const rules = [];
  for (const rule of topLevelStyleRules(css)) {
    const selectors = [];
    let depth = 0;
    let start = 0;
    for (let i = 0; i < rule.selector.length; i += 1) {
      const char = rule.selector[i];
      if (char === '(' || char === '[') depth += 1;
      else if (char === ')' || char === ']') depth -= 1;
      else if (char === ',' && depth === 0) {
        selectors.push(rule.selector.slice(start, i).trim());
        start = i + 1;
      }
    }
    selectors.push(rule.selector.slice(start).trim());
    rules.push({ selectors, declarations: rule.declarations });
  }
  const declaration = (selector, property) => {
    let value;
    let important = false;
    for (const rule of rules.filter((entry) => entry.selectors.includes(selector))) {
      for (const part of declarationParts(rule.declarations)) {
        const colon = part.indexOf(':');
        if (colon < 0 || part.slice(0, colon).trim() !== property) continue;
        const next = part.slice(colon + 1).trim();
        const nextImportant = /!important\s*$/iu.test(next);
        if (!important || nextImportant) { value = next; important = nextImportant; }
      }
    }
    return value;
  };
  const declares = (selector, property, value) => declaration(selector, property)?.startsWith(value) === true;
  return [
    { rule: 'icon-button-border', passed: /^0(?:\s*!important)?$/u.test(declaration('button.ui-button.icon-button', 'border') ?? '') },
    { rule: 'conversation-icon-transparency', passed:
      declaration('#conversation-panel button.ui-button.icon-button:not(:hover):not(:active)', 'background') === 'transparent'
      && declares('#conversation-panel button.ui-button.icon-button:not(:hover):not(:active):not(:disabled)', 'color', 'var(--primary-text') },
    { rule: 'settings-search-sticky', passed: declaration('#settings-search-area', 'position') === 'sticky'
      && declaration('#settings-search-area', 'top') === '0' },
    { rule: 'project-row-hover', passed: declares('.project-row:hover', 'background', 'var(--icon-hover')
      && declares('.project-row .project-accordion-trigger:hover', 'background', 'transparent') },
    { rule: 'project-actions-visibility', passed: declaration('.project-row .project-actions-trigger', 'opacity') === '0'
      && declaration('.project-row:hover .project-actions-trigger', 'opacity') === '1' },
    { rule: 'input-theme-colors', passed: declares('textarea.ui-textarea', 'background', 'var(--drawer')
      && declares('textarea.ui-textarea', 'color', 'var(--primary-text') },
  ];
}

function validDate(value) {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/u.test(value)
    && !Number.isNaN(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;
}

export function evaluateUiDesignAudit(report, today, sourceFingerprint) {
  if (!validDate(today) || !validDate(report?.reviewed) || !validDate(report?.next_review)
    || report.reviewed > today || report.next_review <= report.reviewed || !Array.isArray(report.checks)
    || !/^[a-f0-9]{64}$/u.test(report.source_fingerprint ?? '') || !/^[a-f0-9]{64}$/u.test(sourceFingerprint ?? '')) {
    throw new TypeError('監査日・次回確認日・検査項目が不正です。');
  }
  const seen = new Set();
  const pending = [];
  const nonempty = (value) => typeof value === 'string' && value.trim().length > 0;
  for (const check of report.checks) {
    if (!UI_DESIGN_RULES.includes(check.rule) || seen.has(check.rule)
      || !['適合', '不適合', '未確認', '対象外'].includes(check.status)) {
      throw new TypeError('監査規則が不正または重複しています。');
    }
    seen.add(check.rule);
    if (check.status === '適合' && !nonempty(check.evidence)) throw new TypeError('適合には証拠が必要です。');
    if (check.status === '対象外' && !nonempty(check.reason)) throw new TypeError('対象外には理由が必要です。');
    if (['不適合', '未確認'].includes(check.status)) {
      if (!nonempty(check.reason) || !nonempty(check.next_action)) throw new TypeError('残作業には理由と対応が必要です。');
      pending.push(check.rule);
    }
  }
  if (seen.size !== UI_DESIGN_RULES.length) throw new TypeError('必須の監査規則が不足しています。');
  const surfaces = evaluateUiSurfaceAudit(report.surface_checks);
  for (const check of report.checks.filter((item) => item.status === '対象外')) {
    if (report.surface_checks.some((item) => item.rule === check.rule && item.status !== '対象外')) {
      throw new TypeError('規則全体の対象外と画面別の状態が矛盾しています。 ' + check.rule);
    }
  }
  for (const check of report.checks.filter((item) => item.status === '適合')) {
    if (report.surface_checks.some((item) => item.rule === check.rule && !['適合', '対象外'].includes(item.status))) {
      throw new TypeError('規則全体の適合と画面別の状態が矛盾しています。 ' + check.rule);
    }
  }
  const overdue = today > report.next_review;
  const stale = report.source_fingerprint !== sourceFingerprint;
  return { overdue, stale, complete: !overdue && !stale && pending.length === 0 && surfaces.complete, pending,
    surface_pending: surfaces.pending };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const { renderEvidence } = parseUiAuditArguments(process.argv.slice(2));
    const report = JSON.parse(await readFile(new URL('../docs/UI_DESIGN_AUDIT.json', import.meta.url), 'utf8'));
    const css = await readFile(new URL('../src/electron/styles.css', import.meta.url), 'utf8');
    const now = new Date();
    const today = [now.getFullYear(), String(now.getMonth() + 1).padStart(2, '0'), String(now.getDate()).padStart(2, '0')].join('-');
    const sourceFingerprint = await readUiSourceFingerprint(fileURLToPath(new URL('../', import.meta.url)));
    const result = evaluateUiDesignAudit(report, today, sourceFingerprint);
    const source_checks = inspectUiStyleContracts(css);
    let render_assessment;
    if (renderEvidence) {
      const { assessUiRenderEvidence } = await import('./audit-ui-render-evidence.js');
      render_assessment = assessUiRenderEvidence(JSON.parse(await readFile(renderEvidence, 'utf8')), sourceFingerprint);
    }
    console.log(JSON.stringify({ ...result, source_fingerprint: sourceFingerprint, source_checks, render_assessment }, null, 2));
    if (source_checks.some((check) => !check.passed)) process.exitCode = 1;
    else if (!result.complete) process.exitCode = 2;
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
