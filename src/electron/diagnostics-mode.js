export async function runDiagnosticsMode({ argv, logDirectory, collect, shell, app, reveal = true }) {
  if (!argv.includes('--collect-diagnostics')) return false;
  const archivePath = await collect({ logDirectory });
  if (reveal) shell.showItemInFolder(archivePath);
  app.exit(0);
  return true;
}
