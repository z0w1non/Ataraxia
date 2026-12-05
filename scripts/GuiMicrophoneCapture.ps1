Set-StrictMode -Version Latest

function ConvertTo-AtaraxiaMicrophoneWave([scriptblock]$CapturePcm,[int]$MaximumSeconds=60,[long]$MaximumBytes=10485760,[System.Threading.WaitHandle]$StopEvent) {
    if($CapturePcm -isnot [scriptblock]){throw 'Microphone capture requires an injected PCM capture adapter.'}
    if($MaximumSeconds -lt 1 -or $MaximumSeconds -gt 60){throw 'Microphone capture duration must be between one and sixty seconds.'}
    if($MaximumBytes -lt 46 -or $MaximumBytes -gt 10485760){throw 'Microphone WAV size limit must be between 46 bytes and ten MiB.'}
    [byte[]]$pcm=@(& $CapturePcm $MaximumSeconds $StopEvent)
    if($pcm -isnot [byte[]] -or $pcm.Length -lt 2 -or ($pcm.Length % 2) -ne 0){throw 'Microphone capture returned empty or incomplete 16-bit PCM data.'}
    $maximumPcmBytes=[long]$MaximumSeconds*16000*2
    if($pcm.Length -gt $maximumPcmBytes -or ([long]$pcm.Length+44) -gt $MaximumBytes){throw 'Microphone capture exceeded its duration or WAV size limit.'}
    $stream=[IO.MemoryStream]::new();$writer=[IO.BinaryWriter]::new($stream,[Text.Encoding]::ASCII,$true)
    try{$writer.Write([Text.Encoding]::ASCII.GetBytes('RIFF'));$writer.Write([uint32](36+$pcm.Length));$writer.Write([Text.Encoding]::ASCII.GetBytes('WAVE'));$writer.Write([Text.Encoding]::ASCII.GetBytes('fmt '));$writer.Write([uint32]16);$writer.Write([uint16]1);$writer.Write([uint16]1);$writer.Write([uint32]16000);$writer.Write([uint32]32000);$writer.Write([uint16]2);$writer.Write([uint16]16);$writer.Write([Text.Encoding]::ASCII.GetBytes('data'));$writer.Write([uint32]$pcm.Length);$writer.Write($pcm);$writer.Flush();$bytes=$stream.ToArray()}finally{$writer.Dispose();$stream.Dispose()}
    return [pscustomobject][ordered]@{path='microphone.wav';mime_type='audio/wav';byte_length=$bytes.Length;data_base64=[Convert]::ToBase64String($bytes)}
}

function Start-AtaraxiaGuiMicrophoneCaptureAsync([string]$RepositoryRoot,[System.Threading.ManualResetEvent]$StopEvent,[int]$MaximumSeconds=60,[long]$MaximumBytes=10485760,[scriptblock]$CapturePcm) {
    if($null -eq $StopEvent){throw 'Microphone capture requires a stop event.'}
    if($MaximumSeconds -lt 1 -or $MaximumSeconds -gt 60 -or $MaximumBytes -lt 46 -or $MaximumBytes -gt 10485760){throw 'Microphone capture limits are invalid.'}
    $root=[IO.Path]::GetFullPath($RepositoryRoot);$worker=@'
param($Root,$StopEvent,$MaximumSeconds,$MaximumBytes,$CapturePcm)
if($null -eq $CapturePcm){Add-Type -Path (Join-Path $Root 'scripts/adapters/WinMmAudioCapture.cs');$CapturePcm={param($Duration,$StopEvent)[Ataraxia.Audio.WinMmCapture]::Capture([TimeSpan]::FromSeconds($Duration),$StopEvent)}.GetNewClosure()}
. (Join-Path $Root 'scripts/GuiMicrophoneCapture.ps1')
$audio=ConvertTo-AtaraxiaMicrophoneWave $CapturePcm $MaximumSeconds $MaximumBytes $StopEvent
ConvertTo-Json -InputObject $audio -Depth 5 -Compress
'@
    $runspace=[System.Management.Automation.Runspaces.RunspaceFactory]::CreateRunspace();$runspace.ApartmentState=[Threading.ApartmentState]::MTA;$runspace.ThreadOptions=[System.Management.Automation.Runspaces.PSThreadOptions]::ReuseThread;$runspace.Open();$powershell=[PowerShell]::Create();$powershell.Runspace=$runspace
    try{$null=$powershell.AddScript($worker).AddArgument($root).AddArgument($StopEvent).AddArgument($MaximumSeconds).AddArgument($MaximumBytes).AddArgument($CapturePcm);$async=$powershell.BeginInvoke();return [pscustomobject]@{powershell=$powershell;runspace=$runspace;async=$async;stop_event=$StopEvent;disposed=$false}}
    catch{$powershell.Dispose();$runspace.Dispose();throw}
}

function Complete-AtaraxiaGuiMicrophoneCapture([object]$Operation) {
    if($null -eq $Operation -or $null -eq $Operation.powershell -or $null -eq $Operation.runspace -or $null -eq $Operation.async){throw 'Microphone capture operation is invalid.'}
    if(-not [bool]$Operation.async.IsCompleted){return [pscustomobject]@{completed=$false;audio=$null}}
    try{$output=$Operation.powershell.EndInvoke($Operation.async);if($Operation.powershell.Streams.Error.Count -gt 0){throw [string]$Operation.powershell.Streams.Error[0]};$json=[string](@($output|ForEach-Object{[string]$_}) -join '');if([string]::IsNullOrWhiteSpace($json)){throw 'Microphone capture returned no audio.'};$audio=ConvertFrom-Json -InputObject $json;if($audio.mime_type -cne 'audio/wav' -or [long]$audio.byte_length -lt 46 -or [long]$audio.byte_length -gt 10485760 -or [string]$audio.path -cne 'microphone.wav'){throw 'Microphone capture returned an invalid audio envelope.'};$bytes=[Convert]::FromBase64String([string]$audio.data_base64);if($bytes.Length -ne [long]$audio.byte_length -or [Text.Encoding]::ASCII.GetString($bytes,0,4) -cne 'RIFF' -or [Text.Encoding]::ASCII.GetString($bytes,8,4) -cne 'WAVE'){throw 'Microphone capture returned invalid WAV data.'};return [pscustomobject]@{completed=$true;audio=$audio}}
    finally{if(-not [bool]$Operation.disposed){$Operation.powershell.Dispose();$Operation.runspace.Dispose();$Operation.stop_event.Dispose();$Operation.disposed=$true}}
}

function Stop-AtaraxiaGuiMicrophoneCapture([object]$Operation) {
    if($null -eq $Operation -or [bool]$Operation.disposed){return}
    $Operation.stop_event.Set()|Out-Null
    if($null -ne $Operation.async -and -not $Operation.async.IsCompleted -and -not $Operation.async.AsyncWaitHandle.WaitOne(5000)){return}
    try{if($null -ne $Operation.async -and $Operation.async.IsCompleted){try{$null=$Operation.powershell.EndInvoke($Operation.async)}catch{}}}finally{$Operation.powershell.Dispose();$Operation.runspace.Dispose();$Operation.stop_event.Dispose();$Operation.disposed=$true}
}
