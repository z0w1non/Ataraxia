import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createMarkupElementIndex } from '../test-infrastructure/markup-element-index.js';

const electronDirectory = fileURLToPath(new URL('../../src/electron/', import.meta.url));
const html = await readFile(path.join(electronDirectory, 'index.html'), 'utf8');
const rendererFiles = (await readdir(electronDirectory, { withFileTypes: true }))
  .filter((entry) => entry.isFile() && /\.(?:js|cjs)$/u.test(entry.name)
    && !['main.js', 'preload.cjs'].includes(entry.name));
const rendererSources = await Promise.all(rendererFiles.map(async (entry) => ({
  name: entry.name,
  source: await readFile(path.join(electronDirectory, entry.name), 'utf8'),
})));

const htmlElementIndex = createMarkupElementIndex(html);
function findOpenElementStack(markup, position) {
  return (markup === html ? htmlElementIndex : createMarkupElementIndex(markup))(position);
}

function findNearestOpenElement(markup, position, tagName) {
  return findOpenElementStack(markup, position).findLast((entry) => entry.tagName === tagName)?.markup ?? null;
}

function findOwningForm(markup, position) {
  const form = findNearestOpenElement(markup, position, 'form');
  return form?.match(/\bid="([^"]+)"/iu)?.[1] ?? null;
}

const parameterRanges = new Map();
const functionDeclarations = new Map();

