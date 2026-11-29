Set-StrictMode -Version Latest

function Set-AtaraxiaWpfProjectDrawer {
    param(
        [Parameter(Mandatory)][Windows.Window]$Owner,
        [Parameter(Mandatory)][object]$ViewModel,
        [Parameter(Mandatory)][System.Collections.IDictionary]$ExpandedState,
        [Parameter(Mandatory)][object]$Port,
        [Parameter(Mandatory)][scriptblock]$GetText,
        [Parameter(Mandatory)][scriptblock]$SetIcon,
        [Parameter(Mandatory)][scriptblock]$OnAction,
        [Parameter(Mandatory)][Windows.Controls.Panel]$ProjectTreePanel,
        [Parameter(Mandatory)][Windows.Controls.Panel]$RecentSessionsPanel,
        [Parameter(Mandatory)][Windows.Controls.Expander]$RecentSessionsExpander,
        [Parameter(Mandatory)][Windows.Controls.TextBlock]$ProjectGroupTitle,
        [Parameter(Mandatory)][Windows.Controls.TextBlock]$RecentSessionsTitle,
        [bool]$RecentSessionsExpanded=$false,
        [string]$ActiveProjectName='',
        [System.Collections.Generic.HashSet[int]]$SmoothExpanderRegistry=$null
    )
    foreach($oldNode in @($ProjectTreePanel.Children)){
        if($oldNode -is [Windows.Controls.Expander] -and $null -ne $oldNode.Tag){$ExpandedState[[string]$oldNode.Tag]=[bool]$oldNode.IsExpanded}
    }
    $ProjectTreePanel.Children.Clear()
    $projects=@($ViewModel.projects)
    $ProjectGroupTitle.Text=& $GetText 'gui_projects'
    if($projects.Count -eq 0){
        $empty=[Windows.Controls.TextBlock]::new();$empty.Text=& $GetText 'gui_no_projects';$empty.SetResourceReference([Windows.Controls.TextBlock]::ForegroundProperty,'SecondaryTextBrush');$empty.Margin=[Windows.Thickness]::new(6,4,2,4);$ProjectTreePanel.Children.Add($empty)|Out-Null
    }
    foreach($project in $projects){
        $projectName=[string]$project.name
        $node=[Windows.Controls.Expander]::new();$node.Tag=$projectName;$node.Margin=[Windows.Thickness]::new(0,1,0,1);$node.SetResourceReference([Windows.Controls.Control]::ForegroundProperty,'PrimaryTextBrush')
        $node.IsExpanded=if($ExpandedState.Contains($projectName)){[bool]$ExpandedState[$projectName]}else{$projectName -ieq $ActiveProjectName}
        Set-AtaraxiaWpfAutomationName $node $projectName

        $header=[Windows.Controls.DockPanel]::new();$header.LastChildFill=$true;$header.MinHeight=28
        $newSession=[Windows.Controls.Button]::new();$newSession.Width=28;$newSession.Height=28;$newSession.Padding=[Windows.Thickness]::new(6);$newSession.Visibility=[Windows.Visibility]::Hidden;$newSession.ToolTip=& $GetText 'gui_new_session';Set-AtaraxiaWpfAutomationName $newSession ([string]$newSession.ToolTip);$newSession.Tag=$projectName
        $newSessionIcon=[Windows.Shapes.Path]::new();& $SetIcon $newSessionIcon 'new-session';$newSessionIcon.Width=16;$newSessionIcon.Height=16;$newSessionIcon.SetResourceReference([Windows.Shapes.Shape]::StrokeProperty,'IconBrush');$newSessionIcon.StrokeThickness=1.5;$newSessionIcon.StrokeStartLineCap='Round';$newSessionIcon.StrokeEndLineCap='Round';$newSessionIcon.StrokeLineJoin='Round';$newSession.Content=$newSessionIcon;$newSession.Style=$Owner.Resources['IconButtonHover']
        $newSessionTarget='project-new-session:'+ $projectName;Register-AtaraxiaGuiViewTarget $Port $newSessionTarget $newSession;$projectForSession=$projectName;Register-AtaraxiaGuiViewAction $Port $newSessionTarget 'activate' {& $OnAction 'new_session' $projectForSession}.GetNewClosure();[Windows.Controls.DockPanel]::SetDock($newSession,[Windows.Controls.Dock]::Right);$header.Children.Add($newSession)|Out-Null

        $projectTitle=[Windows.Controls.TextBlock]::new();$projectTitle.Text=$projectName;$projectTitle.FontWeight=if($project.is_active){[Windows.FontWeights]::SemiBold}else{[Windows.FontWeights]::Normal};$projectTitle.VerticalAlignment='Center';$projectTitle.TextTrimming='CharacterEllipsis'
        $projectTitle.ContextMenu=[Windows.Controls.ContextMenu]::new();$renameItem=[Windows.Controls.MenuItem]::new();$renameItem.Header=& $GetText 'gui_rename_project';$renameTarget='project-rename:'+ $projectName;Register-AtaraxiaGuiViewTarget $Port $renameTarget $renameItem;$projectForRename=$projectName;Register-AtaraxiaGuiViewAction $Port $renameTarget 'activate' {& $OnAction 'rename_project' $projectForRename}.GetNewClosure();$projectTitle.ContextMenu.Items.Add($renameItem)|Out-Null
        $promptItem=[Windows.Controls.MenuItem]::new();$promptItem.Header=& $GetText 'gui_edit_prompt';$promptTarget='project-prompt:'+ $projectName;Register-AtaraxiaGuiViewTarget $Port $promptTarget $promptItem;$projectForPrompt=$projectName;Register-AtaraxiaGuiViewAction $Port $promptTarget 'activate' {& $OnAction 'edit_project_prompt' $projectForPrompt}.GetNewClosure();$projectTitle.ContextMenu.Items.Add($promptItem)|Out-Null
        $deleteItem=[Windows.Controls.MenuItem]::new();$deleteItem.Header=& $GetText 'gui_delete_project';$deleteTarget='project-delete:'+ $projectName;Register-AtaraxiaGuiViewTarget $Port $deleteTarget $deleteItem;$projectForDelete=$projectName;Register-AtaraxiaGuiViewAction $Port $deleteTarget 'activate' {& $OnAction 'delete_project' $projectForDelete}.GetNewClosure();$projectTitle.ContextMenu.Items.Add($deleteItem)|Out-Null
        $header.Children.Add($projectTitle)|Out-Null
        $node.Header=$header

        $sessionList=[Windows.Controls.StackPanel]::new();$sessionList.Margin=[Windows.Thickness]::new(16,0,0,2);$sessions=@($project.sessions)
        foreach($session in $sessions){
            $button=[Windows.Controls.Button]::new();$button.Content=[string]$session.title;$button.Tag=$session;$button.HorizontalContentAlignment='Left';$button.Padding=[Windows.Thickness]::new(6,4,4,4);$button.Margin=[Windows.Thickness]::new(0,1,0,1);$button.SetResourceReference([Windows.Controls.Control]::ForegroundProperty,'PrimaryTextBrush');$button.Style=$Owner.Resources['IconButtonHover']
            $sessionCopy=$session;$projectCopy=$projectName;$target='session:'+ $projectName+':'+[string]$session.id;Register-AtaraxiaGuiViewTarget $Port $target $button;Register-AtaraxiaGuiViewAction $Port $target 'activate' {& $OnAction 'select_session' ([pscustomobject]@{project_name=$projectCopy;session=$sessionCopy})}.GetNewClosure();$null=New-AtaraxiaWpfProjectSessionContextMenu $button $projectName $session $Port $OnAction $GetText;$sessionList.Children.Add($button)|Out-Null
        }
        if($sessions.Count -eq 0){$empty=[Windows.Controls.TextBlock]::new();$empty.Text=& $GetText 'gui_no_sessions';$empty.SetResourceReference([Windows.Controls.TextBlock]::ForegroundProperty,'SecondaryTextBrush');$empty.Margin=[Windows.Thickness]::new(6,4,2,4);$sessionList.Children.Add($empty)|Out-Null}

        $node.Content=$sessionList
        $ProjectTreePanel.Children.Add($node)|Out-Null
        $null=$node.ApplyTemplate();$headerChrome=$node.Template.FindName('HeaderChrome',$node)
        if($null -ne $headerChrome){$newSessionForHeader=$newSession;$headerChrome.Add_MouseEnter({$newSessionForHeader.Visibility=[Windows.Visibility]::Visible}.GetNewClosure());$headerChrome.Add_MouseLeave({$newSessionForHeader.Visibility=[Windows.Visibility]::Hidden}.GetNewClosure())}
        $projectForExpand=$projectName;$projectExpandTarget='project-expand:'+ $projectName;Register-AtaraxiaGuiViewTarget $Port $projectExpandTarget $node;Register-AtaraxiaGuiViewAction $Port $projectExpandTarget 'expanded_change' {param($expanded)$ExpandedState[$projectForExpand]=[bool]$expanded}.GetNewClosure()
        if($null -ne $SmoothExpanderRegistry){Enable-AtaraxiaWpfSmoothExpander $node $Port $SmoothExpanderRegistry}
    }

    $RecentSessionsPanel.Children.Clear()
    $RecentSessionsTitle.Text=& $GetText 'gui_recent_sessions'
    $recent=@($ViewModel.recent_sessions)
    foreach($session in $recent){
        $button=[Windows.Controls.Button]::new();$button.Content=[string]$session.title;$button.Tag=$session;$button.HorizontalContentAlignment='Left';$button.Padding=[Windows.Thickness]::new(6,4,4,4);$button.Margin=[Windows.Thickness]::new(0,1,0,1);$button.SetResourceReference([Windows.Controls.Control]::ForegroundProperty,'PrimaryTextBrush');$button.Style=$Owner.Resources['IconButtonHover']
        $sessionCopy=$session;$target='recent-session:'+ [string]$session.id;Register-AtaraxiaGuiViewTarget $Port $target $button;Register-AtaraxiaGuiViewAction $Port $target 'activate' {& $OnAction 'select_session' ([pscustomobject]@{project_name=[string]$sessionCopy.project_name;session=$sessionCopy})}.GetNewClosure();$null=New-AtaraxiaWpfProjectSessionContextMenu $button ([string]$session.project_name) $session $Port $OnAction $GetText;$RecentSessionsPanel.Children.Add($button)|Out-Null
    }
    if($recent.Count -eq 0){$empty=[Windows.Controls.TextBlock]::new();$empty.Text=& $GetText 'gui_no_recent_sessions';$empty.SetResourceReference([Windows.Controls.TextBlock]::ForegroundProperty,'SecondaryTextBrush');$empty.Margin=[Windows.Thickness]::new(6,4,2,4);$RecentSessionsPanel.Children.Add($empty)|Out-Null}
    Set-AtaraxiaWpfAutomationName $RecentSessionsExpander ([string]$RecentSessionsTitle.Text)
    $RecentSessionsExpander.IsExpanded=$RecentSessionsExpanded
    if($null -ne $SmoothExpanderRegistry){Enable-AtaraxiaWpfSmoothExpander $RecentSessionsExpander $Port $SmoothExpanderRegistry;Register-AtaraxiaWpfSmoothExpanders $Owner $Port $SmoothExpanderRegistry}
}
