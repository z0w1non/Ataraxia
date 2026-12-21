import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import { readPerformanceRecords } from '../tests-node/test-infrastructure/test-performance-store.js';
import { assertSandboxGuest } from '../tests-node/test-infrastructure/gui-sandbox.js';

assertSandboxGuest();

if (process.env.ATARAXIA_GUI_SANDBOX_GUEST !== '1') {
  throw new Error('Sandbox内でのみ性能記録を出力できます。');
}

const { records } = await readPerformanceRecords(path.join(process.cwd(), 'runtime', 'test-performance'));
await writeFile('C:\\AtaraxiaOutput\\performance.json', JSON.stringify(records), { flag: 'wx' });
