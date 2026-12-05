Set-StrictMode -Version Latest

function Invoke-AtaraxiaLocalAudioTranscription([string]$ApiServer,[object]$Media,[string]$Language='auto',[scriptblock]$SendTranscription) {
    if($null -eq $Media -or $Media.path -isnot [string] -or [string]::IsNullOrWhiteSpace([string]$Media.path) -or [string]$Media.path -match '[\x00-\x1F\x7F<>:"|?*]' -or [string]$Media.path -match '(^|[/\\])\.\.?([/\\]|$)' -or [IO.Path]::IsPathRooted([string]$Media.path) -or [string]$Media.path -match '^[A-Za-z]:'){throw 'Audio transcription requires one safe relative workspace media path.'}
    $extension=[IO.Path]::GetExtension([string]$Media.path).ToLowerInvariant();$expectedMime=switch($extension){'.wav'{'audio/wav'}'.mp3'{'audio/mpeg'}'.flac'{'audio/flac'}default{''}}
    if([string]::IsNullOrEmpty($expectedMime) -or [string]$Media.mime_type -cne $expectedMime){throw 'Audio transcription supports matching WAV, MP3, and FLAC workspace attachments only.'}
    if($Media.data_base64 -isnot [string] -or [long]$Media.byte_length -lt 1 -or [long]$Media.byte_length -gt 10485760){throw 'Audio transcription requires a non-empty audio file no larger than 10 MiB.'}
    try{$bytes=[Convert]::FromBase64String([string]$Media.data_base64)}catch{throw 'Selected audio attachment data is invalid.'}
    if($bytes.Length -ne [long]$Media.byte_length -or $bytes.Length -gt 10485760){throw 'Selected audio attachment length does not match its declared bounded size.'}
    $language=([string]$Language).Trim();if($language -cne 'auto' -and $language -notmatch '^[A-Za-z]{2,3}(?:-[A-Za-z0-9]{2,8})*$'){throw 'Audio transcription language must be auto or a language code.'}
    if($SendTranscription -isnot [scriptblock]){throw 'Audio transcription requires an injected local API adapter.'}
    $uri=New-AgentHttpUri $ApiServer '/v1/audio/transcriptions';if(-not $uri.IsLoopback){throw 'Audio transcription can only use a loopback model endpoint.'}
    $request=[pscustomobject][ordered]@{file_name=[IO.Path]::GetFileName([string]$Media.path);mime_type=$expectedMime;data_base64=[string]$Media.data_base64;language=$language;suppress_non_speech=$true}
    $response=& $SendTranscription $uri $request 120
    if($null -eq $response -or $null -eq $response.PSObject.Properties['text'] -or $response.text -isnot [string]){throw 'Local audio transcription returned an invalid response.'}
    $transcript=([string]$response.text).Trim();if([string]::IsNullOrWhiteSpace($transcript) -or $transcript.Length -gt 65536 -or $transcript -match '[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]'){throw 'Local audio transcription returned empty, oversized, or invalid text.'}
    return [pscustomobject][ordered]@{audio_path=[string]$Media.path;transcript=$transcript;language=$language;endpoint=$uri.AbsoluteUri}
}

function Insert-AtaraxiaGuiTranscriptionText([string]$Draft,[string]$Transcript,[int]$SelectionStart,[int]$SelectionLength=0) {
    if($null -eq $Draft -or $null -eq $Transcript -or [string]::IsNullOrWhiteSpace($Transcript) -or $Transcript.Length -gt 65536 -or $Transcript -match '[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]'){throw 'Transcription insertion requires bounded clean text.'}
    $start=[Math]::Max(0,[Math]::Min($SelectionStart,$Draft.Length));$length=[Math]::Max(0,[Math]::Min($SelectionLength,$Draft.Length-$start));$updated=$Draft.Substring(0,$start)+$Transcript+$Draft.Substring($start+$length)
    return [pscustomobject][ordered]@{text=$updated;selection_start=$start+$Transcript.Length;selection_length=0}
}

