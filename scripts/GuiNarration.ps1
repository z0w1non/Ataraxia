Set-StrictMode -Version Latest

function ConvertTo-AtaraxiaNarrationText([string]$Text) {
    if($Text -isnot [string] -or [string]::IsNullOrWhiteSpace($Text)){throw 'Narration source text is required.'}
    if($Text.Length -gt 32768){throw 'Narration source text exceeds 32,768 characters.'}
    $plain=[regex]::Replace($Text,'(?ms)^\s*(`{3,}|~{3,})[^\r\n]*\r?\n.*?^\s*\1\s*$',' [code omitted] ')
    $plain=[regex]::Replace($plain,'!\[([^\]]*)\]\([^)]*\)','$1')
    $plain=[regex]::Replace($plain,'\[([^\]]+)\]\([^)]*\)','$1')
    $plain=[regex]::Replace($plain,'`([^`\r\n]+)`','$1')
    $plain=[regex]::Replace($plain,'(?m)^\s{0,3}#{1,6}\s+','')
    $plain=[regex]::Replace($plain,'(?m)^\s{0,3}(?:[-+*]|\d+[.)])\s+','')
    $plain=[regex]::Replace($plain,'(?m)^\s*>\s?','')
    $plain=[regex]::Replace($plain,'(?s)<[^>]{1,512}>',' ')
    $plain=[regex]::Replace($plain,'(?<!\w)(\*\*|__|~~|\*|_|#)(?=\S)|(?<=\S)(\*\*|__|~~|\*|_|#)(?!\w)','')
    $plain=[regex]::Replace($plain,'\s+',' ').Trim()
    if([string]::IsNullOrWhiteSpace($plain)){throw 'Narration source contains no readable text.'}
    return $plain
}

function Invoke-AtaraxiaNarration([string]$Text,[object]$SpeechPort) {
    if($null -eq $SpeechPort -or $SpeechPort.speak -isnot [scriptblock] -or $SpeechPort.stop -isnot [scriptblock]){throw 'A valid narration speech port is required.'}
    $plain=ConvertTo-AtaraxiaNarrationText $Text
    $null=& $SpeechPort.stop
    $null=& $SpeechPort.speak $plain
    return $plain
}

function Stop-AtaraxiaNarration([object]$SpeechPort) {
    if($null -eq $SpeechPort -or $SpeechPort.stop -isnot [scriptblock]){throw 'A valid narration speech port is required.'}
    $null=& $SpeechPort.stop
}
