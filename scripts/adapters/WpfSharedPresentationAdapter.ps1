Set-StrictMode -Version Latest

function Initialize-AtaraxiaWpfTooltipDefaults {
    $initialized = Get-Variable -Name ataraxiaTooltipDefaultsInitialized -Scope Script -ErrorAction SilentlyContinue
    if ($null -ne $initialized -and [bool]$initialized.Value) { return }
    $properties = @(
        @{ property = [Windows.Controls.ToolTipService]::PlacementProperty; value = [Windows.Controls.Primitives.PlacementMode]::Right },
        @{ property = [Windows.Controls.ToolTipService]::HorizontalOffsetProperty; value = [double]10 },
        @{ property = [Windows.Controls.ToolTipService]::VerticalOffsetProperty; value = [double]0 },
        @{ property = [Windows.Controls.ToolTipService]::InitialShowDelayProperty; value = [int]0 },
        @{ property = [Windows.Controls.ToolTipService]::BetweenShowDelayProperty; value = [int]0 },
        @{ property = [Windows.Controls.ToolTipService]::ShowDurationProperty; value = [int]30000 }
    )
    foreach ($entry in $properties) {
        try {
            $metadata = [Windows.FrameworkPropertyMetadata]::new($entry.value)
            $entry.property.OverrideMetadata([Windows.FrameworkElement], $metadata)
        } catch [InvalidOperationException] {
            $actual = $entry.property.GetMetadata([Windows.FrameworkElement]).DefaultValue
            if ($actual -ne $entry.value) { throw "Ataraxia tooltip policy conflicts with existing framework metadata for $($entry.property.Name)." }
        }
    }
    $script:ataraxiaTooltipDefaultsInitialized = $true
}

function Set-AtaraxiaWpfSharedMenuPresentation {
    param(
        [Parameter(Mandatory)][Windows.Controls.ContextMenu]$Menu,
        [Parameter(Mandatory)][Windows.FrameworkElement]$Owner
    )
    if ($null -eq $Menu -or $null -eq $Owner) { throw 'Shared context menu presentation requires a menu and its owning element.' }
    $contextMenuStyle = $Owner.TryFindResource([Windows.Controls.ContextMenu])
    $menuItemStyle = $Owner.TryFindResource([Windows.Controls.MenuItem])
    if ($null -eq $contextMenuStyle -or $null -eq $menuItemStyle) { throw 'The owner does not expose Ataraxia shared context menu and menu item styles.' }
    $Menu.Style = $contextMenuStyle
    if (-not @($Menu.Resources.MergedDictionaries | Where-Object { [object]::ReferenceEquals($_, $Owner.Resources) }).Count) {
        $Menu.Resources.MergedDictionaries.Add($Owner.Resources)
    }
    $pending = [System.Collections.Generic.Stack[object]]::new()
    foreach ($item in $Menu.Items) { $pending.Push($item) }
    while ($pending.Count -gt 0) {
        $item = $pending.Pop()
        if ($item -is [Windows.Controls.MenuItem]) {
            $item.Style = $menuItemStyle
            if ($item.HasItems) { foreach ($child in $item.Items) { $pending.Push($child) } }
        } elseif ($item -is [Windows.Controls.Separator]) {
            $separatorStyle = $Owner.TryFindResource([Windows.Controls.Separator])
            if ($null -ne $separatorStyle) { $item.Style = $separatorStyle }
        }
    }
}
