Set-StrictMode -Version Latest

function New-AtaraxiaWpfEmojiPickerMenu([Windows.Controls.Button]$Button,[scriptblock]$GetText,[scriptblock]$OnSelect) {
    if($null -eq $Button -or $GetText -isnot [scriptblock] -or $OnSelect -isnot [scriptblock]){throw 'Emoji picker requires a button, localization function, and selection callback.'}
    $menu=[Windows.Controls.ContextMenu]::new();$emojiCount=0
    foreach($category in @(Get-AtaraxiaGuiEmojiCatalog)){
        $categoryItem=[Windows.Controls.MenuItem]::new();$categoryItem.Header=[string](& $GetText ([string]$category.key));$categoryItem.Tag=[string]$category.key
        foreach($emoji in @($category.emojis)){
            $emojiItem=[Windows.Controls.MenuItem]::new();$emojiItem.Header=[string]$emoji;[Windows.Automation.AutomationProperties]::SetName($emojiItem,[string]$emoji);$selection=$OnSelect;$selectedEmoji=[string]$emoji;$emojiItem.Add_Click({& $selection $selectedEmoji}.GetNewClosure());$categoryItem.Items.Add($emojiItem)|Out-Null;$emojiCount++
        }
        $menu.Items.Add($categoryItem)|Out-Null
    }
    $Button.ContextMenu=$menu
    Set-AtaraxiaWpfSharedMenuPresentation -Menu $menu -Owner $Button
    return [pscustomobject][ordered]@{menu=$menu;category_count=$menu.Items.Count;emoji_count=$emojiCount}
}
