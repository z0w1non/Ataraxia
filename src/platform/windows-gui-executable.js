// PE/COFF の Optional Header にある Subsystem を検査する。
export function assertWindowsGuiExecutable(bytes) {
  if (!Buffer.isBuffer(bytes) || bytes.length < 64 || bytes.readUInt16LE(0) !== 0x5a4d) {
    throw new TypeError('Windows executable has no valid DOS header.');
  }
  const pe = bytes.readUInt32LE(0x3c);
  if (pe < 64 || pe > bytes.length - 24 || bytes.readUInt32LE(pe) !== 0x00004550) {
    throw new TypeError('Windows executable has no valid PE header.');
  }
  const optionalSize = bytes.readUInt16LE(pe + 20);
  const optional = pe + 24;
  if (optionalSize < 70 || optionalSize > bytes.length - optional
      || ![0x10b, 0x20b].includes(bytes.readUInt16LE(optional))) {
    throw new TypeError('Windows executable has no valid optional header.');
  }
  if (bytes.readUInt16LE(optional + 68) !== 2) {
    throw new Error('Windows desktop executable must use the GUI subsystem.');
  }
}
