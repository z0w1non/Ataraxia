import { readFile } from 'node:fs/promises';
import { compareTestProfiles, parseTestProfiles } from '../tests-node/test-infrastructure/test-time-regression.js';

const [baselinePath, currentPath, ...extra] = process.argv.slice(2);
if (!baselinePath || !currentPath || extra.length) throw new TypeError('基準と比較先の計測ログを指定してください。');
const readProfiles = async (file) => parseTestProfiles((await readFile(file, 'utf8')).replace(/^\uFEFF/u, ''));
const result = compareTestProfiles(await readProfiles(baselinePath), await readProfiles(currentPath));
process.stdout.write(JSON.stringify(result, null, 2) + '\n');
process.exitCode = result.status === '正常' ? 0 : result.status === '増加' ? 1 : 2;
