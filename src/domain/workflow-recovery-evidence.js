import { getCurrentWorkspaceChanges } from './workspace-change-evidence.js';
import { projectWorkspaceChangeReview } from './workspace-change-review.js';

const actions = new Set(['create', 'modify', 'delete']);
function safePath(path) {
  return typeof path === 'string' && path.length > 0 && path.length <= 512
    && !/[\\:\u0000-\u001f\u007f]/u.test(path)
    && path.split('/').every((part) => part && part !== '.' && part !== '..');
}

export function validateWorkflowRecoveryEvidence(value) {
  const review = value?.change_review;
  const validReview = review === undefined || Boolean(value.approval_command_id && projectWorkspaceChangeReview(review)
    && Object.keys(review).every((key) => ['files', 'commandIds'].includes(key))
    && review.files.every((file) => Object.keys(file).every((key) => ['path', 'action', 'startLine', 'ranges', 'removedLines', 'addedLines', 'beforeHash', 'afterHash'].includes(key)))
    && review.commandIds.includes(value.approval_command_id));
  return Boolean(value && typeof value === 'object' && !Array.isArray(value)
    && Object.keys(value).every((key) => ['operations', 'omitted', 'verification', 'approval_command_id', 'change_review', 'review_expires_at'].includes(key))
    && validReview
    && (value.review_expires_at === undefined || (review !== undefined && Number.isSafeInteger(value.review_expires_at)
      && value.review_expires_at > 0 && value.review_expires_at <= 8_640_000_000_000_000))
    && (value.approval_command_id === undefined || (typeof value.approval_command_id === 'string'
      && /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/u.test(value.approval_command_id)))
    && Array.isArray(value.operations) && value.operations.length <= 20
    && value.operations.every((item) => item && typeof item === 'object'
      && Object.keys(item).every((key) => ['path', 'action'].includes(key))
      && safePath(item.path) && actions.has(item.action))
    && Number.isSafeInteger(value.omitted) && value.omitted >= 0
    && ['verified', 'unconfirmed'].includes(value.verification));
}

export function summarizeWorkflowRecoveryEvidence(history) {
  if (!Array.isArray(history)) return null;
  // 呼び出し元が現在の依頼に限定した履歴を渡す。再計画前の確定操作も保持する。
  const committed = history.map((entry) => entry?.role === 'executor' && entry.effect_state !== 'committed'
    ? { ...entry, status: 'failed' } : entry);
  const { operations } = getCurrentWorkspaceChanges(committed.filter((entry) => entry?.role !== 'core'));
  const safe = operations.filter((item) => safePath(item.path));
  const lastChange = committed.findLastIndex((entry) => entry?.role === 'executor'
    && entry.status === 'complete' && entry.effect_state === 'committed');
  const lastVerification = committed.findLastIndex((entry) => entry?.role === 'verifier');
  const verified = lastVerification > lastChange && lastVerification >= 0
    && committed[lastVerification].status === 'complete' && committed[lastVerification].result?.verified === true;
  return { operations: safe.slice(0, 20), omitted: Math.max(0, safe.length - 20),
    verification: verified ? 'verified' : 'unconfirmed' };
}
