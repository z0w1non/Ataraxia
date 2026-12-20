import { open } from 'node:fs/promises';

export async function verifyDefaultModelSignature(file, kind) {
  const expected = kind === 'transcription' ? 'lmgg' : ['main', 'embedding'].includes(kind) ? 'GGUF' : null;
  if (!expected) throw new TypeError('Unknown model kind.');
  const handle = await open(file, 'r');
  try {
    const header = Buffer.alloc(4);
    const { bytesRead } = await handle.read(header, 0, 4, 0);
    if (bytesRead !== 4 || header.toString('ascii') !== expected) throw new Error('Model signature does not match its format.');
  } finally { await handle.close(); }
}
