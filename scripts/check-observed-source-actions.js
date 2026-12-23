import { readFile } from 'node:fs/promises';
import { evaluateObservedSourceActions } from './evaluate-observed-source-actions.js';

const root = new URL('../', import.meta.url);
const result = await evaluateObservedSourceActions({ readSource: (name) => readFile(new URL(name, root), 'utf8') });
process.stdout.write(JSON.stringify(result) + '\n');
