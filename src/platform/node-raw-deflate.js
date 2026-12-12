import { inflateRawSync } from 'node:zlib';

export function inflateRawWithLimit(compressedBytes, { maxOutputLength } = {}) {
  if (!(compressedBytes instanceof Uint8Array) || !Number.isSafeInteger(maxOutputLength)
      || maxOutputLength < 1 || maxOutputLength > 16_385) {
    throw new TypeError('Raw-deflate input or output limit is invalid.');
  }
  return inflateRawSync(compressedBytes, { maxOutputLength });
}
