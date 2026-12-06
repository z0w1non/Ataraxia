Set-StrictMode -Version Latest

function New-AtaraxiaGuiNavigationState {
    return [pscustomobject][ordered]@{page='conversation';project_drawer_open=$true}
}

function Resolve-AtaraxiaSettingsSearchGroup([string]$Query) {
    $text=([string]$Query).Trim().ToLowerInvariant()
    if([string]::IsNullOrWhiteSpace($text)){return -1}
    $groups=@(
        [pscustomobject]@{index=0;terms=@('一般','general','設定','config','実行設定','theme','テーマ','会話','文字','幅','motion','動き','project','プロジェクト','workspace','作業対象','command','コマンド','permission','権限')},
        [pscustomobject]@{index=1;terms=@('モデル','model','kobold','connection','接続','profile','プロファイル','token','トークン','parameter','パラメータ','temperature','温度','thinking','思考','workflow','ワークフロー')},
        [pscustomobject]@{index=2;terms=@('mcp','tool','tools','ツール','サーバー','endpoint','エンドポイント')}
    )
    foreach($group in $groups){foreach($term in $group.terms){if($text.Contains($term)){return [int]$group.index}}}
    return -1
}

function Set-AtaraxiaGuiNavigationState([object]$State,[ValidateSet('open_settings','close_settings')][string]$Action) {
    if($null -eq $State -or $null -eq $State.PSObject.Properties['page'] -or $null -eq $State.PSObject.Properties['project_drawer_open']){throw 'GUI navigation state is invalid.'}
    $next=if($Action -eq 'open_settings'){[pscustomobject][ordered]@{page='settings';project_drawer_open=$false}}else{[pscustomobject][ordered]@{page='conversation';project_drawer_open=$true}}
    $visibility=[pscustomobject][ordered]@{conversation_page=($next.page -eq 'conversation');settings_panel=($next.page -eq 'settings');project_drawer=[bool]$next.project_drawer_open}
    return [pscustomobject][ordered]@{state=$next;visibility=$visibility}
}

function Resolve-AtaraxiaGuiComposerKeyAction([string]$Key,[string]$Modifiers) {
    if($Key -cne 'Enter'){return 'none'}
    $activeModifiers=@($Modifiers -split '[, ]+'|Where-Object{-not [string]::IsNullOrWhiteSpace($_) -and $_ -cne 'None'})
    if($activeModifiers.Count -eq 1 -and $activeModifiers[0] -ceq 'Control'){return 'submit'}
    return 'none'
}

function Resolve-AtaraxiaGuiQuickRequestShortcut([string]$Key,[string]$Modifiers) {
    if($Key -ceq 'Oem2' -and $Modifiers -ceq 'None'){return 'open_quick_requests'}
    return 'none'
}

function Test-AtaraxiaGuiQuickRequestPickerAvailable([AllowEmptyString()][string]$Draft,[int]$TemplateCount) {
    return ([string]::IsNullOrEmpty($Draft) -and $TemplateCount -gt 0)
}

function Resolve-AtaraxiaGuiMarkdownShortcut([string]$Key,[string]$Modifiers) {
    $activeModifiers=@($Modifiers -split '[,\s]+'|Where-Object{-not [string]::IsNullOrWhiteSpace($_) -and $_ -cne 'None'})
    if($activeModifiers.Count -ne 1 -or $activeModifiers[0] -cne 'Control'){return 'none'}
    switch($Key.ToUpperInvariant()){'B'{return 'bold'}'I'{return 'italic'}'K'{return 'inline_code'}default{return 'none'}}
}

function Invoke-AtaraxiaGuiMarkdownSelection([string]$Text,[int]$SelectionStart,[int]$SelectionLength,[ValidateSet('bold','italic','inline_code')][string]$Format) {
    $value=[string]$Text
    if($SelectionStart -lt 0 -or $SelectionLength -lt 0 -or $SelectionStart -gt $value.Length -or $SelectionLength -gt ($value.Length-$SelectionStart)){throw 'Markdown selection is outside the composer text.'}
    $marker=switch($Format){'bold'{'**'}'italic'{'*'}'inline_code'{'`'}}
    $selected=$value.Substring($SelectionStart,$SelectionLength);$prefixStart=$SelectionStart-$marker.Length;$suffixStart=$SelectionStart+$SelectionLength
    $hasPrefix=$prefixStart -ge 0 -and $value.Substring($prefixStart,$marker.Length) -ceq $marker
    $hasSuffix=($suffixStart+$marker.Length) -le $value.Length -and $value.Substring($suffixStart,$marker.Length) -ceq $marker
    if($hasPrefix -and $hasSuffix){$result=$value.Remove($suffixStart,$marker.Length).Remove($prefixStart,$marker.Length);return [pscustomobject]@{text=$result;selection_start=$prefixStart;selection_length=$SelectionLength;format=$Format;removed=$true}}
    $result=$value.Insert($SelectionStart+$SelectionLength,$marker).Insert($SelectionStart,$marker)
    if($SelectionLength -eq 0){$selectionStart=$SelectionStart+$marker.Length}else{$selectionStart=$SelectionStart+$marker.Length}
    return [pscustomobject]@{text=$result;selection_start=$selectionStart;selection_length=$SelectionLength;format=$Format;removed=$false}
}

function Resolve-AtaraxiaGuiWindowShortcut([string]$Key,[string]$Modifiers) {
    $activeModifiers=@($Modifiers -split '[,\s]+'|Where-Object{-not [string]::IsNullOrWhiteSpace($_) -and $_ -cne 'None'})
    if($activeModifiers.Count -ne 1 -or $activeModifiers[0] -cne 'Control'){return 'none'}
    switch($Key.ToUpperInvariant()){'N'{return 'new_session'}'K'{return 'focus_session_search'}'L'{return 'focus_request'}'OEMCOMMA'{return 'toggle_settings'}default{return 'none'}}
}
