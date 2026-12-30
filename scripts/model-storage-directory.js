import { readFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { resolveNodeUserDataRoot } from '../src/platform/node-user-data-path.js';
import { resolveModelsDirectory } from '../src/platform/models-directory.js';

export function readModelStorageDirectory({ configPath, readFile = readFileSync, userDataRoot } = {}) {
  userDataRoot ??= resolveNodeUserDataRoot({
    platform: process.platform, env: process.env, homeDirectory: os.homedir(),
  });
  let config = {};
  try {
    config = JSON.parse(readFile(configPath ?? path.join(userDataRoot, 'config.json'), 'utf8').replace(/^\uFEFF/u, ''));
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
  const directory = resolveModelsDirectory({
    configuredDirectory: config.model_storage_directory ?? '',
    defaultDirectory: path.join(userDataRoot, 'models'),
  });
  if (!directory) throw new Error('モデルの取得先には絶対パスを設定してください。');
  return directory;
}
