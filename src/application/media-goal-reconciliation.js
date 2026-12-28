import { reconcileMediaGoal } from '../domain/media-goal.js';

// 許可された実ファイルの照合だけを成功証拠にする。生成や再試行は起動しない。
export function createMediaGoalReconciliation({ listJobs, readArtifact } = {}) {
  if (![listJobs, readArtifact].every(port => typeof port === 'function')) throw new TypeError('Media goal ports are required.');
  return async function reconcile(plan, { signal } = {}) {
    signal?.throwIfAborted();
    const snapshot = structuredClone(plan);
    // 表示用の経過時間や進捗は成果の同一性に影響しない。
    const identity = jobs => JSON.stringify(jobs.map(({ id, status, request, result, attempt }) =>
      ({ id, status, request, result: result && { id: result.id, sha256: result.sha256 }, attempt })).sort((a, b) => a.id.localeCompare(b.id)));
    for (let attempt = 0; attempt < 3; attempt++) {
      const jobs = structuredClone(await listJobs({ signal }));
      // 不正な計画はファイル読取前に拒否する。
      reconcileMediaGoal(snapshot, jobs);
      const selected = new Set(snapshot.items.map(item => item.jobId).filter(Boolean));
      const observed = jobs.filter(job => selected.has(job.id));
      const verified = new Map();
      for (const item of snapshot.items) {
        signal?.throwIfAborted();
        const job = observed.find(candidate => candidate.id === item.jobId);
        if (job?.status !== 'completed' || !job.result?.id || !job.result?.sha256) continue;
        try {
          const artifact = await readArtifact({ kind: item.kind, id: job.result.id, sha256: job.result.sha256 }, { signal });
          if (artifact?.kind === item.kind && artifact.id === job.result.id && artifact.sha256 === job.result.sha256) {
            verified.set(item.kind + ':' + artifact.id, { kind: item.kind, id: artifact.id, sha256: artifact.sha256 });
          }
        } catch { signal?.throwIfAborted(); /* 権限取消や破損は未確認として扱う。 */ }
      }
      signal?.throwIfAborted();
      const latest = (await listJobs({ signal })).filter(job => selected.has(job.id));
      signal?.throwIfAborted();
      if (identity(observed) !== identity(latest)) continue;
      return reconcileMediaGoal(snapshot, latest, [...verified.values()]);
    }
    throw new Error('Media goal jobs changed during verification.');
  };
}
