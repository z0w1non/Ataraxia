Set-StrictMode -Version Latest

function New-AtaraxiaSystemSpeechPort {
    if([Environment]::OSVersion.Platform -ne [PlatformID]::Win32NT){throw 'System narration is available only on Windows.'}
    Add-Type -AssemblyName System.Speech -ErrorAction Stop
    $synthesizer=[System.Speech.Synthesis.SpeechSynthesizer]::new()
    try{$voices=@($synthesizer.GetInstalledVoices()|Where-Object{$_.Enabled})}catch{$synthesizer.Dispose();throw}
    if($voices.Count -eq 0){$synthesizer.Dispose();throw 'No enabled Windows speech voice is installed.'}
    $speak={param($Text)if($Text -isnot [string] -or [string]::IsNullOrWhiteSpace($Text)){throw 'Speech text is required.'};$null=$synthesizer.SpeakAsync([string]$Text)}.GetNewClosure()
    $stop={if($null -ne $synthesizer){$null=$synthesizer.SpeakAsyncCancelAll()}}.GetNewClosure()
    $dispose={if($null -ne $synthesizer){$synthesizer.Dispose()}}.GetNewClosure()
    return [pscustomobject][ordered]@{speak=$speak;stop=$stop;dispose=$dispose;voice_count=$voices.Count}
}
