import test from 'node:test';
import assert from 'node:assert/strict';
import { parseValidationOptions, validationSteps, runDevelopmentValidation } from '../../scripts/development-validation.js';

test('検証範囲と配布の明示指定を検査する', () => {
  assert.deepEqual(parseValidationOptions(['--scope', 'local', '--file', 'src/domain/example.js']),
    { scope: 'local', pack: false, files: ['src/domain/example.js'] });
  for (const args of [[], ['--scope', 'local'], ['--scope', 'local', '--file', 'src/../secret'],
    ['--scope', 'local', '--file', 'src/a.js', '--package'], ['--scope', 'gui', '--file', 'src/a.js']]) {
    assert.throws(() => parseValidationOptions(args));
  }
  assert.deepEqual(validationSteps(parseValidationOptions(['--scope', 'all', '--package'])).map(step => step.name), ['all', 'links', 'package']);
});

test('失敗や証拠不足の後に配布しない', async () => {
  const called = [];
  const result = await runDevelopmentValidation(parseValidationOptions(['--scope', 'gui', '--package']), async step => {
    called.push(step.name); return { code: 0, stdout: '' };
  });
  assert.equal(result.status, 'failed');
  assert.deepEqual(called, ['gui']);
  const failed = await runDevelopmentValidation(parseValidationOptions(['--scope', 'all', '--package']), async () => { throw Error(); });
  assert.equal(failed.results[0].exitCode, null);
});
