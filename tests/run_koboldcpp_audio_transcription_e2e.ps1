[CmdletBinding()]
param(
    [string]$ApiServer='http://127.0.0.1:5001',
    [ValidateRange(10,150)][int]$TimeoutSeconds=135
)

Set-StrictMode -Version Latest
$ErrorActionPreference='Stop'
$repositoryRoot=[IO.Path]::GetFullPath((Split-Path -Parent $PSScriptRoot))
. (Join-Path $repositoryRoot 'scripts/StructuredData.ps1')
. (Join-Path $repositoryRoot 'scripts/GuiAudioTranscription.ps1')

function Test-AtaraxiaWhisperE2eTranscript([string]$Transcript) {
    if([string]::IsNullOrWhiteSpace($Transcript)){return $false}
    $words=[System.Collections.Generic.HashSet[string]]::new([StringComparer]::OrdinalIgnoreCase)
    foreach($match in [regex]::Matches($Transcript,'[A-Za-z]+')){$null=$words.Add($match.Value)}
    return [bool]($words.Contains('turn') -and $words.Contains('left') -and $words.Contains('next') -and $words.Contains('street'))
}

$uri=$null
if(-not [uri]::TryCreate($ApiServer,[UriKind]::Absolute,[ref]$uri) -or -not $uri.IsLoopback -or $uri.Scheme -cne 'http') { throw 'The real Whisper E2E accepts only an HTTP loopback KoboldCpp endpoint.' }
Add-Type -AssemblyName System.Speech -ErrorAction Stop
$synthesizer=[System.Speech.Synthesis.SpeechSynthesizer]::new();$wave=[IO.MemoryStream]::new();$operation=$null;$timer=[Diagnostics.Stopwatch]::StartNew()
try {
    $voices=@($synthesizer.GetInstalledVoices()|Where-Object{$_.Enabled});if($voices.Count -eq 0){throw 'This real Whisper E2E requires one enabled Windows speech synthesis voice to create its synthetic sample.'}
    $synthesizer.SetOutputToWaveStream($wave);$synthesizer.Speak('Turn left at the next street.');$synthesizer.SetOutputToNull();$bytes=$wave.ToArray()
    if($bytes.Length -lt 44 -or $bytes.Length -gt 10485760){throw 'The synthetic WAV sample is outside the supported size range.'}
    $media=[pscustomobject][ordered]@{path='synthetic/ataraxia-whisper-e2e.wav';mime_type='audio/wav';data_base64=[Convert]::ToBase64String($bytes);byte_length=$bytes.Length}
    $operation=Start-AtaraxiaGuiAudioTranscriptionAsync $repositoryRoot $ApiServer $media 'auto'
    if(-not $operation.async.AsyncWaitHandle.WaitOne([TimeSpan]::FromSeconds($TimeoutSeconds))){Stop-AtaraxiaGuiAudioTranscription $operation;$operation=$null;throw "KoboldCpp audio transcription did not complete within $TimeoutSeconds seconds."}
    $result=Complete-AtaraxiaGuiAudioTranscription $operation;$operation=$null;$timer.Stop();$transcriptText=[string]$result.transcription.transcript
    if(-not (Test-AtaraxiaWhisperE2eTranscript $transcriptText)){throw 'The local transcription response did not contain the synthetic direction phrase.'}
    [pscustomobject][ordered]@{passed=$true;endpoint=$uri.GetLeftPart([UriPartial]::Authority)+'/v1/audio/transcriptions';sample_bytes=$bytes.Length;transcript_characters=$transcriptText.Length;elapsed_ms=$timer.ElapsedMilliseconds;transcript_content_recorded=$false}|ConvertTo-Json -Depth 4
}
catch {
    $timer.Stop();throw ('Real local audio transcription E2E failed. Confirm KoboldCpp is running on the loopback endpoint with a Whisper model loaded. Details: '+$_.Exception.Message)
}
finally {
    if($null -ne $operation -and -not [bool]$operation.disposed){Stop-AtaraxiaGuiAudioTranscription $operation}
    $wave.Dispose();$synthesizer.Dispose()
}
