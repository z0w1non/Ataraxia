import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { hashUtf8Sha256 } from '../../src/platform/node-sha256.js';
import { convertMstyPromptLibraryFiles } from '../../src/domain/msty-prompt-library.js';

test('Msty三種のMarkdownを既存catalog形式へ決定的に変換する', () => {
  const files = [
    { relative_path: 'Research/system.md', content: 'Use evidence for {{project}}.' },
    { relative_path: 'Research/user.md', content: 'Summarize {{request}}.' },
    { relative_path: 'Research/refinement.md', content: 'Check omissions.' },
    { relative_path: 'Research/notes.txt', content: 'must not be interpreted' },
  ];
  const options = { files, availableRoleIds: ['researcher', 'reporter'], hashText: hashUtf8Sha256 };
  const first = convertMstyPromptLibraryFiles(options);
  const second = convertMstyPromptLibraryFiles(options);
  assert.deepEqual(first, second);
  assert.deepEqual(first.prompt_components[0].roles, ['researcher', 'reporter']);
  assert.equal(first.quick_requests[0].request, 'Summarize {{request}}.');
  assert.equal(first.response_refinements[0].prompt, 'Check omissions.');
  assert.deepEqual(first.ignored_files, ['Research/notes.txt (unsupported extension)']);
  assert.equal(first.prompt_components[0].id, `msty-${hashUtf8Sha256('system\nresearch/system.md').slice(0, 20)}`);
});

test('Msty取込みは安全でないパス、重複、上限超過、不正roleを拒否する', () => {
  const call = (files, options = {}) => convertMstyPromptLibraryFiles({
    files, availableRoleIds: ['researcher'], hashText: hashUtf8Sha256, ...options,
  });
  assert.throws(() => call([{ relative_path: '../system.md', content: 'x' }]), { code: 'MSTY_PROMPT_INVALID' });
  assert.throws(() => call([
    { relative_path: 'A/system.md', content: 'x' }, { relative_path: 'a/SYSTEM.md', content: 'y' },
  ]), { code: 'MSTY_PROMPT_INVALID' });
  assert.throws(() => call([{ relative_path: 'A/system.md', content: 'x'.repeat(16_385) }]), { code: 'MSTY_PROMPT_SIZE_LIMIT' });
  assert.throws(() => call([{ relative_path: 'A/system.md', content: '😀'.repeat(4_097) }]), { code: 'MSTY_PROMPT_SIZE_LIMIT' });
  assert.throws(() => call([{ relative_path: 'A/system.md', content: 'x' }], { availableRoleIds: ['core'] }), { code: 'MSTY_PROMPT_INVALID' });
  assert.throws(() => call([{ relative_path: 'A/refinement.md', content: '\u0000' }]), { code: 'MSTY_PROMPT_INVALID' });
});

test('Msty Domain requires the SHA-256 port and has no Node crypto or Buffer dependency', () => {
  assert.throws(() => convertMstyPromptLibraryFiles({ files: [], availableRoleIds: ['researcher'] }), /SHA-256 port/i);
  const source = readFileSync(new URL('../../src/domain/msty-prompt-library.js', import.meta.url), 'utf8');
  assert.doesNotMatch(source, /node:crypto|\bBuffer\b/u);
});
