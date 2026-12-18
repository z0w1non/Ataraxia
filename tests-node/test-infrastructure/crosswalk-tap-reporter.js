import { tap } from 'node:test/reporters';
import { recordTestExecution } from './crosswalk-execution-audit.js';

export default async function* crosswalkTapReporter(source) {
  const records = new Map();
  async function* observe() {
    for await (const event of source) {
      recordTestExecution(records, event, process.cwd());
      yield event;
    }
  }
  yield* tap(observe());
  yield `\nCROSSWALK_EXECUTION_RECORDS:${JSON.stringify([...records])}\n`;
}
