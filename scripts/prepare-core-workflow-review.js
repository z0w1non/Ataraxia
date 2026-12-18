import { readFile } from 'node:fs/promises';
import { loadCoreWorkflowCorpus } from '../tests-node/support/core-workflow-corpus.js';
import { createCoreWorkflowReviewPacket } from '../tests-node/support/core-workflow-review-packet.js';
import { isWorkflowWorkRoleId } from '../src/domain/workflow-model.js';

try {
  const [draftPath, ...extra] = process.argv.slice(2);
  if (!draftPath || extra.length) throw new TypeError('候補JSONファイルのパスを1件指定してください。');
  const draft = JSON.parse((await readFile(draftPath, 'utf8')).replace(/^\uFEFF/u, ''));
  const contracts = JSON.parse((await readFile(new URL('../configs/role-contracts.json', import.meta.url), 'utf8')).replace(/^\uFEFF/u, ''));
  const availableRoles = contracts.generic_agent.roles.map(({ id }) => id).filter(isWorkflowWorkRoleId);
  const packet = createCoreWorkflowReviewPacket(await loadCoreWorkflowCorpus(), draft, { availableRoles });
  console.log(JSON.stringify(packet, null, 2));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
