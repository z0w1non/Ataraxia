$ErrorActionPreference = 'Stop'
$output = 'C:\AtaraxiaOutput'
$work = 'C:\AtaraxiaWork'
$code = 1
try {
  Set-Content -Encoding ASCII "$output\progress.txt" 'source'
  New-Item -ItemType Directory -Path $work | Out-Null
  & robocopy.exe 'C:\AtaraxiaInput\repository' $work /E /XJ /R:1 /W:1 /NFL /NDL /NJH /NJS /NP | Out-Null
  if ($LASTEXITCODE -ge 8) { throw 'ソースのコピーに失敗しました。' }
  Set-Content -Encoding ASCII "$output\progress.txt" 'dependencies'
  & robocopy.exe 'C:\AtaraxiaDependencies' "$work\node_modules" /E /XJ /XD .cache /R:1 /W:1 /NFL /NDL /NJH /NJS /NP | Out-Null
  if ($LASTEXITCODE -ge 8) { throw '依存物のコピーに失敗しました。' }
  Set-Content -Encoding ASCII "$output\progress.txt" 'git'
  $env:PATH = "C:\AtaraxiaInput;$env:PATH"
  $env:ATARAXIA_GUI_SANDBOX_GUEST = '1'
  $env:ATARAXIA_GUI_SANDBOX_DISPATCHED = '1'
  $env:ATARAXIA_GUI_SANDBOX_PROGRESS_FILE = "$output\test-progress.json"
  $env:GIT_CONFIG_NOSYSTEM = '1'
  $env:GIT_CONFIG_GLOBAL = 'NUL'
  Set-Location $work
  if (Test-Path 'C:\AtaraxiaGit\cmd\git.exe') {
    $env:PATH = "C:\AtaraxiaGit\cmd;$env:PATH"
    & git.exe init --quiet
    if ($LASTEXITCODE -ne 0) { throw 'Git作業領域の初期化に失敗しました。' }
    & git.exe add --all
    if ($LASTEXITCODE -ne 0) { throw 'Git作業領域の登録に失敗しました。' }
    & git.exe -c user.name=AtaraxiaSandbox -c user.email=sandbox@example.invalid commit --quiet -m snapshot
    if ($LASTEXITCODE -ne 0) { throw 'Git作業領域の確定に失敗しました。' }
  }
  $request = Get-Content 'C:\AtaraxiaInput\request.json' -Raw | ConvertFrom-Json
  $node = 'C:\AtaraxiaInput\node.exe'
  if ($request.name -in @('smoke:electron', 'smoke:packaged-electron', 'test:ui', 'test:ui:changed', 'smoke:electron:hidden')) {
    & $node 'scripts/build-react-runtime.js'
    if ($LASTEXITCODE -ne 0) { throw 'React描画資産の生成に失敗しました。' }
  }
  if ($request.name -eq 'smoke:packaged-electron') {
    # ネットワークを無効にしたSandboxでは同じバージョンの配置済みランタイムを使う。
    $version = (Get-Content "$work\node_modules\electron\package.json" -Raw | ConvertFrom-Json).version
    if ($version -notmatch '^\d+\.\d+\.\d+(?:-[\w.-]+)?$') { throw 'Electronのバージョンが不正です。' }
    $runtime = (Resolve-Path "$work\node_modules\electron\dist").Path
    $zipDirectory = "$work\electron-zip"
    New-Item -ItemType Directory -Path $zipDirectory | Out-Null
    Add-Type -AssemblyName System.IO.Compression
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    $archive = [IO.Compression.ZipFile]::Open("$zipDirectory\electron-v$version-win32-x64.zip", [IO.Compression.ZipArchiveMode]::Create)
    try {
      Get-ChildItem -LiteralPath $runtime -File -Recurse | Where-Object { $_.Name -ne 'debug.log' } | ForEach-Object {
        $relative = $_.FullName.Substring($runtime.Length + 1).Replace('\', '/')
        [IO.Compression.ZipFileExtensions]::CreateEntryFromFile($archive, $_.FullName, $relative, [IO.Compression.CompressionLevel]::Fastest) | Out-Null
      }
    } finally { $archive.Dispose() }
    $env:ATARAXIA_ELECTRON_ZIP_DIRECTORY = $zipDirectory
    Copy-Item -LiteralPath $node -Destination "$work\node.exe"
    Copy-Item -LiteralPath 'C:\AtaraxiaInput\vcruntime140.dll' -Destination "$work\vcruntime140.dll"
    $node = "$work\node.exe"
  }
  $arguments = @($request.arguments | ForEach-Object { [string]$_ })
  $env:npm_lifecycle_event = [string]$request.name
  Set-Content -Encoding ASCII "$output\progress.txt" 'testing'
  $ErrorActionPreference = 'Continue'
  & $node @arguments *> "$output\test.log"
  $code = $LASTEXITCODE
  $ErrorActionPreference = 'Stop'
  try {
    & 'C:\AtaraxiaInput\node.exe' 'scripts/export-gui-sandbox-performance.js' 2>$null
  } catch { }
} catch {
  $_ | Out-String | Add-Content -Encoding UTF8 "$output\test.log"
}
@{ exit_code = $code } | ConvertTo-Json -Compress | Set-Content -Encoding UTF8 "$output\result.tmp"
Move-Item "$output\result.tmp" "$output\result.json"
