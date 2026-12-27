// 形式比較用の合成 GLB。製品の生成経路や外部ファイルには接続しない。
export const mediaExtensionEvaluation = Object.freeze({
  capability: 'static-mesh-preview',
  input: 'embedded-glb-2.0',
  outputs: Object.freeze(['geometry-summary', 'svg-preview']),
  unsupported: Object.freeze(['materials', 'animation', 'external-resources', 'generation'])
});

export function createSyntheticGlb() {
  const positions = Buffer.alloc(36);
  [[0, 0, 0], [1, 0, 0], [0, 1, 0]].flat().forEach((value, index) => positions.writeFloatLE(value, index * 4));
  const binary = Buffer.concat([positions, Buffer.from([0, 0, 1, 0, 2, 0, 0, 0])]);
  const scene = { asset: { version: '2.0' }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0 }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0 }, indices: 1 }] }],
    buffers: [{ byteLength: binary.length }],
    bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: 36 }, { buffer: 0, byteOffset: 36, byteLength: 6 }],
    accessors: [{ bufferView: 0, componentType: 5126, count: 3, type: 'VEC3', min: [0, 0, 0], max: [1, 1, 0] },
      { bufferView: 1, componentType: 5123, count: 3, type: 'SCALAR' }] };
  const json = Buffer.from(JSON.stringify(scene));
  const padded = Buffer.alloc(Math.ceil(json.length / 4) * 4, 0x20);
  json.copy(padded);
  const header = Buffer.alloc(12), jsonHeader = Buffer.alloc(8), binHeader = Buffer.alloc(8);
  header.write('glTF'); header.writeUInt32LE(2, 4); header.writeUInt32LE(28 + padded.length + binary.length, 8);
  jsonHeader.writeUInt32LE(padded.length); jsonHeader.write('JSON', 4);
  binHeader.writeUInt32LE(binary.length); binHeader.write('BIN\0', 4);
  return Buffer.concat([header, jsonHeader, padded, binHeader, binary]);
}

// 評価対象は埋込みバッファの単一三角形メッシュに限定する。
export function inspectSyntheticGlb(bytes) {
  if (!Buffer.isBuffer(bytes) || bytes.length < 28 || bytes.length > 1024 ** 2
      || bytes.toString('ascii', 0, 4) !== 'glTF' || bytes.readUInt32LE(4) !== 2
      || bytes.readUInt32LE(8) !== bytes.length || bytes.toString('ascii', 16, 20) !== 'JSON') {
    throw new Error('Invalid GLB header.');
  }
  const jsonLength = bytes.readUInt32LE(12), binStart = 20 + jsonLength;
  if (jsonLength % 4 || binStart + 8 > bytes.length || bytes.toString('ascii', binStart + 4, binStart + 8) !== 'BIN\0') {
    throw new Error('Invalid GLB chunks.');
  }
  const binLength = bytes.readUInt32LE(binStart), binary = bytes.subarray(binStart + 8);
  if (binLength % 4 || binary.length !== binLength) throw new Error('Invalid GLB binary length.');
  const scene = JSON.parse(bytes.toString('utf8', 20, binStart));
  if (scene.asset?.version !== '2.0' || scene.extensionsRequired?.length || scene.buffers?.length !== 1
      || scene.buffers[0].uri !== undefined || scene.buffers[0].byteLength > binary.length
      || scene.meshes?.length !== 1 || scene.meshes[0].primitives?.length !== 1) throw new Error('Unsupported GLB scene.');
  const primitive = scene.meshes[0].primitives[0];
  if (primitive.mode !== undefined && primitive.mode !== 4) throw new Error('Unsupported primitive.');
  function accessor(index, type, componentType, stride) {
    const entry = scene.accessors?.[index], view = scene.bufferViews?.[entry?.bufferView];
    if (!entry || !view || entry.type !== type || entry.componentType !== componentType || entry.sparse
        || view.buffer !== 0 || view.byteStride !== undefined || !Number.isSafeInteger(entry.count)
        || entry.count < 1 || entry.count > 10000) throw new Error('Unsupported accessor.');
    const offset = (view.byteOffset ?? 0) + (entry.byteOffset ?? 0), size = entry.count * stride;
    if (!Number.isSafeInteger(offset) || offset < 0 || size > view.byteLength - (entry.byteOffset ?? 0)
        || offset + size > binary.length) throw new Error('Invalid accessor bounds.');
    return { offset, count: entry.count };
  }
  const vertices = accessor(primitive.attributes?.POSITION, 'VEC3', 5126, 12);
  const indices = accessor(primitive.indices, 'SCALAR', 5123, 2);
  if (indices.count % 3) throw new Error('Invalid triangle count.');
  const points = Array.from({ length: vertices.count }, (_, i) =>
    [0, 4, 8].map(delta => binary.readFloatLE(vertices.offset + i * 12 + delta)));
  const faces = Array.from({ length: indices.count }, (_, i) => binary.readUInt16LE(indices.offset + i * 2));
  if (points.flat().some(value => !Number.isFinite(value) || Math.abs(value) > 10000)
      || faces.some(index => index >= points.length)) throw new Error('Invalid geometry.');
  return { points, faces, materials: scene.materials?.length ?? 0, animations: scene.animations?.length ?? 0 };
}

export function previewSyntheticGlb(bytes) {
  const { points, faces } = inspectSyntheticGlb(bytes);
  const projected = points.map(([x, y, z]) => [100 + 60 * (x - z / 2), 150 - 60 * (y + z / 2)]);
  const paths = [];
  for (let i = 0; i < faces.length; i += 3) {
    paths.push('<polygon points="' + faces.slice(i, i + 3).map(index => projected[index].join(',')).join(' ') + '"/>');
  }
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 220"><g fill="none" stroke="black">'
    + paths.join('') + '</g></svg>';
}
