import test from 'node:test';
import assert from 'node:assert/strict';
import { createPromptMacroContext, expandPromptMacros, expandPromptComponentMacros } from '../../src/domain/prompt-macros.js';

test('プロンプトマクロは明示された日時を要求する', () => {
  assert.throws(() => createPromptMacroContext({ project: 'A', session: 'B', request: 'C' }), /clock/i);
});

test('expands supported macros case-insensitively in one pass using the supplied clock', () => {
  const context = createPromptMacroContext({ project: 'Project Alpha', session: 'Session Beta',
    request: 'Review this change.', now: new Date('2026-12-04T00:00:00.000Z') });
  const expectedTime = `${String(context.date)} at ${context.time}`;
  assert.equal(expandPromptMacros('For {{project}} / {{SESSION}} on {{date}} at {{time}}: {{request}}', context),
    `For Project Alpha / Session Beta on ${expectedTime}: Review this change.`);
  assert.equal(expandPromptMacros('{{project}}', createPromptMacroContext({ project: '{{time}}', session: '', request: '', now: new Date('2026-12-04T00:00:00Z') })), '{{time}}');
});

test('rejects unsupported, legacy, malformed macros, invalid context and expanded text over the limit', () => {
  const context = createPromptMacroContext({ project: '', session: '', request: '', now: new Date('2026-12-04T00:00:00Z') });
  for (const value of ['{{char}}', '<USER>', '{{request', '{{bad value}}']) {
    assert.throws(() => expandPromptMacros(value, context), /unsupported prompt macro/i);
  }
  assert.throws(() => createPromptMacroContext({ project: 'x'.repeat(1_048_577), session: '', request: '', now: new Date() }), /1 MiB/i);
  assert.throws(() => expandPromptMacros('{{request}}', { ...context, request: 3 }), /context/i);
  assert.throws(() => expandPromptMacros('{{project}}', { ...context, project: 'x'.repeat(1_048_577) }), /1 MiB/i);
});

test('expands prompt component content without mutating source and enforces its item contract', () => {
  const context = createPromptMacroContext({ project: 'A', session: 'B', request: 'C', now: new Date('2026-12-04T00:00:00Z') });
  const source = [{ id: 'rules', content: '{{project}}/{{session}}/{{request}}', enabled: true }];
  const result = expandPromptComponentMacros(source, context);
  assert.equal(result[0].content, 'A/B/C');
  assert.equal(source[0].content, '{{project}}/{{session}}/{{request}}');
  assert.throws(() => expandPromptComponentMacros([{ id: 'bad' }], context), /content/i);
  assert.throws(() => expandPromptComponentMacros(Array(65).fill({ content: 'x' }), context), /64/i);
});
