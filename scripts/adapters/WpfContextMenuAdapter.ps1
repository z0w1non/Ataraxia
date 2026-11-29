Set-StrictMode -Version Latest

function New-AtaraxiaWpfProjectSessionContextMenu([Windows.Controls.Button]$Owner,[string]$ProjectName,[object]$Session,[object]$Port,[scriptblock]$OnAction,[scriptblock]$GetText) {
    if($null -eq $Owner -or [string]::IsNullOrWhiteSpace($ProjectName) -or $null -eq $Session -or $null -eq $Port -or $OnAction -isnot [scriptblock] -or $GetText -isnot [scriptblock]){throw 'Project session context menu requires a session button, session, view port, action handler, and text resolver.'}
    $menu=[Windows.Controls.ContextMenu]::new();$items=[ordered]@{}
    foreach($entry in @(@('copy_session_id','gui_copy_session_id','copy_session_id'),@('rename_session','gui_rename_session_button','rename_session'),@('delete_session','gui_delete_session','delete_session'),@('edit_prompt','gui_edit_prompt','edit_session_prompt'))){
        $item=[Windows.Controls.MenuItem]::new();$item.Header=[string](& $GetText ([string]$entry[1]));$item.Tag=[string]$entry[0]
        $target='project-session-menu:'+ [string]$entry[0]+':'+$ProjectName+':'+[string]$Session.id
        Register-AtaraxiaGuiViewTarget $Port $target $item
        $payload=[pscustomobject]@{project_name=$ProjectName;session=$Session};$action=[string]$entry[2]
        Register-AtaraxiaGuiViewAction $Port $target 'activate' {& $OnAction $action $payload}.GetNewClosure()
        $menu.Items.Add($item)|Out-Null;$items[[string]$entry[0]]=$item
    }
    $Owner.ContextMenu=$menu
    return [pscustomobject][ordered]@{menu=$menu;copy_session_id=$items.copy_session_id;rename_session=$items.rename_session;delete_session=$items.delete_session;edit_prompt=$items.edit_prompt}
}

function Register-AtaraxiaWpfConversationQueryMenus([Windows.Controls.ItemsControl]$Conversation,[object]$Port,[string]$CopyLabel,[string]$EditLabel,[scriptblock]$OnAction) {
    if($null -eq $Conversation -or $null -eq $Port -or [string]::IsNullOrWhiteSpace($CopyLabel) -or [string]::IsNullOrWhiteSpace($EditLabel) -or $OnAction -isnot [scriptblock]){throw 'Conversation query menu adapter requires a view, view port, localized labels, and action handler.'}
    $registered=0
    foreach($item in $Conversation.Items){
        if($item.kind -ne 'user'){continue}
        $container=$Conversation.ItemContainerGenerator.ContainerFromItem($item);if($null -eq $container){continue}
        $pending=[System.Collections.Generic.Stack[Windows.DependencyObject]]::new();$pending.Push($container)
        while($pending.Count -gt 0){
            $parent=$pending.Pop()
            if($parent -is [Windows.Controls.TextBox] -and $parent.Name -ceq 'UserConversationBody'){
                $queryTextBox=$parent;$queryIndex=[int]$item.entry_index;$identity=[string][Runtime.CompilerServices.RuntimeHelpers]::GetHashCode($parent)
                $menu=[Windows.Controls.ContextMenu]::new()
                foreach($entry in @(@('copy_query',$CopyLabel),@('edit_query',$EditLabel))){
                    $action=[string]$entry[0];$menuItem=[Windows.Controls.MenuItem]::new();$menuItem.Header=[string]$entry[1];$target='request-query-menu:'+ $action+':'+$queryIndex+':'+$identity
                    Register-AtaraxiaGuiViewTarget $Port $target $menuItem
                    $actionForHandler=$action;$indexForHandler=$queryIndex;$textBoxForHandler=$queryTextBox
                    Register-AtaraxiaGuiViewAction $Port $target 'activate' {& $OnAction $actionForHandler $indexForHandler ([string]$textBoxForHandler.Text)}.GetNewClosure()
                    $menu.Items.Add($menuItem)|Out-Null
                }
                $queryTextBox.ContextMenu=$menu;$registered++
                continue
            }
            $childCount=[Windows.Media.VisualTreeHelper]::GetChildrenCount($parent)
            for($childIndex=0;$childIndex -lt $childCount;$childIndex++){$child=[Windows.Media.VisualTreeHelper]::GetChild($parent,$childIndex);if($null -ne $child){$pending.Push($child)}}
        }
    }
    return $registered
}

function New-AtaraxiaWpfConversationQueryMenuRegistrationCallback([Windows.Controls.ItemsControl]$Conversation,[object]$Port,[string]$CopyLabel,[string]$EditLabel,[scriptblock]$OnAction,[scriptblock]$OnError) {
    if($null -eq $Conversation -or $null -eq $Port -or [string]::IsNullOrWhiteSpace($CopyLabel) -or [string]::IsNullOrWhiteSpace($EditLabel) -or $OnAction -isnot [scriptblock] -or $OnError -isnot [scriptblock]){throw 'Conversation query menu callback requires captured view dependencies and action and error handlers.'}
    $capturedConversation=$Conversation;$capturedPort=$Port;$capturedCopyLabel=$CopyLabel;$capturedEditLabel=$EditLabel;$capturedAction=$OnAction;$capturedError=$OnError
    return {try{Register-AtaraxiaWpfConversationQueryMenus $capturedConversation $capturedPort $capturedCopyLabel $capturedEditLabel $capturedAction}catch{& $capturedError $_}}.GetNewClosure()
}
