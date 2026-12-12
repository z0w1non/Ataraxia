const base64Alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

function hasCanonicalBase64Padding(value) {
  if (value.endsWith('==')) return (base64Alphabet.indexOf(value.at(-3)) & 0x0f) === 0;
  if (value.endsWith('=')) return (base64Alphabet.indexOf(value.at(-2)) & 0x03) === 0;
  return true;
}

function hasAscii(bytes, offset, text) {
  if (offset + text.length > bytes.length) return false;
  for (let index = 0; index < text.length; index += 1) {
    if (bytes[offset + index] !== text.charCodeAt(index)) return false;
  }
  return true;
}

export function inspectMicrophoneWaveMedia(media) {
  if (media?.path !== 'audio/microphone.wav' || media.mime_type !== 'audio/wav'
      || typeof media.data_base64 !== 'string' || !media.data_base64
      || !Number.isSafeInteger(media.byte_length) || media.byte_length < 46
      || media.data_base64.length > Math.ceil(media.byte_length / 3) * 4
      || !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/u.test(media.data_base64)
      || !hasCanonicalBase64Padding(media.data_base64)) return false;
  let binary;
  try { binary = atob(media.data_base64); } catch { return false; }
  const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0));
  if (bytes.byteLength !== media.byte_length || !hasAscii(bytes, 0, 'RIFF') || !hasAscii(bytes, 8, 'WAVE')
      || !hasAscii(bytes, 12, 'fmt ') || !hasAscii(bytes, 36, 'data')) return false;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return view.getUint32(4, true) === bytes.byteLength - 8 && view.getUint32(16, true) === 16
    && view.getUint16(20, true) === 1 && view.getUint16(22, true) === 1
    && view.getUint32(24, true) === 16_000 && view.getUint32(28, true) === 32_000
    && view.getUint16(32, true) === 2 && view.getUint16(34, true) === 16
    && view.getUint32(40, true) === bytes.byteLength - 44;
}
