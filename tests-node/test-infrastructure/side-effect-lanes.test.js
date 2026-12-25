import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { visualTestNames } from '../../scripts/visual-test-policy.js';
import { resolveGuiSandboxCommand } from './gui-sandbox.js';

test('検証コマンドの副作用分類をすべて資料に対応付ける', () => {
  const scripts = JSON.parse(readFileSync('package.json', 'utf8')).scripts;
  const document = readFileSync('docs/TEST_BOUNDARY_COVERAGE.md', 'utf8');
  const section = document.split('## 実行器の副作用と隔離\n')[1]?.split('\n## ')[0];
  assert.ok(section, '実行器の分類が必要です');
  const rows = section.split('\n').filter((line) => line.startsWith('| `'));
  const classified = [];
  for (const row of rows) {
    const [, commands, boundary, conditions] = row.split('|');
    assert.ok(boundary?.trim() && conditions?.trim(), row);
    for (const [, command] of commands.matchAll(/`([^`]+)`/gu)) {
      classified.push(command);
      assert.ok(Object.hasOwn(scripts, command), command);
      const visual = scripts[command] === 'node scripts/run-visual-test.js ' + command && visualTestNames.includes(command);
      const scriptFile = visual ? resolveGuiSandboxCommand(command)[0]
        : scripts[command].match(/(?:^|\s)(tests-node\/[\w./-]+\.js)/u)?.[1];
      assert.ok(scriptFile && existsSync(scriptFile), command);
    }
  }
  const expected = Object.keys(scripts).filter((name) => /^(?:test:(?:all|ui)(?::|$)|smoke:|integration:)/u.test(name));
  assert.deepEqual(classified.sort(), expected.sort());
});
