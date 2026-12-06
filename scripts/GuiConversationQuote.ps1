Set-StrictMode -Version Latest

$script:ataraxiaConversationQuoteMaximumCharacters=1500

function Get-AtaraxiaConversationQuoteInsertion([string]$Excerpt,[string]$DraftText,[int]$SelectionStart,[int]$SelectionLength) {
    if([string]::IsNullOrWhiteSpace($Excerpt)){throw 'A conversation quote must contain selected text.'}
    if($Excerpt.Length -gt $script:ataraxiaConversationQuoteMaximumCharacters){throw 'Conversation quote exceeds the 1500 character limit.'}
    if($SelectionStart -lt 0 -or $SelectionLength -lt 0 -or $SelectionStart -gt $DraftText.Length -or $SelectionLength -gt ($DraftText.Length-$SelectionStart)){throw 'Composer selection is outside the current draft.'}

    $lineBreak=[Environment]::NewLine
    $normalizedExcerpt=$Excerpt.Replace("`r`n","`n").Replace("`r","`n")
    $quoteLines=$normalizedExcerpt.Split([char]"`n",[StringSplitOptions]::None)
    $quotedText=(@($quoteLines|ForEach-Object{'> '+[string]$_}) -join $lineBreak)
    $before=$DraftText.Substring(0,$SelectionStart)
    $after=$DraftText.Substring($SelectionStart+$SelectionLength)

    $prefix=''
    if($before.Length -gt 0 -and $before -notmatch '(?:\r?\n){2}$'){$prefix=if($before -match '(?:\r?\n)$'){$lineBreak}else{$lineBreak+$lineBreak}}
    $suffix=''
    if($after.Length -gt 0 -and $after -notmatch '^(?:\r?\n){2}'){$suffix=if($after -match '^(?:\r?\n)'){$lineBreak}else{$lineBreak+$lineBreak}}

    $insertion=$prefix+$quotedText+$suffix
    $text=$before+$insertion+$after
    return [pscustomobject][ordered]@{text=$text;inserted_text=$insertion;caret_index=$SelectionStart+$insertion.Length}
}