function getFunctionDeclarations(source) {
  if (functionDeclarations.has(source)) return functionDeclarations.get(source);
  const declarations = [
    /\bfunction(?:\s+[\w$]+)?\s*\(([^)]*)\)\s*\{/gu,
    /\(([^)]*)\)\s*=>\s*\{/gu,
    /(?<![\w$])(?:\basync\s+)?([\w$]+)\s*=>\s*\{/gu,
  ];
  const found = [];
  for (const pattern of declarations) {
    for (const match of source.matchAll(pattern)) {
      const parameters = pattern === declarations[2] ? [match[1]] : match[1].split(',');
      found.push({ parameters: parameters.map((parameter) => parameter.trim()), bodyStart: match.index + match[0].length });
    }
  }
  functionDeclarations.set(source, found);
  return found;
}

function getParameterRanges(source, variable) {
  let variables = parameterRanges.get(source);
  if (!variables) { variables = new Map(); parameterRanges.set(source, variables); }
  if (variables.has(variable)) return variables.get(variable);
  const ranges = [];
  for (const { parameters, bodyStart } of getFunctionDeclarations(source)) {
      if (!parameters.includes(variable)) continue;
      let depth = 1;
      let bodyEnd = bodyStart;
      for (; bodyEnd < source.length && depth > 0; bodyEnd += 1) {
        if (source[bodyEnd] === '{') depth += 1;
        if (source[bodyEnd] === '}') depth -= 1;
      }
      ranges.push([bodyStart, bodyEnd]);
  }
  variables.set(variable, ranges);
  return ranges;
}

function isShadowedByFunctionParameter(source, variable, listenerIndex) {
  const escapedVariable = variable.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&');
  if (getParameterRanges(source, variable).some(([start, end]) => listenerIndex >= start && listenerIndex < end)) return true;
  const expressionArrow = new RegExp(`(?:\\basync\\s+)?${escapedVariable}\\s*=>\\s*\\(*\\s*${escapedVariable}\\.addEventListener\\(['\"]submit['\"]`, 'gu');
  for (const match of source.matchAll(expressionArrow)) {
    const listenerOffset = match[0].lastIndexOf(`${variable}.addEventListener`);
    if (listenerIndex === match.index + listenerOffset) return true;
  }
  return false;
}

// 小さな合成入力で索引の結果を照合するための逐次走査。
function scanEnclosingBlockStarts(source, end) {
  const stack = [];
  let quote = null;
  let escaped = false;
  let lineComment = false;
  let blockComment = false;
  for (let index = 0; index < end; index += 1) {
    const character = source[index];
    const next = source[index + 1];
    if (lineComment) {
      if (character === '\n') lineComment = false;
      continue;
    }
    if (blockComment) {
      if (character === '*' && next === '/') { blockComment = false; index += 1; }
      continue;
    }
    if (quote) {
      if (escaped) escaped = false;
      else if (character === '\\') escaped = true;
      else if (character === quote) quote = null;
      continue;
    }
    if (character === '/' && next === '/') { lineComment = true; index += 1; continue; }
    if (character === '/' && next === '*') { blockComment = true; index += 1; continue; }
    if (character === '\'' || character === '"' || character === '`') { quote = character; continue; }
    if (character === '{') stack.push(index);
    else if (character === '}') stack.pop();
  }
  return stack;
}

function buildEnclosingBlockIndex(source) {
  const blocks = [];
  const stack = [];
  let quote = null, escaped = false, lineComment = false, blockComment = false;
  for (let index = 0; index < source.length; index += 1) {
    const character = source[index], next = source[index + 1];
    if (lineComment) {
      if (character === '\n') lineComment = false;
      continue;
    }
    if (blockComment) {
      if (character === '*' && next === '/') { blockComment = false; index += 1; }
      continue;
    }
    if (quote) {
      if (escaped) escaped = false;
      else if (character === '\\') escaped = true;
      else if (character === quote) quote = null;
      continue;
    }
    if (character === '/' && next === '/') { lineComment = true; index += 1; continue; }
    if (character === '/' && next === '*') { blockComment = true; index += 1; continue; }
    if (character === "'" || character === '"' || character === '`') { quote = character; continue; }
    if (character === '{') {
      const block = { start: index, end: Infinity, parent: stack.at(-1) ?? null };
      blocks.push(block);
      stack.push(block);
    } else if (character === '}' && stack.length) stack.pop().end = index;
  }
  return (end) => {
    let low = 0, high = blocks.length;
    while (low < high) {
      const middle = Math.floor((low + high) / 2);
      if (blocks[middle].start < end) low = middle + 1;
      else high = middle;
    }
    let block = blocks[low - 1] ?? null;
    while (block && block.end < end) block = block.parent;
    const result = [];
    while (block) { result.push(block.start); block = block.parent; }
    return result.reverse();
  };
}

const enclosingBlockIndexes = new Map();
function getEnclosingBlockStarts(source, end) {
  if (!enclosingBlockIndexes.has(source)) enclosingBlockIndexes.set(source, buildEnclosingBlockIndex(source));
  return enclosingBlockIndexes.get(source)(end);
}

test('ブロック索引は文字列とコメントを除外し境界ごとの内包関係を保つ', () => {
  for (const source of [
    'function f() { const x = { value: "}" }; }',
    '{ /* } */ { // {\n value: `}` } }',
    '{ "escaped \\\" }"; { unfinished',
  ]) {
    const lookup = buildEnclosingBlockIndex(source);
    for (let end = 0; end <= source.length; end++) {
      assert.deepEqual(lookup(end), scanEnclosingBlockStarts(source, end));
    }
  }
});

function isShadowedByBlockDeclaration(source, variable, bindingIndex, listenerIndex) {
  const escapedVariable = variable.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&');
  const declaration = new RegExp(`\\b(?:const|let|var)\\s+${escapedVariable}\\b`, 'u');
  return getEnclosingBlockStarts(source, listenerIndex).some((blockStart) => blockStart > bindingIndex
    && declaration.test(source.slice(blockStart + 1, listenerIndex)
      .replace(/\/\*[\s\S]*?\*\/|\/\/[^\r\n]*|'(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*"|`(?:\\.|[^`\\])*`/gu,
        (nonCode) => nonCode.replace(/[^\r\n]/gu, ' '))));
}


const rendererFormListeners = new Map();

function hasSubmitListenerForForm(formId, sources) {
  if (sources !== rendererSources) return scanSubmitListenerForForm(formId, sources);
  if (!rendererFormListeners.has(formId)) {
    rendererFormListeners.set(formId, scanSubmitListenerForForm(formId, sources));
  }
  return rendererFormListeners.get(formId);
}

function scanSubmitListenerForForm(formId, sources) {
  const bindingPattern = /(?:const|let|var)\s+([\w$]+)\s*=\s*[^;\n]*querySelector\(['"]#([^'"]+)['"]\)/gu;
  return sources.some(({ source }) => {
    if (!source.includes(formId)) return false;
    const bindings = [...source.matchAll(bindingPattern)];
    return bindings.filter(([, , boundId]) => boundId === formId).some((binding) => {
      const [, variable] = binding;
      const nextShadowedBinding = bindings.find((candidate) => candidate.index > binding.index && candidate[1] === variable);
      const scopeCandidate = source.slice(binding.index, nextShadowedBinding?.index ?? source.length);
      const escapedVariable = variable.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&');
      const listenerPattern = new RegExp(`\\b${escapedVariable}\\.addEventListener\\(['"]submit['"]`, 'gu');
      for (const listener of scopeCandidate.matchAll(listenerPattern)) {
        const listenerIndex = binding.index + listener.index;
        if (!isShadowedByFunctionParameter(source, variable, listenerIndex)
            && !isShadowedByBlockDeclaration(source, variable, binding.index, listenerIndex)) return true;
      }
      return false;
    });
  });
}

function hasDirectInteractionListener(controlId, events, sources) {
  const escapedId = controlId.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&');
  const bindingPattern = new RegExp(`(?:const|let|var)\\s+([\\w$]+)\\s*=\\s*[^;\\n]*(?:querySelector\\(['"]#${escapedId}['"]\\)|getElementById\\(['"]${escapedId}['"]\\))`, 'gu');
  return sources.some(({ source }) => {
    if (!source.includes(controlId)) return false;
    const directRegistration = events.some((eventName) => {
      const selectorPattern = new RegExp(`document\\.querySelector\\(['"]#${escapedId}['"]\\)\\.addEventListener\\(['"]${eventName}['"]`, 'u');
      const elementPattern = new RegExp(`document\\.getElementById\\(['"]${escapedId}['"]\\)\\.addEventListener\\(['"]${eventName}['"]`, 'u');
      return selectorPattern.test(source) || elementPattern.test(source);
    });
    if (directRegistration) return true;
    const bindings = [...source.matchAll(bindingPattern)];
    return bindings.some((binding) => {
    const [, variable] = binding;
    const nextShadowedBinding = bindings
      .find((candidate) => candidate.index > binding.index && candidate[1] === variable);
    const candidateSource = source.slice(binding.index, nextShadowedBinding?.index ?? source.length);
    for (const eventName of events) {
      const listenerPattern = new RegExp(`\\b${variable}\\.addEventListener\\(['"]${eventName}['"]`, 'gu');
      for (const listener of candidateSource.matchAll(listenerPattern)) {
        const listenerIndex = binding.index + listener.index;
        if (!isShadowedByFunctionParameter(source, variable, listenerIndex)
            && !isShadowedByBlockDeclaration(source, variable, binding.index, listenerIndex)) return true;
      }
    }
      return false;
    });
  });
}

function hasExpandedComposerAdapterBinding(controlId, sources) {
  const propertyByControl = { 'expand-composer': 'expandButton', 'expanded-composer-close': 'closeButton',
    'expanded-composer-editor': 'editor' };
  const property = propertyByControl[controlId];
  if (!property) return false;
  const eventName = property === 'editor' ? 'input' : 'click';
  const escapedId = controlId.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&');
  const caller = sources.some(({ source }) => new RegExp(
    `connectExpandedComposer\\(\\{[\\s\\S]{0,1200}${property}:\\s*document\\.querySelector\\(['"]#${escapedId}['"]\\)`, 'u').test(source));
  const adapter = sources.some(({ name, source }) => name === 'expanded-composer.js'
    && new RegExp(`${property}\\.addEventListener\\(['"]${eventName}['"]`, 'u').test(source));
  return caller && adapter;
}

function hasTextComparisonAdapterBinding(controlId, sources) {
  const propertyByControl = {
    'compare-text-revision': ['openButton', 'click'],
    'text-comparison-proposal': ['proposalEditor', 'input'],
    'text-comparison-run': ['compareButton', 'click'],
    'text-comparison-close': ['closeButton', 'click'],
    'text-comparison-apply': ['applyButton', 'click'],
  };
  const [property, eventName] = propertyByControl[controlId] ?? [];
  if (!property) return false;
  const escapedId = controlId.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&');
  const caller = sources.some(({ source }) => {
    const inline = new RegExp(
      `connectTextComparisonDialog\\(\\{[\\s\\S]{0,1200}${property}:\\s*document\\.querySelector\\(['"]#${escapedId}['"]\\)`, 'u');
    const binding = new RegExp(`(?:const|let|var)\\s+([\\w$]+)\\s*=\\s*document\\.querySelector\\(['"]#${escapedId}['"]\\)`, 'u').exec(source);
    return inline.test(source) || Boolean(binding && new RegExp(
      `connectTextComparisonDialog\\(\\{[\\s\\S]{0,1200}${property}:\\s*${binding[1]}\\b`, 'u').test(source));
  });
  const adapter = sources.some(({ name, source }) => name === 'text-comparison-dialog.js'
    && new RegExp(`${property}\\.addEventListener\\(['"]${eventName}['"]`, 'u').test(source));
  return caller && adapter;
}

function hasMediaEditorBinding(controlId, sources) {
  if (['video-generation-lora', 'video-generation-lora-strength', 'video-generation-lora-add'].includes(controlId)) {
    return sources.some(item => item.name === 'video-generation-ui.js'
      && item.source.includes("document.querySelector('#video-generation-lora')")
      && item.source.includes("document.querySelector('#video-generation-lora-strength')")
      && item.source.includes("document.querySelector('#video-generation-lora-add')")
      && item.source.includes('connectAdditionalLoras('))
      && sources.some(item => item.name === 'additional-loras-ui.js' && item.source.includes("add.addEventListener('click', onAdd)"));
  }
  if (controlId === 'conversation-generated-media-more') {
    return sources.some(item => item.name === 'conversation-generated-media.js'
      && item.source.includes("document.querySelector('#conversation-generated-media-more')")
      && item.source.includes("more.addEventListener('click', onMore)"));
  }
  if (controlId === 'generated-image-lora-add' || controlId === 'agent-media-lora-add') {
    const owner = controlId.startsWith('generated-image-') ? 'generated-images-ui.js' : 'agent-media-ui.js';
    const lookup = owner === 'generated-images-ui.js' ? "element('lora-add')" : "find('lora-add')";
    return sources.some(item => item.name === owner && item.source.includes(lookup)
      && item.source.includes('connectAdditionalLoras('))
      && sources.some(item => item.name === 'additional-loras-ui.js'
        && item.source.includes("add.addEventListener('click', onAdd)"));
  }
  if (['agent-media-instruction', 'agent-media-proposal', 'agent-media-propose', 'agent-media-run', 'agent-media-cancel',
    'agent-media-lora', 'agent-media-lora-strength'].includes(controlId)) {
    return sources.some(({ name, source }) => name === 'agent-media-ui.js'
      && source.includes("document.querySelector('#agent-media-' + id)")
      && ["propose.addEventListener('click', onPropose)", "run.addEventListener('click', onRun)",
        "cancel.addEventListener('click', onCancel)", "proposal.addEventListener('input', update)", 'api.propose(instruction.value)',
        'api.run(request, getOriginSession())', "lora.addEventListener('change', applyToProposal)",
        "strength.addEventListener('input', applyToProposal)"].every(route => source.includes(route)));
  }
  const groups = [
    ['remote-media-ui.js', 'remote-media', ['origin', 'payload', 'cost', 'currency', 'id', 'record', 'list', 'next', 'submit', 'lookup', 'cancel', 'receive', 'abort'],
      ['[submit, perform(\'submit\')]', '[lookup, perform(\'lookup\')]', '[cancel, perform(\'cancel\')]', '[abort, () =>',
        "[receive, perform('receive')]", '[list, () => load(null)]', '[next, () => load(cursor)]', '[record, selectRecord]', "element.addEventListener(element === record ? 'change' : 'click', handler)", 'payload.value', 'origin.value', 'cost.value', 'currency.value', 'id.value']],
    ['mixed-media-goal-ui.js', 'mixed-goal', ['plan', 'load', 'example', 'save', 'check', 'run', 'cancel', 'retry-id', 'retry'],
      ['[controls.load, load]', '[controls.example, example]', '[controls.save, save]', '[controls.check, check]',
        '[controls.run, run]', '[controls.retry, retry]', '[controls.cancel, cancel]', "el.addEventListener('click', fn)", 'controls.plan.value', "controls['retry-id'].value"]],
    ['music-ui.js', 'music', ['form', 'prompt', 'duration', 'bpm', 'key', 'mode', 'style', 'seed', 'volume', 'loop', 'stems', 'part', 'vocal', 'score', 'singer', 'decoder', 'styles', 'cancel', 'submit'],
      ["form.addEventListener('submit', run)", "controls.styles.addEventListener('click', styles)", "controls.cancel.addEventListener('click', cancel)", "controls.part.addEventListener('change', changePart)", "controls.prompt.value", "controls[key].value"]],
    ['media-goal-ui.js', 'image-goal', ['plan', 'load', 'template', 'save', 'check', 'dispatch'],
      ["[load, onLoad]", "[template, onTemplate]", "[save, onSave]", "[check, onCheck]", "[dispatch, onDispatch]", "editor.value"]],
    ['video-generation-ui.js', 'video-generation', ['form', 'model', 'prompt', 'negative', 'width', 'height', 'frames', 'steps', 'seed', 'cfg', 'load', 'image', 'video', 'transform', 'lip-sync', 'audio', 'start', 'strength', 'end-image', 'run', 'cancel', 'jobs', 'retry'],
      ["[elements.form, 'submit', submit]", "[elements.load, 'click', load]", "[elements.cancel, 'click', cancel]", "model?.addEventListener('change', onModel)", "elements.prompt.value", "elements[key].value", "elements.image.value"]],
    ['media-composition-ui.js', 'media-composition', ['storyboard', 'manuscript', 'manuscript-seconds', 'manuscript-backend', 'manuscript-speaker', 'draft', 'story-prompt', 'generate-scene', 'generate-remaining', 'story-scene', 'prepare', 'load', 'source', 'duration', 'start', 'gain', 'scene', 'scene-number', 'replace-scene', 'audio-number', 'replace-audio', 'audio', 'subtitles', 'plan', 'run', 'cancel'],
      ["[storyScene, 'click', onStoryScene]", "[prepare, 'click', onPrepare]", "[load, 'click', onLoad]", "[source, 'change', update]", "[scene, 'click', add('scene')]", "[audio, 'click', add('audio')]", "[run, 'click', onRun]", "[cancel, 'click', onCancel]", "plan.value", "subtitles.value", "duration.value", "start.value", "gain.value"]],
  ];
  return groups.some(([file, prefix, names, routes]) => {
    const name = names.find(item => prefix + '-' + item === controlId);
    if (!name) return false;
    return sources.some(source => source.name === file
      && source.source.includes("document.querySelector('#" + controlId + "')")
      && routes.every(route => source.source.includes(route))
      && (file === 'music-ui.js' || file === 'mixed-media-goal-ui.js'
        || /element\.addEventListener\(event, (?:fn|handler)\)|element\.addEventListener\('click', handler\)/u.test(source.source)
        || (file === 'remote-media-ui.js' && source.source.includes("element.addEventListener(element === record ? 'change' : 'click', handler)"))));
  });
}

function hasSharedInputAdapterBinding(controlId, sources) {
  if (hasMediaEditorBinding(controlId, sources)) return true;
  const emojiBindings = { 'emoji-picker-open': ['openButton', 'open'], 'emoji-picker-close': ['closeButton', 'cancel'] };
  if (emojiBindings[controlId]) {
    const [property, variable] = emojiBindings[controlId];
    const binding = sources.some(({ name, source }) => name === 'project-ui.js'
      && new RegExp(`const\\s+${variable === 'open' ? 'emojiPickerOpen' : 'emojiPickerClose'}\\s*=\\s*document\\.querySelector\\('#${controlId}'\\)`, 'u').test(source)
      && new RegExp(`connectEmojiPickerDialog\\(\\{[\\s\\S]{0,250}${property}:\\s*${variable === 'open' ? 'emojiPickerOpen' : 'emojiPickerClose'}\\b`, 'u').test(source));
    const listener = sources.some(({ name, source }) => name === 'emoji-picker-dialog.js'
      && new RegExp(`${property}\\.addEventListener\\('click',\\s*${variable}\\)`, 'u').test(source));
    return binding && listener;
  }
  if (controlId === 'model-scoped-json') {
    return sources.some(({ name, source }) => name === 'project-ui.js'
      && /scopedJson\.value/u.test(source) && /scopedSave\.addEventListener\('click'/u.test(source)
      && /JSON\.parse\(scopedJson\.value\)/u.test(source));
  }
  if (controlId === 'workspace-project-close') {
    return sources.some(({ name, source }) => name === 'workspace-panels.js'
      && /find\('workspace-project-close'\)\.addEventListener\('click'/u.test(source));
  }
  if (['conversation-find-toggle', 'conversation-find-previous', 'conversation-find-next'].includes(controlId)) {
    return sources.some(({ name, source }) => name === 'workspace-panels.js'
      && source.includes("find('" + controlId + "').addEventListener('click'"));
  }
  if (controlId === 'operation-toast-action') {
    return sources.some(({ name, source }) => name === 'project-ui.js'
      && /actionButton:\s*document\.querySelector\('#operation-toast-action'\)/u.test(source)
      && /operationToast\.offerAction\(/u.test(source))
      && sources.some(({ name, source }) => name === 'operation-toast.js'
        && /actionButton\?\.addEventListener\('click', runAction\)/u.test(source));
  }
  if (controlId === 'operation-toast-undo') {
    return sources.some(({ name, source }) => name === 'project-ui.js'
      && /undoButton:\s*document\.querySelector\('#operation-toast-undo'\)/u.test(source)
      && /operationToast\.offerUndo\(/u.test(source))
      && sources.some(({ name, source }) => name === 'operation-toast.js' && /undoButton\?\.addEventListener\('click', undo\)/u.test(source));
  }
  if (controlId === 'operation-toast-copy') {
    const caller = sources.some(({ name, source }) => name === 'project-ui.js'
      && /initializeOperationToast\(projectStatus,\s*window,\s*\{[\s\S]{0,300}copyButton:\s*document\.querySelector\('#operation-toast-copy'\)/u.test(source));
    const adapter = sources.some(({ name, source }) => name === 'operation-toast.js'
      && /copyButton\.addEventListener\('click',\s*copy\)/u.test(source));
    return caller && adapter;
  }
  if (controlId === 'conversation-scroll-latest') {
    const caller = sources.some(({ name, source }) => name === 'project-ui.js'
      && /connectConversationLatestAction\(\{[\s\S]{0,200}button:\s*document\.querySelector\('#conversation-scroll-latest'\)/u.test(source));
    const adapter = sources.some(({ name, source }) => name === 'conversation-latest-action.js'
      && /button\.addEventListener\('click',\s*scrollToLatest\)/u.test(source));
    return caller && adapter;
  }
  if (controlId === 'gui-theme-select') {
    const caller = sources.some(({ source }) => /const\s+guiThemeSelect\s*=\s*document\.querySelector\('#gui-theme-select'\)/u.test(source)
      && /connectGuiThemeSelection\(\{\s*select:\s*guiThemeSelect\b/u.test(source));
    const adapter = sources.some(({ name, source }) => name === 'gui-theme-selection.js'
      && /select\.addEventListener\('change'/u.test(source) && /await save\(candidate\)/u.test(source));
    return caller && adapter;
  }
  const adapters = {
    'project-session-search': ['connectSessionSearchInput', 'input'],
    'settings-search': ['connectSettingsSearch', 'input'],
  };
  const binding = adapters[controlId];
  if (binding) {
    const [adapter, property] = binding;
    return sources.some(({ source }) => {
      const direct = new RegExp(`${adapter}\\(\\{[\\s\\S]{0,500}${property}:\\s*document\\.querySelector\\(['"]#${controlId}['"]`, 'u').test(source);
      if (direct) return true;
      const bindingPattern = new RegExp(`(?:const|let|var)\\s+([\\w$]+)\\s*=\\s*document\\.querySelector\\(['"]#${controlId}['"]\\)`, 'gu');
      return [...source.matchAll(bindingPattern)].some(([, variable]) =>
        new RegExp(`${adapter}\\(\\{[\\s\\S]{0,500}${property}:\\s*${variable}\\b`, 'u').test(source));
    });
  }
  const groupedBindings = {
    'gui-font-scale': ['guiFontScale', 'input', 'change'],
    'gui-conversation-width': ['guiConversationWidth', 'input', 'change'],
    'gui-roleplay-icon-size': ['guiRoleplayIconSize', 'input', 'change'],
    'gui-reduce-motion': ['guiReduceMotion', 'change'],
    'gui-auto-scroll': ['guiAutoScroll', 'change'],
    'gui-panel-opacity': ['guiPanelOpacity', 'input', 'change'],
    'gui-panel-blur': ['guiPanelBlur', 'input', 'change'],
    'gui-panel-blur-disabled': ['guiPanelBlurDisabled', 'input', 'change'],
  };
  const [variableName, ...events] = groupedBindings[controlId] ?? [];
  if (!variableName) return false;
  const escapedVariable = variableName.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&');
  return sources.some(({ source }) => {
    const grouped = new RegExp(`for\\s*\\(\\s*const\\s+control\\s+of\\s+\\[[^\\]]*\\b${escapedVariable}\\b[^\\]]*\\]\\)\\s*\\{?\\s*control\\.addEventListener\\(['"](?:${events.join('|')})['"]`, 'u');
    return grouped.test(source);
  });
}

function hasActionHandlerUsingInputValue(control, sources) {
  const id = control.id.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&');
  const bindingPattern = new RegExp(`(?:const|let|var)\\s+([\\w$]+)\\s*=\\s*[^;\\n]*(?:querySelector\\(['"]#${id}['"]\\)|getElementById\\(['"]${id}['"]\\))`, 'gu');
  return sources.some(({ source }) => {
    if (!source.includes(control.id)) return false;
    const variables = [...source.matchAll(bindingPattern)].map(([, variable]) => variable);
    const directValue = new RegExp(`document\\.querySelector\\(['"]#${id}['"]\\)\\.value\\b`, 'u');
    if (!variables.some((variable) => source.includes(`${variable}.value`)) && !directValue.test(source)) return false;
    const listenerPattern = /\b[\w$]+\.addEventListener\(['"](?:click|submit)['"],\s*(?:async\s*)?(?:\([^)]*\)|[\w$]+)\s*=>\s*\{/gu;
    for (const listener of source.matchAll(listenerPattern)) {
      let depth = 1;
      let end = listener.index + listener[0].length;
      for (; end < source.length && depth > 0; end += 1) {
        if (source[end] === '{') depth += 1;
        else if (source[end] === '}') depth -= 1;
      }
      const body = source.slice(listener.index + listener[0].length, end)
        .replace(/\/\*[\s\S]*?\*\/|\/\/[^\r\n]*|'(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*"|`(?:\\.|[^`\\])*`/gu,
          (nonCode) => nonCode.replace(/[^\r\n]/gu, ' '));
      if (variables.some((variable) => new RegExp(`\\b${variable}\\.value\\b`, 'u').test(body))
          || new RegExp(`document\\.querySelector\\(['"]#${id}['"]\\)\\.value\\b`, 'u').test(body)) return true;
    }
    const expressionListenerPattern = /\b[\w$]+\.addEventListener\(['"](?:click|submit)['"],\s*(?:async\s*)?(?:\([^)]*\)|[\w$]+)\s*=>\s*(?!\{)([^;]+);/gu;
    for (const listener of source.matchAll(expressionListenerPattern)) {
      const expression = listener[1].replace(/\/\*[\s\S]*?\*\/|\/\/[^\r\n]*|'(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*"|`(?:\\.|[^`\\])*`/gu,
        (nonCode) => nonCode.replace(/[^\r\n]/gu, ' '));
      if (variables.some((variable) => new RegExp(`\\b${variable}\\.value\\b`, 'u').test(expression))
          || new RegExp(`document\\.querySelector\\(['"]#${id}['"]\\)\\.value\\b`, 'u').test(expression)) return true;
    }
    return false;
  });
}

function hasRendererOperationConnection(control, sources) {
  const modelControl = /^koboldcpp-(model-file|transcription-model|embedding-model)-(directory-add|refresh)$/u.exec(control.id);
  if (modelControl) {
    return sources.some(({ name, source }) => name === 'project-ui.js'
      && source.includes("id: '" + modelControl[1] + "'")
      && source.includes("'#koboldcpp-' + control.id + '-" + modelControl[2] + "'")
      && source.includes("control." + (modelControl[2] === 'refresh' ? 'refresh' : 'add') + ".addEventListener('click'"));
  }
  if (control.tag === 'summary') return isNativeDisclosureSummary(html, control.position);
  if (control.tag === 'a' && /\bhref=/iu.test(control.markup)) return true;
  if (control.tag === 'button' && /\btype="submit"/iu.test(control.markup)) {
    const formId = findOwningForm(html, control.position);
    return Boolean(formId && (hasSubmitListenerForForm(formId, sources)
      || (['video-generation-form', 'music-form'].includes(formId) && hasMediaEditorBinding(formId, sources))));
  }
  if (control.tag === 'button') return hasDirectInteractionListener(control.id, ['click'], sources)
    || hasDocumentDelegatedButtonRoute(control.id, sources)
    || hasSharedInputAdapterBinding(control.id, sources)
    || hasExpandedComposerAdapterBinding(control.id, sources)
    || hasTextComparisonAdapterBinding(control.id, sources);
  if (control.tag === 'input' && /\btype="(?:submit|button|reset)"/iu.test(control.markup)) {
    return hasDirectInteractionListener(control.id, ['click'], sources);
  }
  const formId = findOwningForm(html, control.position);
  if (formId && hasSubmitListenerForForm(formId, sources)) return true;
  if (control.tag === 'textarea' && /\breadonly\b/iu.test(control.markup)) return true;
  if (['input', 'select', 'textarea'].includes(control.tag)) {
    return hasDirectInteractionListener(control.id, ['input', 'change', 'click', 'keydown'], sources)
      || hasSharedInputAdapterBinding(control.id, sources) || hasActionHandlerUsingInputValue(control, sources)
      || hasExpandedComposerAdapterBinding(control.id, sources)
      || hasTextComparisonAdapterBinding(control.id, sources);
  }
  return sources.some(({ source }) => source.includes(`#${control.id}`)
    || source.includes(`getElementById('${control.id}')`) || source.includes(`getElementById("${control.id}")`));
}

function hasDocumentDelegatedButtonRoute(controlId, sources) {
  const escapedId = controlId.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&');
  const route = new RegExp(`document\\.addEventListener\\(['"]click['"],\\s*(?:\\([^)]*\\)|[\\w$]+)\\s*=>\\s*\\{\\s*(?:const|let)\\s+[\\w$]+\\s*=\\s*event\\.target\\.closest\\??\\.\\(['"]#${escapedId}['"]\\)`, 'u');
  return sources.some(({ source }) => route.test(source));
}

function hasDelegatedButtonRoute({ variable, dataProperty, owner, sources }) {
  const attribute = dataProperty.replace(/[A-Z]/gu, (character) => `-${character.toLowerCase()}`);
  const creator = new RegExp(`const\\s+${variable}\\s*=\\s*(?:document\\.createElement\\(['"]button['"]\\)|createUiControlElement\\(document,\\s*['"]button['"]\\))`, 'u');
  const dataAssignment = new RegExp(`\\b${variable}\\.dataset\\.${dataProperty}\\s*=`, 'u');
  const delegatedSelector = new RegExp(`event\\.target\\.closest\\(['"]button\\[data-${attribute}(?:[\\]"'])`, 'u');
  const controlIsCreatedAndTagged = sources.some(({ source }) => creator.test(source) && dataAssignment.test(source));
  const ownerDelegatesMatchingAction = sources.some(({ source }) =>
    new RegExp(`\\b${owner}\\.addEventListener\\(['"]click['"]`, 'u').test(source) && delegatedSelector.test(source));
  return controlIsCreatedAndTagged && ownerDelegatesMatchingAction;
}

function getDynamicButtonTypeViolations(sources) {
  const violations = [];
  const creatorPattern = /(?:const|let|var)\s+([\w$]+)\s*=\s*document\.createElement\(['"]button['"]\)/gu;
  for (const { name, source } of sources) {
    const creators = [...source.matchAll(creatorPattern)];
    for (let index = 0; index < creators.length; index += 1) {
      const [, variable] = creators[index];
      const start = creators[index].index;
      const end = creators[index + 1]?.index ?? source.length;
      const initializer = source.slice(start, end).slice(0, 320);
      const typeAssignment = new RegExp(`\\b${variable}\\.type\\s*=\\s*['"](?:button|submit)['"]`, 'u').exec(initializer);
      const insertion = new RegExp(`\\b[\\w$]+\\.(?:append|prepend|replaceChildren)\\([\\s\\S]{0,180}\\b${variable}\\b`, 'u').exec(initializer);
      if (!typeAssignment || (insertion && typeAssignment.index > insertion.index)) {
        violations.push({ file: name, variable });
      }
    }
  }
  return violations;
}

function isNativeDisclosureSummary(markup, position) {
  const stack = findOpenElementStack(markup, position);
  const parent = stack.at(-1);
  if (parent?.tagName !== 'details') return false;
  const leadingContent = markup.slice(parent.end, position).replace(/<!--[\s\S]*?-->/gu, '');
  return /^\s*$/u.test(leadingContent);
}

const controls = [...html.matchAll(/<(button|input|select|textarea|summary|a)\b[^>]*\bid="([^"]+)"[^>]*>/giu)]
  .map((match) => ({ tag: match[1].toLowerCase(), id: match[2], markup: match[0], position: match.index }));

test('native disclosureとして扱うsummaryはdetailsの先頭直属子だけを認める', () => {
  const valid = '<details><summary id="first">開閉</summary><p>内容</p></details>';
  const nested = '<details><div><summary id="nested">無効</summary></div></details>';
  const duplicate = '<details><summary id="first">開閉</summary><p>内容</p><summary id="second">無効</summary></details>';
  assert.equal(isNativeDisclosureSummary(valid, valid.indexOf('<summary')), true);
  assert.equal(isNativeDisclosureSummary(nested, nested.indexOf('<summary')), false);
  assert.equal(isNativeDisclosureSummary(duplicate, duplicate.indexOf('<summary id="second"')), false);
});

test('submit操作の接続判定は所有form自身のsubmit listenerを要求する', () => {
  const fixtureHtml = '<form id="target-form"><button id="target-submit" type="submit">保存</button></form>';
  const unrelatedListener = [{ source: `const targetForm = document.querySelector('#target-form');
    const unrelatedForm = document.querySelector('#unrelated-form'); unrelatedForm.addEventListener('submit', save);` }];
  const correctlyBoundListener = [{ source: `const targetForm = document.querySelector('#target-form');
    targetForm.addEventListener('submit', save);` }];
  const shadowedListener = [{ source: `const targetForm = document.querySelector('#target-form');
    { const targetForm = document.querySelector('#unrelated-form'); targetForm.addEventListener('submit', save); }` }];
  const shadowedParameterListener = [{ source: `const targetForm = document.querySelector('#target-form');
    function bindForm(targetForm) { targetForm.addEventListener('submit', save); }` }];
  const shadowedArrowParameterListener = [{ source: `const targetForm = document.querySelector('#target-form');
    const bindForm = targetForm => { targetForm.addEventListener('submit', save); };` }];
  const shadowedArrowExpressionListener = [{ source: `const targetForm = document.querySelector('#target-form');
    const bindForm = targetForm => targetForm.addEventListener('submit', save);` }];
  const shadowedDollarArrowListener = [{ source: `const $target = document.querySelector('#target-form');
    const bindForm = $target => { $target.addEventListener('submit', save); };` }];
  assert.equal(hasSubmitListenerForForm('target-form', unrelatedListener), false,
    '別formのsubmit listenerやID文字列だけで誤接続判定しないでください');
  assert.equal(hasSubmitListenerForForm('target-form', shadowedListener), false,
    '別スコープで同名のform変数へ付けたlistenerも誤接続判定しないでください');
  assert.equal(hasSubmitListenerForForm('target-form', shadowedParameterListener), false,
    '関数parameterで同名にshadowされたform listenerも誤接続判定しないでください');
  assert.equal(hasSubmitListenerForForm('target-form', shadowedArrowParameterListener), false,
    'arrow parameterで同名にshadowされたform listenerも誤接続判定しないでください');
  assert.equal(hasSubmitListenerForForm('target-form', shadowedArrowExpressionListener), false,
    'expression形式のarrow parameterでshadowされたlistenerも誤接続判定しないでください');
  assert.equal(hasSubmitListenerForForm('target-form', shadowedDollarArrowListener), false);
  assert.equal(hasSubmitListenerForForm('target-form', correctlyBoundListener), true);
  assert.equal(findOwningForm(fixtureHtml, fixtureHtml.indexOf('<button')), 'target-form');
});

test('操作要素のselector参照だけではイベント操作との接続と判定しない', () => {
  const themeBinding = [
    { name: 'project-ui.js', source: "const guiThemeSelect = document.querySelector('#gui-theme-select'); connectGuiThemeSelection({ select: guiThemeSelect });" },
    { name: 'gui-theme-selection.js', source: "select.addEventListener('change', async () => { await save(candidate); });" },
  ];
  assert.equal(hasSharedInputAdapterBinding('gui-theme-select', themeBinding), true);
  assert.equal(hasSharedInputAdapterBinding('gui-theme-select', themeBinding.slice(0, 1)), false);
  const control = { id: 'target-button', tag: 'button', markup: '<button id="target-button" type="button">保存</button>' };
  const textControl = { id: 'target-input', tag: 'input', markup: '<input id="target-input" type="text">' };
  assert.equal(hasRendererOperationConnection(control, [{ source: `const target = document.querySelector('#target-button'); render(target);` }]), false);
  assert.equal(hasRendererOperationConnection(textControl, [{ source: `const target = document.querySelector('#target-input'); render(target);` }]), false,
    '入力要素もselector参照だけでは操作経路があると判定しないでください');
  assert.equal(hasRendererOperationConnection(textControl, [{ source: `const target = document.querySelector('#target-input');
    const save = document.querySelector('#save'); save.addEventListener('click', () => persist(target.value));` }]), true,
    '実操作から読み取られる入力値は操作経路として認めてください');
  assert.equal(hasRendererOperationConnection(textControl, [{ source: `const target = document.querySelector('#target-input');
    const save = document.querySelector('#save'); save.addEventListener('click', () => { persist(target.value); });` }]), true,
    'block形式の操作処理が読み取る入力値も認めてください');
  assert.equal(hasRendererOperationConnection(textControl, [{ source: `const target = document.querySelector('#target-input');
    const save = document.querySelector('#save'); save.addEventListener('click', () => persist());
    function renderPreview() { return target.value; }` }]), false,
  '別の画面処理にある値参照をclick操作と誤接続しないでください');
  assert.equal(hasRendererOperationConnection(textControl, [{ source: `const target = document.querySelector('#target-input');
    const save = document.querySelector('#save'); save.addEventListener('click', () => { /* target.value */ persist(); });` }]), false,
    'コメント内の値参照を操作経路と誤認しないでください');
  assert.equal(hasRendererOperationConnection(textControl, [{ source: `const target = document.querySelector('#target-input');
    const save = document.querySelector('#save'); save.addEventListener('click', () => persist('target.value'));` }]), false,
    '文字列内の値参照を操作経路と誤認しないでください');
  assert.equal(hasRendererOperationConnection({ id: 'output', tag: 'textarea',
    markup: '<textarea id="output" readonly></textarea>' }, []), true,
  'readonlyの表示専用要素は操作入力の接続チェックから分類してください');
  assert.equal(hasRendererOperationConnection(control, [{ source: `const target = document.querySelector('#target-button');
    { const target = model.current; target.addEventListener('click', save); }` }]), false,
    '内側blockの同名変数に登録したlistenerをDOM要素のlistenerと誤認しないでください');
  assert.equal(hasRendererOperationConnection(control, [{ source: `const target = document.querySelector('#target-button');
    { /* const target = model.current; */ 'const target = text'; target.addEventListener('click', save); }` }]), true,
    'コメントや文字列中の同名識別子をshadowing宣言として誤認しないでください');
  assert.equal(hasRendererOperationConnection(control, [{ source: `const target = document.querySelector('#target-button'); target.addEventListener('click', save);` }]), true);
  assert.equal(hasRendererOperationConnection(control, [{ source: `document.querySelector('#target-button').addEventListener('click', save);` }]), true);
  assert.equal(hasRendererOperationConnection({ id: 'expand-composer', tag: 'button',
    markup: '<button id="expand-composer" type="button">拡大</button>' }, [
    { name: 'project-ui.js', source: `connectExpandedComposer({ expandButton: document.querySelector('#expand-composer') });` },
    { name: 'expanded-composer.js', source: `export function connectExpandedComposer({ expandButton }) { expandButton.addEventListener('click', open); }` },
  ]), true, '依存として受け取る共有Adapterのイベント接続を認める');
});

test('静的GUI操作要素は個別Renderer、native disclosure、または所有formのsubmitへ接続される', () => {
  assert.ok(controls.length > 0, 'index.htmlからID付き操作要素を抽出してください');
  const projectUi = rendererSources.find(({ name }) => name === 'project-ui.js')?.source ?? '';
  const settingsTabsAreRouted = /querySelectorAll\('#settings-navigation \[role="tab"\]'\)/u.test(projectUi)
    && /tab\.addEventListener\('click',\s*\(\)\s*=>\s*selectSettingsPage\(tab\.dataset\.settingsPage\)\)/u.test(projectUi);
  const applicationConfigFieldsAreRouted = /querySelectorAll\('\[data-config-path\]'\)/u.test(projectUi)
    && /control\.addEventListener\('change', async \(\) =>/u.test(projectUi)
    && /window\.ataraxia\.configuration\.set\(/u.test(projectUi);
  const gallery = rendererSources.find(({ name }) => name === 'media-gallery-ui.js')?.source ?? '';
  const unconnected = controls.filter((control) => {
    const promptPreview = rendererSources.find(({ name }) => name === 'common-prompt-preview.js')?.source ?? '';
    const imageUi = rendererSources.find(({ name }) => name === 'generated-images-ui.js')?.source ?? '';
    const videoPromptUi = rendererSources.find(({ name }) => name === 'video-generation-ui.js')?.source ?? '';
    if ((control.id === 'generated-image-common-preview' && imageUi.includes("element('common-preview')") && imageUi.includes('connectCommonPromptPreview({')
      || control.id === 'video-generation-common-preview' && videoPromptUi.includes("document.querySelector('#video-generation-common-preview')")
        && videoPromptUi.includes('connectCommonPromptPreview({'))
        && promptPreview.includes("button.addEventListener('click', show)")) return false;
    const catalogUi = rendererSources.find(({ name }) => name === 'media-model-catalog-ui.js')?.source ?? '';
    if (['image-components-type', 'image-components-encoder-1', 'image-components-encoder-2',
      'image-components-vae', 'image-components-save'].includes(control.id)
        && catalogUi.includes("document.querySelector('#image-components-' + name)")
        && catalogUi.includes("control?.addEventListener('change', componentState)")
        && catalogUi.includes("componentSave?.addEventListener('click', onComponentSave)")
        && projectUi.includes('connectMediaModelCatalog({')) return false;
    const wanUi = rendererSources.find(({ name }) => name === 'wan-a14b-ui.js')?.source ?? '';
    const videoUi = rendererSources.find(({ name }) => name === 'video-generation-ui.js')?.source ?? '';
    if (['video-a14b-mode', 'video-a14b-high', 'video-a14b-low', 'video-a14b-encoder', 'video-a14b-vae', 'video-a14b-split', 'video-a14b-add-pair'].includes(control.id)
        && wanUi.includes("group.addEventListener('change', onChange)")
        && wanUi.includes("fields['add-pair'].addEventListener('click', addPair)")
        && videoUi.includes('connectWanA14b({') && projectUi.includes('connectVideoGeneration({')) return false;
    const setupUi = rendererSources.find(({ name }) => name === 'initial-setup-ui.js')?.source ?? '';
    if (control.id === 'initial-setup-refresh' && setupUi.includes("find('refresh')")
        && setupUi.includes("refresh.addEventListener('click', manualRefresh)")
        && projectUi.includes('connectInitialSetup({')) return false;
    const setupRoutes = { launch: "launch.addEventListener('change', invalidate)",
      preview: "preview.addEventListener('click', showPreview)", start: "start.addEventListener('click', startSetup)",
      cancel: "cancel.addEventListener('click', stop)" };
    const setupRoute = setupRoutes[control.id?.replace('initial-setup-', '')];
    if (control.id?.startsWith('initial-setup-') && setupRoute && setupUi.includes(setupRoute)
        && projectUi.includes('connectInitialSetup({')) return false;
    const displayPreview = rendererSources.find(({ name }) => name === 'display-settings-preview.js')?.source ?? '';
    if (control.id === 'display-preview-replay' && projectUi.includes('connectDisplaySettingsPreview({')
        && displayPreview.includes("local('button').addEventListener('click', replay)")) return false;
    const mediaModelUi = rendererSources.find(({ name }) => name === 'media-model-acquisition-ui.js')?.source ?? '';
    const mediaModelRoutes = { select: ["select.addEventListener('change'"], preview: ["preview.addEventListener('click'"],
      install: ["install.addEventListener('click'"], cancel: ["cancel.addEventListener('click'"],
      register: ["register.addEventListener('click'"] };
    const mediaRoute = mediaModelRoutes[control.id?.replace('media-model-acquisition-', '')];
    if (control.id?.startsWith('media-model-acquisition-') && mediaRoute
        && mediaModelUi.includes("'#media-model-acquisition-' + id")
        && mediaRoute.every(listener => mediaModelUi.includes(listener))
        && projectUi.includes('connectMediaModelAcquisition({')) return false;
    const textModelUi = rendererSources.find(({ name }) => name === 'text-model-acquisition-ui.js')?.source ?? '';
    if (['recommend', 'catalog-preview', 'preview', 'page', 'license', 'base', 'install', 'cancel'].includes(control.id?.replace('text-model-', ''))
        && control.id.startsWith('text-model-') && (textModelUi.includes("on('" + control.id.slice('text-model-'.length) + "', 'click'")
          || (['text-model-page', 'text-model-license'].includes(control.id)
            && textModelUi.includes("['page', 'license']") && textModelUi.includes("on(kind, 'click'")))
        && projectUi.includes('connectTextModelAcquisition({')) return false;
    if (control.id === 'media-gallery-clear-session'
        && gallery.includes("document.querySelector('#media-gallery-clear-session')")
        && gallery.includes("clearSession?.addEventListener('click', resetSession)")
        && gallery.includes('sessionFilter = null; render()')) return false;
    const galleryAudioRoute = { 'media-gallery-play-audio': ['playAudio', 'previewSelectedAudio'],
      'media-gallery-export-audio': ['exportAudio', 'saveSelectedAudio'] }[control.id];
    if (galleryAudioRoute && gallery.includes("document.querySelector('#" + control.id + "')")
        && gallery.includes(`${galleryAudioRoute[0]}?.addEventListener('click', ${galleryAudioRoute[1]})`)) return false;
    const exportUi = rendererSources.find(({ name }) => name === 'media-export-ui.js')?.source ?? '';
    const exportField = control.id?.match(/^media-export-(format|quality|width|height|fps|rate|channels|bitrate|depth|run)$/u)?.[1];
    if (exportField && exportUi.includes("document.querySelector('#media-export-' + name)")
        && exportUi.includes("'" + exportField + "'") && exportUi.includes("fields.run.addEventListener('click', onRun)")
        && exportUi.includes("field.addEventListener('change', onChange)")
        && gallery.includes('connectMediaExport({') && projectUi.includes('connectMediaGallery({')) return false;
    const runtimeSettings = rendererSources.find(({ name }) => name === 'local-runtime-settings.js')?.source ?? '';
    if (control.id === 'local-runtime-backend' && runtimeSettings.includes("document.querySelector('#local-runtime-backend')")
        && runtimeSettings.includes("document.addEventListener('change'") && projectUi.includes('connectLocalRuntimeSettings(document')) return false;
    const lanControls = ['address', 'port', 'auto', 'cert', 'key', 'create-cert', 'export-cert', 'add', 'save', 'start', 'stop',
      'device-name', 'device-address', 'device-requests', 'issue', 'url', 'copy'];
    const lanUi = rendererSources.find(({ name }) => name === 'lan-web-ui.js')?.source ?? '';
    if (lanControls.some(id => control.id === 'lan-web-' + id)
        && lanUi.includes("document.querySelector('#" + control.id + "')")
        && lanUi.includes('addEventListener(') && projectUi.includes('initializeLanWebUi(document, window.ataraxia.lanWeb')) return false;
    const temporaryRoute = { 'temporary-session-regenerate': 'regenerateButton', 'temporary-session-close': 'closeButton' }[control.id];
    const temporaryController = rendererSources.find(({ name }) => name === 'temporary-session-ui.js')?.source ?? '';
    if (temporaryRoute && projectUi.includes(`${temporaryRoute}: document.querySelector('#${control.id}')`)
        && temporaryController.includes(`${temporaryRoute}.addEventListener('click'`)
        && projectUi.includes('connectTemporarySessionView({')) return false;
    if (/data-open-related-directory="(?:resources|koboldcpp)"/u.test(control.markup)
        && /querySelectorAll\('\[data-open-related-directory\]'\)/u.test(projectUi)
        && /button\.addEventListener\('click',\s*\(\)\s*=>\s*\{\s*void openRelatedDirectory\(\{ kind: button\.dataset\.openRelatedDirectory \}\)/u.test(projectUi)) return false;
    if (control.id === 'media-caption-prompt'
        && /mediaCaptionPrompt\.value/u.test(projectUi)
        && /mediaCaptionRun\.addEventListener\('click'/u.test(projectUi)) return false;
    const draftGroups = rendererSources.find(({ name }) => name === 'settings-draft-groups.js')?.source ?? '';
    if (['startup-parameter-save', 'llama-startup-parameter-save'].includes(control.id)
        && draftGroups.includes("document.querySelector('#" + control.id + "')")
        && draftGroups.includes("button.addEventListener('click'") && projectUi.includes('createSettingsDraftGroups({')) return false;
    if (settingsTabsAreRouted && control.id.startsWith('settings-tab-')) return false;
    if (applicationConfigFieldsAreRouted && (control.id === 'gui-recent-sessions-max' || control.markup.includes('data-config-path='))) return false;
    const associatedForm = control.markup.match(/\bform="([^"]+)"/u)?.[1];
    if (associatedForm && hasSubmitListenerForForm(associatedForm, rendererSources)) return false;
    return !hasRendererOperationConnection(control, rendererSources);
  });
  assert.deepEqual(unconnected.map(({ tag, id }) => ({ tag, id })), [],
    '新しい操作要素にはRenderer操作契約を追加するか、native disclosure／form経路を明示してください');
});

test('動的buttonの委譲操作は生成時data属性と実際の親click selectorを対応付ける', () => {
  const delegatedSources = rendererSources.filter(({ name }) => ['project-ui.js', 'conversation-entry-renderer.js'].includes(name));
  const fixture = [{ source: `const choose = document.createElement('button');
    choose.dataset.chooseEntryId = 'entry-1';
    list.addEventListener('click', (event) => { const target = event.target.closest('button[data-choose-entry-id]'); });` }];
  assert.equal(hasDelegatedButtonRoute({ variable: 'choose', dataProperty: 'chooseEntryId', owner: 'list', sources: fixture }), true);
  assert.equal(hasDelegatedButtonRoute({ variable: 'choose', dataProperty: 'chooseEntryId', owner: 'otherList', sources: fixture }), false,
    '別の親のclick listenerを委譲先と誤認しないでください');
  assert.equal(hasDelegatedButtonRoute({ variable: 'choose', dataProperty: 'chooseEntryId', owner: 'list',
    sources: [{ source: fixture[0].source.replace('data-choose-entry-id', 'data-other-entry-id') }] }), false,
  '生成時data属性と一致しないselectorを操作経路と誤認しないでください');

  // Reactの会話操作は実描画の属性と委譲先を部品テストで照合する。
  const projectUi = rendererSources.find(({ name }) => name === 'project-ui.js').source;
  assert.match(projectUi, /conversationList\.addEventListener\('click'/u);
  assert.match(projectUi, /reactRuntime\.ConversationRow/u);

});

test('動的buttonは挿入前にbuttonまたはsubmitの型を明示する', () => {
  const fixture = [{ name: 'fixture.js', source: `
    const accidentalSubmit = document.createElement('button');
    form.append(accidentalSubmit);
    const lateType = document.createElement('button');
    list.append(lateType);
    lateType.type = 'button';
    const explicitAction = document.createElement('button');
    explicitAction.type = 'button';
    list.append(explicitAction);
    const explicitSubmit = document.createElement('button');
    explicitSubmit.type = 'submit';
    form.append(explicitSubmit);
  ` }];
  assert.deepEqual(getDynamicButtonTypeViolations(fixture), [
    { file: 'fixture.js', variable: 'accidentalSubmit' },
    { file: 'fixture.js', variable: 'lateType' },
  ], '型を省略したbuttonはform内で意図せず送信操作になるため検出してください');
  assert.deepEqual(getDynamicButtonTypeViolations(rendererSources), [],
    'Rendererの動的buttonには意図したbutton/submit型を明記してください');
});
