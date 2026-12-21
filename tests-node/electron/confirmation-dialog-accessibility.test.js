import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

test('MCP/OAuth/OpenAPI確認dialogの説明文がdialogのアクセシブルな説明へ接続される', async () => {
  const html = await readFile(path.join(repositoryRoot, 'src', 'electron', 'index.html'), 'utf8');
  const main = await readFile(path.join(repositoryRoot, 'src', 'electron', 'main.js'), 'utf8');
  const mcpTools = await readFile(path.join(repositoryRoot, 'src', 'electron', 'gui-smoke-mcp-tools.js'), 'utf8');
  const openapiSmoke = await readFile(path.join(repositoryRoot, 'src', 'electron', 'gui-smoke-openapi.js'), 'utf8');
  assert.match(html, /<dialog id="mcp-tool-confirmation-dialog"[^>]*aria-describedby="mcp-tool-confirmation-summary mcp-tool-confirmation-arguments-label"/u);
  assert.match(html, /id="mcp-tool-confirmation-arguments-label"[\s\S]*?aria-labelledby="mcp-tool-confirmation-arguments-label"/u);
  assert.match(html, /<dialog id="mcp-oauth-disconnect-dialog"[^>]*aria-describedby="mcp-oauth-disconnect-description mcp-oauth-disconnect-status"/u);
  assert.match(html, /id="mcp-oauth-disconnect-description"/u);
  assert.match(html, /<dialog id="openapi-credential-delete-dialog"[^>]*aria-describedby="openapi-credential-delete-description openapi-credential-delete-status"/u);
  assert.match(html, /id="openapi-credential-delete-description"/u);
  assert.match(mcpTools, /dialog\.getAttribute\('aria-describedby'\) === 'mcp-tool-confirmation-summary mcp-tool-confirmation-arguments-label'/u);
  assert.match(main, /dialog\.getAttribute\('aria-describedby'\) === 'mcp-oauth-disconnect-description mcp-oauth-disconnect-status'/u);
  assert.match(openapiSmoke, /deleteDialog\.getAttribute\('aria-describedby'\)[\s\S]{0,120}\.split\(\/\\s\+\/u\)[\s\S]{0,80}\.includes\('openapi-credential-delete-description'\)/u,
    'OpenAPI確認dialogの動的status IDを許容しつつ説明文IDの接続を確認してください');
});

test('すべての静的dialogは同じdialog内の見出しで名前付けされ、説明参照先が解決する', async () => {
  const html = await readFile(path.join(repositoryRoot, 'src', 'electron', 'index.html'), 'utf8');
  const dialogs = [...html.matchAll(/<dialog\b([^>]*)>([\s\S]*?)<\/dialog>/gu)];
  assert.equal(dialogs.length, 50, '静的dialog全件を対象にしてください');
  for (const [, openingTag, content] of dialogs) {
    const id = openingTag.match(/\bid="([^"]+)"/u)?.[1] ?? '(IDなし)';
    const labelledBy = openingTag.match(/\baria-labelledby="([^"]+)"/u)?.[1]?.trim().split(/\s+/u) ?? [];
    assert.ok(labelledBy.length > 0, `${id}にアクセシブルなdialog名を付けてください`);
    for (const target of labelledBy) {
      assert.match(content, new RegExp(`<h[1-6]\\b[^>]*\\bid="${target}"`, 'u'),
        `${id}のaria-labelledby=${target}は同じdialog内の見出しを参照してください`);
    }
    const describedBy = openingTag.match(/\baria-describedby="([^"]+)"/u)?.[1]?.trim().split(/\s+/u) ?? [];
    for (const target of describedBy) {
      assert.match(content, new RegExp(`\\bid="${target}"`, 'u'),
        `${id}のaria-describedby=${target}は同じdialog内に実在する説明を参照してください`);
    }
  }
});

test('静的画面の名前・説明・操作対象のID参照は一意に解決する', async () => {
  const html = await readFile(path.join(repositoryRoot, 'src', 'electron', 'index.html'), 'utf8');
  const tags = [...html.matchAll(/<[A-Za-z][^>]*>/gu)].map((match) => match[0]);
  const ids = new Map();
  for (const tag of tags) {
    const id = tag.match(/\sid="([^"]+)"/u)?.[1];
    if (id) ids.set(id, (ids.get(id) ?? 0) + 1);
  }
  assert.ok(ids.size > 0);
  for (const [id, count] of ids) assert.equal(count, 1, `${id}のIDは一意にしてください`);
  for (const tag of tags) {
    for (const attribute of ['aria-labelledby', 'aria-describedby', 'aria-controls']) {
      const references = tag.match(new RegExp(`\\s${attribute}="([^"]+)"`, 'u'))?.[1];
      if (!references) continue;
      for (const id of references.trim().split(/\s+/u)) {
        assert.equal(ids.get(id), 1, `${attribute}の参照先${id}を確認してください`);
      }
    }
  }
});
