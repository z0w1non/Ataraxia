import { diagnoseWorkflowLog } from '../domain/workflow-diagnosis.js';

export async function readWorkflowDiagnosis({ logPaths, readText } = {}) {
  if (!Array.isArray(logPaths) || logPaths.length === 0 || logPaths.some((value) => typeof value !== 'string' || !value)
      || typeof readText !== 'function') throw new TypeError('Workflow diagnosis log inputs are invalid.');
  let lastError;
  for (const logPath of logPaths) {
    try {
      const diagnosis = diagnoseWorkflowLog(await readText(logPath), { logPath });
      return { logPath, diagnosis };
    } catch (error) {
      if (error?.code !== 'WORKFLOW_DIAGNOSIS_NO_EVENTS' && error?.code !== 'ENOENT') throw error;
      lastError = error;
    }
  }
  throw lastError ?? new Error('No workflow log could be read.');
}
