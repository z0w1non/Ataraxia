import { crc32, deflateSync } from 'node:zlib';
import { validateGeneratedPng } from '../src/platform/validate-generated-png.js';

// 比較専用の合成素材。外部ファイルや任意コードは読み込まない。
export function evaluateMediaFormats() {
  const vertices = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [0, 0, 1]];
  const faces = [[1, 3, 2], [1, 2, 4], [2, 3, 4], [3, 1, 4]];
  const obj = vertices.map(v => 'v ' + v.join(' ')).concat(faces.map(f => 'f ' + f.join(' '))).join('\n');
  const parsed = obj.split('\n').reduce((out, line) => {
    const [type, ...values] = line.split(' '); const numbers = values.map(Number);
    if (numbers.length !== 3 || numbers.some(n => !Number.isFinite(n))) throw new Error('Invalid mesh.');
    if (type === 'v') out.vertices.push(numbers);
    else if (type === 'f' && numbers.every(n => Number.isInteger(n) && n >= 1 && n <= out.vertices.length)) out.faces.push(numbers);
    else throw new Error('Invalid mesh.');
    return out;
  }, { vertices: [], faces: [] });
  const project = mesh => '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">'
    + mesh.faces.map(face => '<polygon points="' + face.map(i => {
      const [x, y, z] = mesh.vertices[i - 1]; return (20 + 50 * x + 15 * z) + ',' + (75 - 50 * y - 15 * z);
    }).join(' ') + '" fill="none" stroke="black"/>').join('') + '</svg>';
  const preview = project(parsed);
  const edges = new Map();
  for (const face of parsed.faces) for (let i = 0; i < 3; i++) {
    const edge = [face[i], face[(i + 1) % 3]].sort((a, b) => a - b).join(':');
    edges.set(edge, (edges.get(edge) ?? 0) + 1);
  }
  const stl = 'solid sample\n' + faces.map(f => 'facet normal 0 0 0\nouter loop\n'
    + f.map(i => 'vertex ' + vertices[i - 1].join(' ')).join('\n') + '\nendloop\nendfacet').join('\n') + '\nendsolid sample';
  const stlVertices = [...stl.matchAll(/^vertex (\d+) (\d+) (\d+)$/gmu)].map(m => m.slice(1).map(Number));
  const positions = Buffer.alloc(48); vertices.flat().forEach((n, i) => positions.writeFloatLE(n, i * 4));
  const indices = Buffer.alloc(24); faces.flat().forEach((n, i) => indices.writeUInt16LE(n - 1, i * 2));
  const times = Buffer.alloc(8); times.writeFloatLE(1, 4);
  const motion = Buffer.alloc(24); motion.writeFloatLE(1, 12);
  const binary = Buffer.concat([positions, indices, times, motion]);
  const gltf = { asset: { version: '2.0' }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0 }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0 }, indices: 1, material: 0 }] }],
    materials: [{ pbrMetallicRoughness: { baseColorFactor: [0.2, 0.4, 0.8, 1], metallicFactor: 0 } }],
    buffers: [{ byteLength: binary.length, uri: 'data:application/octet-stream;base64,' + binary.toString('base64') }],
    bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: 48 }, { buffer: 0, byteOffset: 48, byteLength: 24 },
      { buffer: 0, byteOffset: 72, byteLength: 8 }, { buffer: 0, byteOffset: 80, byteLength: 24 }],
    accessors: [{ bufferView: 0, componentType: 5126, count: 4, type: 'VEC3', min: [0, 0, 0], max: [1, 1, 1] },
      { bufferView: 1, componentType: 5123, count: 12, type: 'SCALAR' },
      { bufferView: 2, componentType: 5126, count: 2, type: 'SCALAR', min: [0], max: [1] },
      { bufferView: 3, componentType: 5126, count: 2, type: 'VEC3' }],
    animations: [{ samplers: [{ input: 2, output: 3 }], channels: [{ sampler: 0, target: { node: 0, path: 'translation' } }] }] };
  const restored = JSON.parse(JSON.stringify(gltf));
  const decoded = Buffer.from(restored.buffers[0].uri.split(',')[1], 'base64');
  const viewsValid = restored.bufferViews.every(v => v.byteOffset + v.byteLength <= decoded.length);
  const chunk = (type, bytes) => {
    const out = Buffer.alloc(bytes.length + 12); out.writeUInt32BE(bytes.length); out.write(type, 4, 'ascii'); bytes.copy(out, 8);
    out.writeUInt32BE(crc32(out.subarray(4, 8 + bytes.length)), 8 + bytes.length); return out;
  };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(1); ihdr.writeUInt32BE(1, 4); ihdr[8] = 8; ihdr[9] = 2;
  const png = Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(Buffer.from([0, 20, 80, 180]))), chunk('IEND', Buffer.alloc(0))]);
  const texture = validateGeneratedPng(png);
  const meshValid = parsed.vertices.length === 4 && parsed.faces.length === 4 && preview.includes('<polygon');
  const gltfValid = viewsValid && decoded.length === restored.buffers[0].byteLength;
  const result = (kind, format, valid, previewMethod, decision) => ({ kind, format, valid, preview: previewMethod, decision });
  return [
    result('3Dモデル', 'OBJ', meshValid, '数値からの平面投影', '保留。形状と面を検査。専用の立体表示が必要'),
    result('テクスチャ', 'PNG', texture.width === 1 && texture.height === 1, '既存画像表示', '既存画像経路を再利用候補とする'),
    result('マテリアル', 'glTF 2.0', gltfValid && restored.materials.length === 1, '材質値の表示', '保留。照明付き表示と材質編集が必要'),
    result('モーション', 'glTF 2.0', gltfValid && restored.animations[0].samplers.length === 1, '時刻と移動値の検査', '保留。時間軸と再生表示が必要'),
    result('ベクター画像', 'SVG', /^<svg[\s\S]*<\/svg>$/u.test(preview), '数値から生成した図形', '保留。外部参照とスクリプトを拒否する読込が必要'),
    result('アニメーション', 'glTF 2.0', gltfValid && restored.animations[0].channels.length === 1, 'キーフレームの検査', '保留。立体表示と再生が必要'),
    result('ゲーム素材', 'glTF 2.0', gltfValid && restored.meshes.length === 1 && restored.materials.length === 1, '形状の平面投影', '保留。エンジン別の入出力確認が必要'),
    result('3Dプリント', 'STL', stlVertices.length === 12 && [...edges.values()].every(n => n === 2),
      '閉じた面の平面投影', '保留。寸法単位、面の向き、印刷検査が必要')
  ];
}
