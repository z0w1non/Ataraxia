import { createHash } from 'node:crypto';

export function hashUtf8Sha256(value) {
  if (typeof value !== 'string') throw new TypeError('SHA-256 input must be UTF-8 text.');
  return createHash('sha256').update(value, 'utf8').digest('hex');
}

export function hashBytesSha256(value) {
  if (!(value instanceof Uint8Array)) throw new TypeError('SHA-256 input must be a byte array.');
  return createHash('sha256').update(value).digest('hex');
}
