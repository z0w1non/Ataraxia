import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';

export function createNodeMcpOAuthCryptoAdapter() {
  return Object.freeze({
    randomBytes(size) {
      if (!Number.isSafeInteger(size) || size < 1 || size > 4096) throw new TypeError('MCP OAuth random byte size is invalid.');
      return Uint8Array.from(randomBytes(size));
    },
    hashBase64Url(value) {
      if (typeof value !== 'string') throw new TypeError('MCP OAuth hash input must be text.');
      return createHash('sha256').update(value, 'ascii').digest('base64url');
    },
    secureEqual(left, right) {
      if (!(left instanceof Uint8Array) || !(right instanceof Uint8Array) || left.length !== right.length) return false;
      return timingSafeEqual(left, right);
    },
  });
}
