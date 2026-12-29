import test from 'node:test';
import assert from 'node:assert/strict';
import { validateRequestInterpretation } from '../../src/domain/request-interpretation.js';

test('解釈に絶対パスや親ディレクトリを含めない', () => {
  const base = { modes: ['work'], generation_style: 'precise' };
  for (const path of ['../outside', 'C:/outside', '/outside', 'a/../outside']) {
    assert.throws(() => validateRequestInterpretation({ ...base, artifact: {
      headings: [], require_order: false, max_lines: 0, bullet_labels: [], bullet_count: 0,
      bullets_per_heading: 0, actions: [{ path, action: 'modify' }], unknowns_heading: '', forbidden_paths: [],
    } }), { code: 'WORKFLOW_INVALID' });
  }
});
