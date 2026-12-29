import { readFile } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { createComfyLipSyncWorkflow } from '../src/domain/comfy-lip-sync-workflow.js';

// 取得済み ComfyUI の Python 定義を構文解析する。GPU とモデルは起動しない。
if (process.platform !== 'win32' || process.argv.length !== 3 || process.argv[2] !== '--inspect-installed-comfy') {
  throw new Error('明示実行が必要です。');
}
const root = path.resolve('runtime/managed-media-evaluation-assets');
const pointer = JSON.parse(await readFile(path.join(root, 'active-comfyui-nvidia.json'), 'utf8'));
if (pointer.owner !== 'ataraxia-managed-assets-v1' || pointer.id !== 'comfyui-nvidia'
    || !/^[a-f0-9]{64}$/u.test(pointer.sha256) || typeof pointer.directory !== 'string'
    || !new RegExp('^version-' + pointer.sha256 + '-[a-f0-9-]{36}$', 'u').test(pointer.directory)) {
  throw new Error('管理資産の参照が無効です。');
}
const portable = path.join(root, pointer.directory, 'ComfyUI_windows_portable');
const graph = createComfyLipSyncWorkflow({ prompt: 'synthetic', negative: '', width: 512, height: 320,
  frames: 17, steps: 8, seed: 1, cfg: 1 }, {
  checkpoint: 'a'.repeat(64) + '.safetensors', textEncoder: 'b'.repeat(64) + '.safetensors',
  prefix: 'ataraxia-12345678-1234-4234-8234-123456789abc',
  imageName: 'ataraxia-input-12345678-1234-4234-8234-123456789abc.png',
  audioName: 'ataraxia-input-12345678-1234-4234-8234-123456789abc.wav'
});
const inspect = `
import ast, json, os, pathlib, sys
root = pathlib.Path(os.environ['ATARAXIA_COMFY_SCHEMA_ROOT'])
graph = json.load(sys.stdin)
used = {node['class_type'] for node in graph.values()}
schemas = {}
for file in [root / 'nodes_lt.py', root / 'nodes_lt_audio.py', root / 'nodes_mask.py']:
    tree = ast.parse(file.read_text(encoding='utf-8'))
    for cls in (n for n in tree.body if isinstance(n, ast.ClassDef)):
        for call in ast.walk(cls):
            if not isinstance(call, ast.Call): continue
            for kw in call.keywords:
                if kw.arg != 'node_id' or not isinstance(kw.value, ast.Constant) or kw.value.value not in used: continue
                inputs = {}
                for item in ast.walk(call):
                    if isinstance(item, ast.Call) and isinstance(item.func, ast.Attribute) and item.func.attr == 'Input':
                        if not isinstance(item.func.value, ast.Attribute): continue
                        names = [item.args[0].value] if item.args and isinstance(item.args[0], ast.Constant) else []
                        names.extend(k.value.value for k in item.keywords if k.arg == 'id' and isinstance(k.value, ast.Constant))
                        for name in names: inputs[name] = item.func.value.attr.lower()
                outputs = []
                for key in call.keywords:
                    if key.arg == 'outputs' and isinstance(key.value, ast.List):
                        for output in key.value.elts:
                            if not (isinstance(output, ast.Call) and isinstance(output.func, ast.Attribute)
                                    and output.func.attr == 'Output' and isinstance(output.func.value, ast.Attribute)):
                                raise SystemExit('Unrecognized output schema: ' + kw.value.value)
                            outputs.append(output.func.value.attr.lower())
                schemas[kw.value.value] = (inputs, outputs)
checked = 0
required = {'LTXAVTextEncoderLoader', 'LTXVConditioning', 'EmptyLTXVLatentVideo', 'LTXVImgToVideoInplace',
            'LTXVAudioVAELoader', 'LTXVAudioVAEEncode', 'SolidMask', 'LTXVConcatAVLatent', 'LTXVSeparateAVLatent'}
seen = set()
for node in graph.values():
    name = node['class_type']
    if name.startswith(('LTX', 'EmptyLTX')) or name == 'SolidMask':
        seen.add(name)
        if name not in schemas: raise SystemExit('Missing schema: ' + name)
        inputs, outputs = schemas[name]
        unknown = set(node['inputs']) - set(inputs)
        if unknown: raise SystemExit('Unknown inputs: ' + name + ' ' + str(unknown))
        missing = set(inputs) - set(node['inputs'])
        if missing: raise SystemExit('Missing inputs: ' + name + ' ' + str(missing))
        checked += 1
if required - seen: raise SystemExit('Missing graph nodes: ' + str(required - seen))
links = 0
for node in graph.values():
    for input_name, value in node['inputs'].items():
        if not isinstance(value, list): continue
        if len(value) != 2 or value[0] not in graph or type(value[1]) is not int or value[1] < 0:
            raise SystemExit('Invalid connection: ' + str(value))
        source = graph[value[0]]['class_type']
        target = node['class_type']
        if source not in schemas or target not in schemas: continue
        inputs, _ = schemas[target]
        _, outputs = schemas[source]
        if value[1] >= len(outputs) or outputs[value[1]] != inputs.get(input_name):
            raise SystemExit('Connection type mismatch: ' + source + ' -> ' + target + '.' + input_name)
        links += 1
print(json.dumps({'result': 'pass', 'checked': checked, 'typed_links': links, 'scope': 'static schemas only'}))
`;
const result = spawnSync(path.join(portable, 'python_embeded', 'python.exe'), ['-I', '-S', '-c', inspect], {
  input: JSON.stringify(graph), encoding: 'utf8', timeout: 30000, windowsHide: true,
  env: { ...process.env, ATARAXIA_COMFY_SCHEMA_ROOT: path.join(portable, 'ComfyUI', 'comfy_extras') }
});
if (result.error || result.status !== 0) throw result.error ?? new Error(result.stderr || '静的照合に失敗しました。');
process.stdout.write(result.stdout);
