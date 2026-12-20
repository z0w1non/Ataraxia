import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { realpath } from 'node:fs/promises';
import { defaultModelCatalog, setupDefaultModels } from '../src/application/default-model-setup.js';
import { createDefaultModelDownloadPort } from '../src/platform/default-model-download.js';
import { resolveUserDataRoot } from '../src/platform/user-data-path.js';

const args = process.argv.slice(2);
const repository = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
async function resolveExistingAncestor(directory) {
  try { return await realpath(directory); }
  catch (error) {
    if (error.code !== 'ENOENT' || path.dirname(directory) === directory) throw error;
    return path.join(await resolveExistingAncestor(path.dirname(directory)), path.basename(directory));
  }
}
try {
  let directory;
  let download = false;
  let resumeFile;
  for (let index = 0; index < args.length; index++) {
    if (args[index] === '--download' && !download) download = true;
    else if (args[index] === '--resume-file' && !resumeFile && args[index + 1] && !args[index + 1].startsWith('--')) {
      resumeFile = args[++index];
      if (!path.isAbsolute(resumeFile)) throw new Error('再開ファイルには絶対パスを指定してください。');
    }
    else if (args[index] === '--directory' && !directory && args[index + 1] && !args[index + 1].startsWith('--')) {
      directory = args[++index];
      if (!path.isAbsolute(directory)) throw new Error('保存先には絶対パスを指定してください。');
    } else throw new Error('引数は --download と --directory <絶対パス> を指定してください。');
  }
  if (!directory && process.platform === 'win32') {
    directory = path.join(resolveUserDataRoot({ platform: process.platform, localAppData: process.env.LOCALAPPDATA }), 'models');
  }
  if (!directory) throw new Error('--directory でモデル保存先を指定してください。');
  if (resumeFile && !download) throw new Error('--resume-file には --download が必要です。');
  const relative = path.relative(await realpath(repository), await resolveExistingAncestor(directory));
  if (!relative || (!relative.startsWith('..' + path.sep) && relative !== '..' && !path.isAbsolute(relative))) {
    throw new Error('モデルはソースツリーの外に保存してください。');
  }
  if (!download) {
    console.log('取得先 ' + directory);
    for (const model of defaultModelCatalog) console.log(`${model.file}  ${model.approximateSize}  ${model.license}`);
    console.log('取得する場合は --download を指定してください。');
  } else {
    const controller = new AbortController();
    const cancel = () => controller.abort();
    process.once('SIGINT', cancel);
    try {
      const install = createDefaultModelDownloadPort();
      await setupDefaultModels({ install: async (model) => {
        const status = await install(model, directory, { signal: controller.signal,
          ...(model.kind === 'main' && resumeFile ? { resumeFile } : {}) });
        console.log(`${model.file}: ${status}`);
        return { file: model.file, status };
      } });
    } finally { process.removeListener('SIGINT', cancel); }
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
