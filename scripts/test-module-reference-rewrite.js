// メモリ内の変異を元のテストへ接続し、相対参照を元のファイル位置へ解決する。
export function rewriteRelativeModuleReferences(source, baseUrl, targetUrl, replacementUrl) {
  return source.replace(/(from\s+|import\s*\(\s*|import\s+)(['"])(\.[^'"]+)\2/gu,
    (_, prefix, quote, specifier) => {
      const resolved = new URL(specifier, baseUrl).href;
      return prefix + JSON.stringify(resolved === targetUrl && replacementUrl ? replacementUrl : resolved);
    });
}
