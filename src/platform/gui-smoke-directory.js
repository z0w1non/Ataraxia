import { lstatSync, readFileSync, realpathSync } from 'node:fs';
import path from 'node:path';

// 短縮名は外側の所有領域が確認できる場合だけ使用する。
export function isOwnedCompactSmokeTemporaryRoot(temporaryRoot) {
  try {
    const root = path.resolve(temporaryRoot);
    const parent = path.dirname(root);
    const match = /^o-([0-9a-f]{32})$/u.exec(path.basename(parent));
    const rootInfo = lstatSync(root);
    const parentInfo = lstatSync(parent);
    const marker = path.join(parent, '.owner');
    const markerInfo = lstatSync(marker);
    return Boolean(match && path.basename(root) === 't' && realpathSync(root) === root
      && rootInfo.isDirectory() && !rootInfo.isSymbolicLink() && parentInfo.isDirectory() && !parentInfo.isSymbolicLink()
      && markerInfo.isFile() && !markerInfo.isSymbolicLink() && readFileSync(marker, 'utf8') === match[1]);
  } catch { return false; }
}

export function getGuiSmokeDirectoryName(id, { compact = false, ownedTemporaryRoot = false } = {}) {
  if (typeof id !== 'string' || !/^[0-9a-f]{32}$/u.test(id)) throw new TypeError('GUI smoke ID is invalid.');
  return compact ? (ownedTemporaryRoot ? 'g' : `g-${id}`) : `ataraxia-electron-smoke-${id}`;
}
