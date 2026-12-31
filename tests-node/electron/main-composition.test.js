import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

test('Main composition injects the GPU selector, release installer, and KoboldCpp process application into trusted project IPC', async () => {
  const sourcePath = fileURLToPath(new URL('../../src/electron/main.js', import.meta.url));
  const source = await readFile(sourcePath, 'utf8');
  const registration = source.slice(source.indexOf('disposeProjectIpc = registerProjectIpc('), source.indexOf('\n  });', source.indexOf('disposeProjectIpc = registerProjectIpc(')));
  assert.ok(registration.includes('koboldcppBuildSelectionApplication,'), 'IPC registration must receive the composed build selector');
  assert.ok(registration.includes('koboldcppReleaseApplication,'), 'IPC registration must receive the composed release installer');
  assert.ok(registration.includes('koboldcppProcessApplication,'), 'IPC registration must receive the composed process lifecycle');
  assert.ok(registration.includes('openLogDirectory,'), 'IPC registration must receive the OS folder opener bound to the active log directory');
  assert.ok(registration.includes('getMainWindow:'), 'the registration block must be the Main composition call');
});

test('Main composition shares the Node Path Adapter with filesystem, model, and process adapters', async () => {
  const sourcePath = fileURLToPath(new URL('../../src/electron/main.js', import.meta.url));
  const source = await readFile(sourcePath, 'utf8');
  const start = source.indexOf('async function start()');
  const fileSystemCreation = source.indexOf('const fileSystem = createNodeFileSystemAdapter({', start);
  const injectedPath = source.indexOf('pathApi: paths.pathApi,', fileSystemCreation);
  const modelFileSystemCreation = source.indexOf('const modelFileSystemAdapter = createModelFileSystemAdapter({', fileSystemCreation);
  const modelInjectedPath = source.indexOf('pathApi: paths.pathApi', modelFileSystemCreation);
  const mcpProcessCreation = source.indexOf('createMcpStdioProcessPort({', fileSystemCreation);
  const mcpInjectedPath = source.indexOf('pathApi: paths.pathApi', mcpProcessCreation);
  const koboldDownloadCreation = source.indexOf('createResumableKoboldCppDownload({', fileSystemCreation);
  const koboldInjectedPath = source.indexOf('pathApi: paths.pathApi', koboldDownloadCreation);
  const mcpVaultCreation = source.indexOf('createMcpCredentialVault({', fileSystemCreation);
  const mcpVaultPath = source.indexOf('pathApi: nodePaths', mcpVaultCreation);
  const openApiVaultCreation = source.indexOf('createOpenApiCredentialVault({', fileSystemCreation);
  const openApiVaultPath = source.indexOf('pathApi: nodePaths', openApiVaultCreation);
  const pathComposition = source.indexOf('const paths = createNodePathAdapter();');

  assert.ok(pathComposition >= 0 && pathComposition < start && pathComposition < fileSystemCreation,
    'Node Path Adapter must be composed at Main composition scope and before the filesystem adapter');
  assert.ok(injectedPath > fileSystemCreation,
    'the shared filesystem adapter must receive the composed Node path API');
  assert.ok(modelFileSystemCreation > fileSystemCreation && modelInjectedPath > modelFileSystemCreation,
    'the model inventory adapter must receive that same Node path API');
  assert.ok(mcpProcessCreation > fileSystemCreation && mcpInjectedPath > mcpProcessCreation,
    'the MCP process adapter must receive that same Node path API');
  assert.ok(koboldDownloadCreation > fileSystemCreation && koboldInjectedPath > koboldDownloadCreation,
    'the KoboldCpp download adapter must receive that same Node path API');
  assert.ok(mcpVaultCreation > fileSystemCreation && mcpVaultPath > mcpVaultCreation,
    'the MCP credential vault must receive that same Node path API');
  assert.ok(openApiVaultCreation > fileSystemCreation && openApiVaultPath > openApiVaultCreation,
    'the OpenAPI credential vault must receive that same Node path API');
  assert.match(source, /createLmStudioSdkTokenizerAdapter\(\{ pathApi: nodePaths \}\)/u,
    'the Electron LM Studio tokenizer must receive that same Node path API');
});

test('Main path composition also supplies the shared adapter to diagnostic logging', async () => {
  const sourcePath = fileURLToPath(new URL('../../src/electron/main.js', import.meta.url));
  const source = await readFile(sourcePath, 'utf8');
  assert.equal(/from 'node:path'/u.test(source), false,
    'Electron Main must not bypass the shared path adapter');
  assert.match(source, /createDiagnosticLogger\(\{ logDirectory, pathApi: nodePaths \}\)/u,
    'the startup and workflow logger must use the Main composition path API');
  assert.match(source, /createLogDirectoryOpener\(\{[\s\S]{0,100}pathApi: nodePaths/u,
    'the OS log-folder opener must validate with the Main composition path API');
});
