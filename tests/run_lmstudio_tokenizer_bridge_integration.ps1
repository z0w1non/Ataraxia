[CmdletBinding()]
param()

Set-StrictMode -Version Latest
$ErrorActionPreference='Stop'
$projectRoot=Split-Path -Parent $PSScriptRoot
. (Join-Path $projectRoot 'scripts/LmStudioTokenizer.ps1')

$ownerId=[guid]::NewGuid().ToString('D')
$root=Join-Path ([IO.Path]::GetTempPath()) ('ataraxia-lmstudio-tokenizer-'+$ownerId.Replace('-',''))
$sdkRoot=Join-Path $root 'node_modules'
$packageRoot=Join-Path $sdkRoot '@lmstudio/sdk'
$null=New-Item -ItemType Directory -Path $packageRoot -Force
[IO.File]::WriteAllText((Join-Path $root '.ataraxia-test-owner'),$ownerId,[Text.UTF8Encoding]::new($false))
[IO.File]::WriteAllText((Join-Path $packageRoot 'package.json'),'{"name":"@lmstudio/sdk","version":"test","main":"index.cjs"}',[Text.UTF8Encoding]::new($false))
$fakeSdk=@'
const fs = require("node:fs");
const path = require("node:path");
const root = process.env.ATARAXIA_LMSTUDIO_SDK_ROOT;
const logPath = path.join(root, "bridge-events.jsonl");
function record(event, data = {}) { fs.appendFileSync(logPath, `${JSON.stringify({ event, ...data })}\n`); }
class Chat {
  static from(messages) { record("chat_from", { messages }); return { messages }; }
}
class LMStudioClient {
  constructor({ baseUrl }) {
    this.baseUrl = baseUrl;
    record("client_created", { base_url: baseUrl });
    this.llm = { listLoaded: async () => [{ identifier: "publisher/model" }], model: async (modelId) => {
      record("loaded_models_checked", { model_id: modelId });
      record("model_selected", { model_id: modelId });
      return {
        applyPromptTemplate: async (chat) => {
          record("template_applied", { model_id: modelId });
          return `template<${modelId}>\n${chat.messages.map((item) => `${item.role}:${item.content}`).join("\n")}`;
        },
        countTokens: async (text) => {
          record("tokens_counted", { text });
          return text.length;
        },
      };
    } };
  }
  async [Symbol.asyncDispose]() { record("client_disposed"); }
}
module.exports = { Chat, LMStudioClient };
'@
[IO.File]::WriteAllText((Join-Path $packageRoot 'index.cjs'),$fakeSdk,[Text.UTF8Encoding]::new($false))

$previousSdkRoot=$env:ATARAXIA_LMSTUDIO_SDK_ROOT
$runtime=$null
try{
    $env:ATARAXIA_LMSTUDIO_SDK_ROOT=$sdkRoot
    $runtime=New-AtaraxiaLmStudioTokenizerRuntime
    $config=[pscustomobject]@{api_server='http://127.0.0.1:1234';model_id='publisher/model'}
    $messages=@([pscustomobject]@{role='system';content='System'},[pscustomobject]@{role='user';content='Question'})
    $capturedRequest=[pscustomobject]@{value=$null};$observeRequest={param($Protocol,$Endpoint,$Request)$capturedRequest.value=[pscustomobject]@{protocol=$Protocol;endpoint=$Endpoint;request=$Request}}.GetNewClosure()
    $chatCount=& $runtime.count_tokens $config $messages $observeRequest
    $textCount=& $runtime.count_tokens $config 'Direct text'
    & $runtime.dispose
    $events=@([IO.File]::ReadAllLines((Join-Path $sdkRoot 'bridge-events.jsonl'))|ForEach-Object{ConvertFrom-Json -InputObject $_})
    $expectedTemplate="template<publisher/model>`nsystem:System`nuser:Question"
    if($chatCount -ne $expectedTemplate.Length -or $textCount -ne 'Direct text'.Length){throw 'Tokenizer bridge returned a count inconsistent with the fake SDK tokenizer.'}
    if(@($events|Where-Object event -eq 'client_created').Count -ne 1 -or @($events|Where-Object event -eq 'loaded_models_checked').Count -eq 0 -or @($events|Where-Object event -eq 'model_selected').Count -ne 1 -or @($events|Where-Object event -eq 'template_applied').Count -ne 1 -or @($events|Where-Object event -eq 'tokens_counted').Count -ne 2 -or @($events|Where-Object event -eq 'client_disposed').Count -ne 1){throw 'Tokenizer bridge did not reuse and dispose the SDK client/model session as expected.'}
    if([string]$events[0].base_url -cne 'ws://127.0.0.1:1234' -or @($events|Where-Object event -eq 'tokens_counted'|Where-Object text -eq $expectedTemplate).Count -ne 1){throw 'Tokenizer bridge did not use the loopback endpoint or apply the prompt template before token counting.'}
    if($capturedRequest.value.protocol -cne 'lmstudio-sdk' -or $capturedRequest.value.endpoint -cne 'ws://127.0.0.1:1234' -or $capturedRequest.value.request.model_id -cne 'publisher/model' -or @($capturedRequest.value.request.value).Count -ne 2){throw 'Tokenizer inspection callback did not receive the exact LM Studio bridge request contract.'}
    Write-Output 'PASS: LM Studio SDK bridge applied the selected model template, counted text and chat inputs, reused one client/model, and disposed the process cleanly.'
}finally{
    if($null -ne $runtime){try{& $runtime.dispose}catch{}}
    if([string]::IsNullOrWhiteSpace($previousSdkRoot)){Remove-Item Env:ATARAXIA_LMSTUDIO_SDK_ROOT -ErrorAction SilentlyContinue}else{$env:ATARAXIA_LMSTUDIO_SDK_ROOT=$previousSdkRoot}
    $resolvedRoot=[IO.Path]::GetFullPath($root);$tempBase=[IO.Path]::GetFullPath([IO.Path]::GetTempPath()).TrimEnd([IO.Path]::DirectorySeparatorChar)+[IO.Path]::DirectorySeparatorChar;$ownerPath=Join-Path $resolvedRoot '.ataraxia-test-owner';$ownerMatches=[IO.File]::Exists($ownerPath) -and [IO.File]::ReadAllText($ownerPath) -ceq $ownerId;$hasReparsePoint=$false;if([IO.Directory]::Exists($resolvedRoot)){$hasReparsePoint=@(Get-ChildItem -LiteralPath $resolvedRoot -Force -Recurse|Where-Object{($_.Attributes -band [IO.FileAttributes]::ReparsePoint) -ne 0}).Count -gt 0};if($resolvedRoot.StartsWith($tempBase,[StringComparison]::OrdinalIgnoreCase) -and $resolvedRoot -match '^.*ataraxia-lmstudio-tokenizer-[0-9a-f]{32}$' -and $ownerMatches -and -not $hasReparsePoint){Remove-Item -LiteralPath $resolvedRoot -Recurse -Force}else{throw "LM Studio tokenizer integration fixture was retained because ownership checks failed: $resolvedRoot"}
}
