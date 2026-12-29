// 確定した開始時刻と進捗がある場合だけ残り時間を推定する。
export function getMediaJobTiming(job, now = Date.now()) {
  if (job?.status === 'interrupted') return null;
  const start = Date.parse(job?.started ?? '');
  if (!Number.isFinite(start) || !Number.isFinite(now)) return null;
  const active = ['running', 'cancelling'].includes(job.status);
  const end = active ? now : Date.parse(job.updated ?? '');
  if (!Number.isFinite(end) || end < start) return null;
  const elapsed = Math.floor((end - start) / 1000);
  const remaining = active && Number.isSafeInteger(job.progress) && job.progress > 0 && job.progress < 100
    ? Math.ceil(elapsed * (100 - job.progress) / job.progress) : null;
  return { elapsed, remaining };
}

export function getMediaJobFailureKey(code) {
  const keys = { MEDIA_DEVICE_BUSY: 'gui_generated_failure_capacity', MEDIA_CAPACITY_UNAVAILABLE: 'gui_generated_failure_capacity',
    MEDIA_CONVERSATION_PRIORITY: 'gui_generated_failure_conversation_priority',
    MEDIA_BACKEND_BUSY: 'gui_generated_failure_busy', MEDIA_RESOURCE_BUSY: 'gui_generated_failure_busy', ASSET_BUSY: 'gui_generated_failure_busy',
    ASSET_APPROVAL_REQUIRED: 'gui_generated_failure_approval', ASSET_INTEGRITY_FAILED: 'gui_generated_failure_integrity' };
  return typeof code === 'string' && Object.hasOwn(keys, code) ? keys[code] : 'gui_generated_failure_unknown';
}
