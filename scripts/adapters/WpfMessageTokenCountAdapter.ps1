Set-StrictMode -Version Latest

function Register-AtaraxiaWpfMessageTokenCountMenus([Windows.Controls.ItemsControl]$Conversation,[object]$Port,[string]$Label,[scriptblock]$OnCount) {
    if($null -eq $Conversation -or $null -eq $Port -or [string]::IsNullOrWhiteSpace($Label) -or $OnCount -isnot [scriptblock]){throw 'Message token count menus require a conversation view, view port, label, and count action.'}
    $registered=0
    foreach($item in $Conversation.Items){
        if([string]$item.kind -notin @('user','assistant_report','role_result','final_answer')){continue}
        $container=$Conversation.ItemContainerGenerator.ContainerFromItem($item);if($null -eq $container){continue}
        $pending=[System.Collections.Generic.Stack[Windows.DependencyObject]]::new();$pending.Push($container);$bodyElement=$null
        while($pending.Count -gt 0 -and $null -eq $bodyElement){$parent=$pending.Pop();if(($item.kind -in @('assistant_report','role_result') -and $parent -is [Windows.Controls.Expander] -and $parent.Name -ceq 'ReportExpander') -or ($item.kind -in @('user','final_answer') -and $parent -is [Windows.Controls.FlowDocumentScrollViewer])){$bodyElement=$parent;break};$childCount=[Windows.Media.VisualTreeHelper]::GetChildrenCount($parent);for($childIndex=0;$childIndex -lt $childCount;$childIndex++){$child=[Windows.Media.VisualTreeHelper]::GetChild($parent,$childIndex);if($null -ne $child){$pending.Push($child)}}}
        if($null -eq $bodyElement){continue}
        $identity=if(-not [string]::IsNullOrWhiteSpace([string]$item.entry_id)){[string]$item.entry_id}else{[string]::Format('{0}-{1}',[string]$item.kind,[Runtime.CompilerServices.RuntimeHelpers]::GetHashCode($bodyElement))};$role=if($item.kind -eq 'user'){'user'}else{'assistant'}
        $null=New-AtaraxiaWpfMessageTokenCountMenu $bodyElement $Port $Label ([string]$item.body) $OnCount $identity $role;$registered++
    }
    return $registered
}

function New-AtaraxiaWpfMessageTokenCountMenu([Windows.FrameworkElement]$BodyElement,[object]$Port,[string]$Label,[string]$Body,[scriptblock]$OnCount,[string]$Identity='message',[ValidateSet('user','assistant')][string]$Role='user') {
    if($null -eq $BodyElement -or $null -eq $Port -or [string]::IsNullOrWhiteSpace($Label) -or [string]::IsNullOrWhiteSpace($Body) -or $OnCount -isnot [scriptblock]){throw 'Message token count menu requires a message body element, view port, label, message text, and count action.'}
    if($Body.Length -gt 65536){throw 'Message token count menu body exceeds its size limit.'}
    $target='message-token-count:'+ $Identity;$menu=if($null -ne $BodyElement.ContextMenu){$BodyElement.ContextMenu}else{[Windows.Controls.ContextMenu]::new()};$item=[Windows.Controls.MenuItem]::new();$item.Header=$Label;$item.Tag='count_message_tokens';[Windows.Automation.AutomationProperties]::SetName($item,$Label);Register-AtaraxiaGuiViewTarget $Port $target $item;$capturedBody=$Body;$capturedRole=$Role;Register-AtaraxiaGuiViewAction $Port $target 'activate' {& $OnCount $capturedBody $capturedRole}.GetNewClosure();$menu.Items.Add($item)|Out-Null;Set-AtaraxiaWpfSharedMenuPresentation -Menu $menu -Owner $BodyElement;$BodyElement.ContextMenu=$menu
    return [pscustomobject]@{menu=$menu;item=$item;target=$target;role=$Role}
}
