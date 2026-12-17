[CmdletBinding()]
param()

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Speech
$synthesizer = [System.Speech.Synthesis.SpeechSynthesizer]::new()
$wave = [IO.MemoryStream]::new()
try {
    $voice = $synthesizer.GetInstalledVoices() | Where-Object { $_.Enabled -and $_.VoiceInfo.Culture.Name -eq 'en-US' } | Select-Object -First 1
    if ($null -eq $voice) { throw 'An enabled en-US speech synthesis voice is required.' }
    $synthesizer.SelectVoice($voice.VoiceInfo.Name)
    $synthesizer.SetOutputToWaveStream($wave)
    $synthesizer.Speak('Turn left at the next street.')
    $synthesizer.SetOutputToNull()
    [Console]::Out.Write([Convert]::ToBase64String($wave.ToArray()))
} finally {
    $wave.Dispose()
    $synthesizer.Dispose()
}
