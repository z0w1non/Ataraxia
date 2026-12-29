const id = value => typeof value === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9_.:-]{0,79}$/u.test(value);
const kinds = new Set(['image', 'audio', 'video', 'subtitles']);
const statuses = new Set(['queued', 'running', 'cancelling', 'completed', 'failed', 'cancelled', 'interrupted']);

// JSON のキー順に依存せず、依頼内容の一致を比較する。
function canonical(value, depth = 0) {
  if (depth > 12) throw new TypeError('Invalid media goal request.');
  if (value === null || typeof value === 'boolean' || typeof value === 'string') return JSON.stringify(value);
  if (typeof value === 'number' && Number.isFinite(value)) return JSON.stringify(value);
  if (Array.isArray(value)) return '[' + value.map(item => canonical(item, depth + 1)).join(',') + ']';
  if (value && [Object.prototype, null].includes(Object.getPrototypeOf(value))) {
    return '{' + Object.keys(value).sort().map(key => JSON.stringify(key) + ':' + canonical(value[key], depth + 1)).join(',') + '}';
  }
  throw new TypeError('Invalid media goal request.');
}

// 検証済みの依存画像だけを生成依頼の参照元に割り当てる。
export function resolveMediaGoalRequest(item, artifacts) {
  if (!item.referenceFrom) return item.request;
  const source = artifacts?.[item.referenceFrom];
  if (source?.kind !== 'image' || !id(source.id)) throw new Error('Media goal reference is unavailable.');
  return { ...item.request, parentId: source.id };
}

// 実行は行わない。成果の照合結果は信頼済みアダプターから受け取る。
export function reconcileMediaGoal(plan, jobs, verifiedArtifacts = []) {
  if (!plan || !['active', 'paused', 'stopped'].includes(plan.mode) || !Number.isSafeInteger(plan.maxJobs)
      || plan.maxJobs < 0 || plan.maxJobs > 1000 || !Array.isArray(plan.items) || plan.items.length > 1000
      || !Array.isArray(jobs) || !Array.isArray(verifiedArtifacts)) throw new TypeError('Invalid media goal.');
  const items = new Map(), bound = new Set(), jobMap = new Map();
  for (const job of jobs) {
    if (!job || !id(job.id) || jobMap.has(job.id) || !statuses.has(job.status)) throw new TypeError('Invalid media goal job.');
    jobMap.set(job.id, job);
  }
  for (const item of plan.items) {
    if (!item || !id(item.id) || items.has(item.id) || !kinds.has(item.kind) || !Array.isArray(item.dependsOn)
        || item.dependsOn.some(dependency => !id(dependency)) || new Set(item.dependsOn).size !== item.dependsOn.length
        || (item.referenceFrom !== undefined && (!id(item.referenceFrom) || item.kind !== 'image'
          || !item.dependsOn.includes(item.referenceFrom) || item.request?.parentId || !item.request?.edit))
        || (item.jobId != null && (!id(item.jobId) || bound.has(item.jobId)))) throw new TypeError('Invalid media goal item.');
    const signature = canonical(item.request);
    if (signature.length > 64000 || !item.request || Array.isArray(item.request) || typeof item.request !== 'object') {
      throw new TypeError('Invalid media goal request.');
    }
    if (item.jobId) bound.add(item.jobId);
    items.set(item.id, { ...item, signature });
  }
  const visiting = new Set(), done = new Set(), order = [];
  function visit(key) {
    if (done.has(key)) return;
    if (!items.has(key) || visiting.has(key)) throw new TypeError('Invalid media goal dependency.');
    visiting.add(key);
    const reference = items.get(key).referenceFrom;
    if (reference && items.get(reference)?.kind !== 'image') throw new TypeError('Invalid media goal reference.');
    for (const dependency of items.get(key).dependsOn) visit(dependency);
    visiting.delete(key); done.add(key); order.push(key);
  }
  for (const key of items.keys()) visit(key);
  const verified = new Map();
  for (const artifact of verifiedArtifacts) {
    if (!artifact || !kinds.has(artifact.kind) || !id(artifact.id) || !/^[a-f0-9]{64}$/u.test(artifact.sha256 ?? '')) {
      throw new TypeError('Invalid verified media artifact.');
    }
    const key = artifact.kind + ':' + artifact.id;
    if (verified.has(key)) throw new TypeError('Duplicate verified media artifact.');
    verified.set(key, artifact.sha256);
  }
  const results = new Map(), used = new Set(), artifacts = Object.create(null);
  for (const key of order) {
    const item = items.get(key), job = jobMap.get(item.jobId);
    const dependenciesReady = item.dependsOn.every(dependency => results.get(dependency).status === 'complete');
    let status = 'ready';
    if (item.jobId) {
      const expected = !item.referenceFrom || artifacts[item.referenceFrom] ? resolveMediaGoalRequest(item, artifacts) : null;
      if (!job || !job.request || !expected || canonical(job.request) !== canonical(expected)) status = 'unverified';
      else if (['queued', 'running', 'cancelling'].includes(job.status)) status = 'pending';
      else if (job.status !== 'completed') status = 'failed';
      else {
        const artifact = job.result, artifactKey = item.kind + ':' + artifact?.id;
        if (!artifact || !/^[a-f0-9]{64}$/u.test(artifact.sha256 ?? '') || verified.get(artifactKey) !== artifact.sha256
            || used.has(artifactKey) || !dependenciesReady) status = 'unverified';
        else { status = 'complete'; used.add(artifactKey); artifacts[key] = { kind: item.kind, id: artifact.id, sha256: artifact.sha256 }; }
      }
    } else if (!dependenciesReady) status = 'blocked';
    else if (plan.mode !== 'active') status = 'paused';
    else if (bound.size >= plan.maxJobs) status = 'budget';
    results.set(key, { id: key, kind: item.kind, status });
  }
  const entries = plan.items.map(item => results.get(item.id));
  const consumed = [...bound].reduce((total, key) => total + Math.max(1,
    Number.isSafeInteger(jobMap.get(key)?.attempt) && jobMap.get(key).attempt > 0 ? jobMap.get(key).attempt : 1), 0);
  if (consumed >= plan.maxJobs) {
    for (const entry of entries) if (entry.status === 'ready') entry.status = 'budget';
  }
  return { entries, artifacts, complete: entries.length > 0 && entries.every(item => item.status === 'complete'),
    ready: entries.filter(item => item.status === 'ready').map(item => item.id),
    boundJobs: bound.size, remainingBudget: Math.max(0, plan.maxJobs - consumed) };
}
