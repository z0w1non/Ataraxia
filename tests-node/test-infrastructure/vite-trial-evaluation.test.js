import test from 'node:test';
import assert from 'node:assert/strict';
import { assessViteTrial } from '../../scripts/evaluate-vite-trial.js';

const conditions = 'a'.repeat(64);
const gates = { offline_start: true, communication_restricted: true, public_scope_restricted: true };
const trial = (round, mode, update = 100) => ({ round, mode, conditions_sha256: conditions,
  startup_ms: 200, css_update_ms: update, js_update_ms: update, build_ms: 300,
  baseline_busy_fraction: 0.2, system_busy_fraction: 0.3, post_busy_fraction: 0.2, passed: true });
const trials = () => [1, 2, 3].flatMap((round) => round % 2
  ? [trial(round, 'current'), trial(round, 'vite', 70)] : [trial(round, 'vite', 70), trial(round, 'current')]);

test('Vite比較は同条件の逐次測定と配布・通信の確認が揃った場合だけ採用を判断する', () => {
  const result = assessViteTrial({ trials: trials(), gates });
  assert.equal(result.status, 'adopt');
  assert.equal(result.metrics.css_update_ms.current.p50, 100);
  assert.equal(result.metrics.js_update_ms.vite.p50, 70);
  assert.equal(assessViteTrial({ trials: trials(), gates: { ...gates, offline_start: false } }).status, 'retain');
  assert.equal(assessViteTrial({ trials: trials(), gates: {} }).status, 'hold');
  const slow = trials().map((entry) => entry.mode === 'vite' ? { ...entry, js_update_ms: 110 } : entry);
  assert.equal(assessViteTrial({ trials: slow, gates }).status, 'retain');
});

test('欠測・条件違い・高負荷・失敗・重複は改善と認定しない', () => {
  for (const patch of [{ conditions_sha256: 'b'.repeat(64) }, { system_busy_fraction: 0.9 },
    { system_busy_fraction: null }, { baseline_busy_fraction: null }, { post_busy_fraction: 0.8 },
    { css_update_ms: null }, { round: 2 }, { passed: false }]) {
    const samples = trials();
    samples[1] = { ...samples[1], ...patch };
    assert.notEqual(assessViteTrial({ trials: samples, gates }).status, 'adopt');
  }
  assert.equal(assessViteTrial({ trials: trials().slice(0, 4), gates }).status, 'hold');
});

test('両順序が含まれていても交互順でない測定は保留する', () => {
  const samples = [...trials(), trial(4, 'vite', 70), trial(4, 'current')];
  [samples[4], samples[5]] = [samples[5], samples[4]];
  assert.deepEqual(assessViteTrial({ trials: samples, gates }), { status: 'hold', reason: 'unbalanced-order' });
});
