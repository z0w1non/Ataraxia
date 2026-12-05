Set-StrictMode -Version Latest

function Connect-AtaraxiaWpfSettingsSearch {
    param(
        [Parameter(Mandatory)][Windows.Controls.TextBox]$SearchBox,
        [Parameter(Mandatory)][Windows.Controls.TabControl]$GroupTabs,
        [Parameter(Mandatory)][scriptblock]$ResolveGroup,
        [scriptblock]$OnError = { param($ErrorRecord) }
    )
    if ($null -eq $SearchBox -or $null -eq $GroupTabs) { throw 'Settings search requires a text box and tab control.' }
    $eventState=[pscustomobject]@{pending=$false;query=''}
    $dispatcher=$GroupTabs.Dispatcher
    $applySearch={
        $query=[string]$eventState.query
        $eventState.pending=$false
        try {
            $group=[int](& $ResolveGroup $query)
            if($group -ge 0 -and $group -lt $GroupTabs.Items.Count){$GroupTabs.SelectedIndex=$group}
        } catch {
            try { & $OnError $_ } catch { }
        }
    }.GetNewClosure()
    $handler = {
        param($sender, $eventArgs)
        try {
            $eventState.query=[string]$sender.Text
            if($eventState.pending){return}
            $eventState.pending=$true
            if($dispatcher.HasShutdownStarted -or $dispatcher.HasShutdownFinished){$eventState.pending=$false;return}
            $null=$dispatcher.BeginInvoke([Windows.Threading.DispatcherPriority]::Background,[Action]$applySearch)
        } catch {
            $eventState.pending=$false
            try { & $OnError $_ } catch { }
        }
    }.GetNewClosure()
    $SearchBox.Add_TextChanged($handler)
}
