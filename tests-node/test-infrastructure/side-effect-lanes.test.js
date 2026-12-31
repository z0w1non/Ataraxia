import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { visualTestNames } from '../../scripts/visual-test-policy.js';
import { resolveGuiSandboxCommand } from './gui-sandbox.js';

test('検証コマンドの副作用分類をすべて実行契約に対応付ける', () => {
  const scripts = JSON.parse(readFileSync('package.json', 'utf8')).scripts;
  const contract = JSON.parse(readFileSync('tests-node/contracts/test-execution-boundaries.json', 'utf8'));
  assert.equal(contract.version, 1);
  assert.ok(Array.isArray(contract.lanes) && contract.lanes.length);
  const classified = [];
  for (const { commands, effects, conditions } of contract.lanes) {
    assert.ok(Array.isArray(commands) && commands.length && effects?.trim() && conditions?.trim());
    for (const command of commands) {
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
