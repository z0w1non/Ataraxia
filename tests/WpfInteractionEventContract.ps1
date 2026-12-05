Set-StrictMode -Version Latest

function Invoke-WpfViewPortInputEventContract([Windows.Threading.Dispatcher]$Dispatcher) {
    $events=[System.Collections.Generic.List[object]]::new()
    $keyboardState=[pscustomobject]@{Modifiers=[Windows.Input.ModifierKeys]::None}
    $step='control construction'
    $result=$null
    try {
        $button=[Windows.Controls.Button]::new()
        $selector=[Windows.Controls.ComboBox]::new();$selector.ItemsSource=@('first','second')
        $input=[Windows.Controls.TextBox]::new()
        $sized=[Windows.Controls.Border]::new()
        $slider=[Windows.Controls.Slider]::new()
        $focus=[Windows.Controls.TextBox]::new()
        $expander=[Windows.Controls.Expander]::new()
        $scroll=[Windows.Controls.ScrollViewer]::new();$scroll.Content=[Windows.Controls.Border]::new();$scroll.Content.Height=600
        $closeWindow=[Windows.Window]::new()
        $contentWindow=[Windows.Window]::new()
        $eventSource=$null
        $controls=@{button=$button;selector=$selector;input=$input;sized=$sized;slider=$slider;focus=$focus;expander=$expander;scroll=$scroll;close_window=$closeWindow;content_window=$contentWindow;dispatcher=$Dispatcher}
        $port=New-AtaraxiaWpfGuiViewPort -Controls $controls -InputHeightCalculator {param($Lines,$FontSize,$Padding,$Minimum,$Maximum)[double]$Minimum}
        foreach($pair in @(@('button','activate'),@('selector','selection_change'),@('input','text_change'),@('sized','size_change'),@('slider','value_change'),@('focus','lost_focus'),@('expander','expanded_change'),@('scroll','scroll'),@('close_window','close'),@('content_window','content_ready'))){$capturedAction=[string]$pair[1];$handler={param($First,$Second)$events.Add([pscustomobject]@{action=$capturedAction;first=$First;second=$Second})|Out-Null}.GetNewClosure();Register-AtaraxiaGuiViewAction $port ([string]$pair[0]) ([string]$pair[1]) $handler}

        $step='activate event';$null=$button.RaiseEvent([Windows.RoutedEventArgs]::new([Windows.Controls.Primitives.ButtonBase]::ClickEvent))
        $step='selection event';$selector.SelectedIndex=1
        $step='text event';$input.Text='changed'
        $step='size event';$sized.Measure([Windows.Size]::new(80,30));$sized.Arrange([Windows.Rect]::new(0,0,80,30));$sized.Width=140;$sized.Measure([Windows.Size]::new(140,30));$sized.Arrange([Windows.Rect]::new(0,0,140,30));$sized.UpdateLayout()
        $step='value event';$slider.Minimum=0;$slider.Maximum=10;$slider.Value=3
        $step='lost-focus event';$null=$focus.RaiseEvent([Windows.RoutedEventArgs]::new([Windows.Input.FocusManager]::LostFocusEvent))
        $step='expanded and collapsed events';$expander.IsExpanded=$true;$expander.IsExpanded=$false
        $step='scroll event';$scroll.Measure([Windows.Size]::new(100,100));$scroll.Arrange([Windows.Rect]::new(0,0,100,100));$scroll.UpdateLayout();$scrollEventConstructor=[Windows.Controls.ScrollChangedEventArgs].GetConstructors([Reflection.BindingFlags]'Instance,Public,NonPublic')[0];$scrollEvent=$scrollEventConstructor.Invoke(@([Windows.Vector]::new(0,100),[Windows.Vector]::new(0,100),[Windows.Size]::new(100,600),[Windows.Vector]::new(0,0),[Windows.Size]::new(100,100),[Windows.Vector]::new(0,100)));$scrollEvent.RoutedEvent=[Windows.Controls.ScrollViewer]::ScrollChangedEvent;$null=$scroll.RaiseEvent($scrollEvent)
        $step='closing event';$closeWindow.Close()
        $step='content-rendered event';$renderMethod=[Windows.Window].GetMethod('OnContentRendered',[Reflection.BindingFlags]'Instance,NonPublic');$null=$renderMethod.Invoke($contentWindow,@([EventArgs]::Empty))
        $plainSubmitAction=Resolve-AtaraxiaGuiComposerKeyAction 'Enter' 'None';$submitAction=Resolve-AtaraxiaGuiComposerKeyAction 'Enter' 'Control';$formatAction=Resolve-AtaraxiaGuiMarkdownShortcut 'B' 'Control';$shortcutAction=Resolve-AtaraxiaGuiWindowShortcut 'N' 'Control';$plainSubmitCount=if($plainSubmitAction -eq 'submit'){1}else{0}
        $result=[pscustomobject]@{events=@($events.ToArray());plain_submit_count=$plainSubmitCount;submit_action=$submitAction;format_action=$formatAction;shortcut_action=$shortcutAction;window_visible=($closeWindow.IsVisible -or $contentWindow.IsVisible)}
    } catch { throw "WPF View Port input-event emulation failed at '$step': $($_.Exception.ToString())" } finally {if($null -ne $eventSource){$eventSource.Dispose()}}
    $script:WpfInteractionEventContractResult=$result
}
