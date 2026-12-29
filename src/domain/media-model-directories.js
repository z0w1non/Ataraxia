// 保存先の登録だけを検証する。ファイルやディレクトリは操作しない。
export function isValidMediaModelDirectories(value) {
  return Array.isArray(value) && value.length <= 7 && value.every(item => typeof item === 'string'
    && item.length <= 1024 && !/[\x00-\x1f]/u.test(item)
    && /^(?:[A-Za-z]:[\\/]|\\\\[^\\]+\\[^\\]+|\/)/u.test(item)
    && !item.split(/[\\/]/u).some(part => part === '.' || part === '..'))
    && new Set(value.map(item => item.replaceAll('\\', '/').replace(/\/+$/u, '').toLowerCase())).size === value.length;
}
