Set-StrictMode -Version Latest

function Get-AtaraxiaGuiEmojiCatalog {
    return @(
        [pscustomobject][ordered]@{key='gui_emoji_category_faces';emojis=@('😀','😄','😅','😂','🙂','🙃','🤔','😢','😮','❤️')},
        [pscustomobject][ordered]@{key='gui_emoji_category_gestures';emojis=@('👍','👎','🙏','👏','👋','🤝','💪','👀')},
        [pscustomobject][ordered]@{key='gui_emoji_category_symbols';emojis=@('✅','❌','⚠️','❓','ℹ️','🔍','📌','🔒')},
        [pscustomobject][ordered]@{key='gui_emoji_category_nature';emojis=@('🌱','🌳','🌞','🌧️','❄️','🔥','🌊','🌈')},
        [pscustomobject][ordered]@{key='gui_emoji_category_food';emojis=@('🍎','☕','🍵','🍞','🥗','🍚','🍰','💧')},
        [pscustomobject][ordered]@{key='gui_emoji_category_objects';emojis=@('📎','📄','💡','📦','🧭','📝','📊','⏰')}
    )
}

function Insert-AtaraxiaGuiEmoji([string]$Draft,[string]$Emoji,[int]$SelectionStart,[int]$SelectionLength=0) {
    if($null -eq $Draft -or [string]::IsNullOrEmpty($Emoji)){throw 'Emoji insertion requires a draft and one selected emoji.'}
    $catalog=@(Get-AtaraxiaGuiEmojiCatalog);$approved=$false;foreach($category in $catalog){if(@($category.emojis|Where-Object{[string]$_ -ceq $Emoji}).Count -eq 1){$approved=$true;break}}
    $elements=[Globalization.StringInfo]::GetTextElementEnumerator($Emoji);$elementCount=0;while($elements.MoveNext()){$elementCount++}
    if(-not $approved -or $elementCount -ne 1 -or $Emoji -match '[\x00-\x1F\x7F]'){throw 'Emoji insertion accepts one character from the local picker catalog only.'}
    if($SelectionStart -lt 0 -or $SelectionLength -lt 0 -or $SelectionStart -gt $Draft.Length -or $SelectionLength -gt ($Draft.Length-$SelectionStart)){throw 'Emoji selection is outside the composer text.'}
    $updated=$Draft.Substring(0,$SelectionStart)+$Emoji+$Draft.Substring($SelectionStart+$SelectionLength)
    return [pscustomobject][ordered]@{text=$updated;selection_start=$SelectionStart+$Emoji.Length;selection_length=0;emoji=$Emoji}
}
