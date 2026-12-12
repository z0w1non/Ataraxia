export function utf8ByteLength(value) {
  if (typeof value !== 'string') throw new TypeError('UTF-8 byte length input must be a string.');
  return new TextEncoder().encode(value).byteLength;
}