function Start-AtaraxiaGuiAudioTranscriptionAsync([string]$RepositoryRoot,[string]$ApiServer,[object]$Media,[string]$Language='auto') {
    $root=[IO.Path]::GetFullPath($RepositoryRoot);$mediaJson=ConvertTo-Json -InputObject $Media -Depth 8 -Compress;$worker=@'
param($Root,$Endpoint,$MediaJson,$Language)
. (Join-Path $Root 'scripts/StructuredData.ps1')
. (Join-Path $Root 'scripts/GuiAudioTranscription.ps1')
$media=ConvertFrom-Json -InputObject $MediaJson
$send={param($Uri,$Request,$TimeoutSeconds)
    Add-Type -AssemblyName System.Net.Http
    $client=[System.Net.Http.HttpClient]::new();$form=[System.Net.Http.MultipartFormDataContent]::new();$audio=[System.Net.Http.ByteArrayContent]::new([Convert]::FromBase64String([string]$Request.data_base64));$audio.Headers.ContentType=[System.Net.Http.Headers.MediaTypeHeaderValue]::Parse([string]$Request.mime_type);$form.Add($audio,'file',[string]$Request.file_name);$form.Add([System.Net.Http.StringContent]::new([string]$Request.language),'language');$form.Add([System.Net.Http.StringContent]::new('true'),'suppress_non_speech')
    try{$response=$client.PostAsync($Uri,$form).GetAwaiter().GetResult();$responseBytes=$response.Content.ReadAsByteArrayAsync().GetAwaiter().GetResult();if($responseBytes.Length -gt 1048576){throw 'Local audio transcription response is oversized.'};$response.EnsureSuccessStatusCode()|Out-Null;return [Text.Encoding]::UTF8.GetString($responseBytes)|ConvertFrom-Json -ErrorAction Stop}finally{$audio.Dispose();$form.Dispose();$client.Dispose()}
}.GetNewClosure()
$result=Invoke-AtaraxiaLocalAudioTranscription $Endpoint $media $Language $send
ConvertTo-Json -InputObject $result -Depth 8 -Compress
'@
    $runspace=[System.Management.Automation.Runspaces.RunspaceFactory]::CreateRunspace();$runspace.ApartmentState=[Threading.ApartmentState]::MTA;$runspace.ThreadOptions=[System.Management.Automation.Runspaces.PSThreadOptions]::ReuseThread;$runspace.Open();$powershell=[PowerShell]::Create();$powershell.Runspace=$runspace
    try{$null=$powershell.AddScript($worker).AddArgument($root).AddArgument($ApiServer).AddArgument($mediaJson).AddArgument($Language);$async=$powershell.BeginInvoke();return [pscustomobject]@{powershell=$powershell;runspace=$runspace;async=$async;disposed=$false}}
    catch{$powershell.Dispose();$runspace.Dispose();throw}
}

function Complete-AtaraxiaGuiAudioTranscription([object]$Operation) {
    if($null -eq $Operation -or $null -eq $Operation.powershell -or $null -eq $Operation.runspace -or $null -eq $Operation.async){throw 'Audio transcription operation is invalid.'}
    if(-not [bool]$Operation.async.IsCompleted){return [pscustomobject]@{completed=$false;transcription=$null}}
    try{$output=$Operation.powershell.EndInvoke($Operation.async);if($Operation.powershell.Streams.Error.Count -gt 0){throw [string]$Operation.powershell.Streams.Error[0]};$json=[string](@($output|ForEach-Object{[string]$_}) -join '');if([string]::IsNullOrWhiteSpace($json)){throw 'Audio transcription returned no result.'};$result=ConvertFrom-Json -InputObject $json;if($null -eq $result.PSObject.Properties['transcript'] -or [string]::IsNullOrWhiteSpace([string]$result.transcript)){throw 'Audio transcription returned an invalid result envelope.'};return [pscustomobject]@{completed=$true;transcription=$result}}
    finally{if(-not [bool]$Operation.disposed){$Operation.powershell.Dispose();$Operation.runspace.Dispose();$Operation.disposed=$true}}
}

function Stop-AtaraxiaGuiAudioTranscription([object]$Operation) {
    if($null -eq $Operation -or [bool]$Operation.disposed){return}
    try{$Operation.powershell.Stop();if($null -ne $Operation.async -and $Operation.async.IsCompleted){try{$null=$Operation.powershell.EndInvoke($Operation.async)}catch{}}}finally{$Operation.powershell.Dispose();$Operation.runspace.Dispose();$Operation.disposed=$true}
}
