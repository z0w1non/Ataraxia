Set-StrictMode -Version Latest

function New-AtaraxiaWpfExpandedComposerDialog([Windows.Window]$Owner,[string]$Title,[string]$CloseLabel,[string]$ComposerLabel,[string]$InitialText,[scriptblock]$OnChange) {
    if($null -eq $Owner -or @($Title,$CloseLabel,$ComposerLabel|Where-Object{[string]::IsNullOrWhiteSpace([string]$_)}).Count -gt 0 -or $OnChange -isnot [scriptblock]){throw 'Expanded composer requires an owner, localized labels, and an injected draft callback.'}
    if($null -eq (Get-Command New-AtaraxiaDialogWindow -ErrorAction SilentlyContinue)){throw 'The shared dialog template adapter is required for expanded composition.'}
    $shell=New-AtaraxiaDialogWindow $Owner $Title 'dialog-question' 760 620 $CloseLabel ''
    $shell.parts.primary.IsDefault=$false;$shell.parts.primary.IsCancel=$true
    $editor=[Windows.Controls.TextBox]::new();$editor.Name='ExpandedComposerText';$editor.Text=$InitialText;$editor.MinLines=10;$editor.MaxLength=60000;$editor.AcceptsReturn=$true;$editor.TextWrapping=[Windows.TextWrapping]::Wrap;$editor.VerticalScrollBarVisibility=[Windows.Controls.ScrollBarVisibility]::Auto;$editor.HorizontalScrollBarVisibility=[Windows.Controls.ScrollBarVisibility]::Disabled;$editor.SetValue([Windows.Automation.AutomationProperties]::NameProperty,$ComposerLabel);$editor.SetResourceReference([Windows.Controls.Control]::StyleProperty,[Windows.Controls.TextBox])
    $shell.parts.body.Content=$editor
    $editor.Add_TextChanged({& $OnChange ([string]$editor.Text)}.GetNewClosure())
    $close={ $shell.window.Close() }.GetNewClosure();$shell.parts.primary.Add_Click($close);$shell.parts.close.Add_Click($close)
    $shell.window.Add_PreviewKeyDown({param($sender,$eventArgs)if($eventArgs.Key -eq [Windows.Input.Key]::Escape){$shell.window.Close();$eventArgs.Handled=$true}}.GetNewClosure())
    return [pscustomobject]@{window=$shell.window;parts=$shell.parts;editor=$editor}
}
