Set-StrictMode -Version Latest

function Set-AtaraxiaWpfThemeResources([System.Collections.IDictionary]$Resources,[object]$Palette,[scriptblock]$CreateBrush) {
    if($null -eq $Resources){throw 'WPF theme resource dictionary is required.'}
    if($null -eq $Palette){throw 'A validated theme palette is required.'}
    if($CreateBrush -isnot [scriptblock]){throw 'Theme brush factory must be provided.'}
    $keys=@{app_background='AppBackgroundBrush';surface='SurfaceBrush';panel='PanelBrush';drawer='DrawerBrush';primary_text='PrimaryTextBrush';secondary_text='SecondaryTextBrush';border='BorderBrush';accent='AccentBrush';accent_text='AccentTextBrush';icon='IconBrush';icon_hover='IconHoverBrush';accent_icon_hover='AccentIconHoverBrush'}
    foreach($name in $keys.Keys){$property=$Palette.PSObject.Properties[[string]$name];if($null -eq $property){throw "Theme palette is missing '$name'."};$resourceKey=[string]$keys[$name];$Resources[$resourceKey]=& $CreateBrush ([string]$property.Value)}
}

function Set-AtaraxiaWpfConversationFontScale([System.Windows.Window]$Window,[int]$ScalePercent) {
    if($null -eq $Window){throw 'A WPF window is required for conversation font scaling.'}
    $sizes=Get-AtaraxiaGuiDisplayFontSizes $ScalePercent
    $Window.Resources['ConversationBodyFontSize']=[double]$sizes.body_font_size
    $Window.Resources['ConversationHeadingFontSize']=[double]$sizes.heading_font_size
    $slider=$Window.FindName('ConversationFontScaleSlider');$value=$Window.FindName('ConversationFontScaleValue')
    if($null -ne $slider){$slider.Value=$sizes.scale_percent}
    if($null -ne $value){$value.Text=('{0}%' -f $sizes.scale_percent)}
    return $sizes
}

function Set-AtaraxiaWpfConversationWidth([System.Windows.Window]$Window,[int]$WidthPercent) {
    if($null -eq $Window){throw 'A WPF window is required for conversation width.'}
    if($WidthPercent -lt 25 -or $WidthPercent -gt 100 -or $WidthPercent % 5 -ne 0){throw 'Conversation width must be 25 to 100 percent in five point steps.'}
    $scroll=$Window.FindName('ConversationScrollViewer');$conversation=$Window.FindName('Conversation');$slider=$Window.FindName('ConversationWidthSlider');$value=$Window.FindName('ConversationWidthValue')
    if($null -eq $scroll -or $null -eq $conversation){throw 'Conversation width controls are unavailable.'}
    $available=[double]$scroll.ViewportWidth
    if($available -le 0){$available=[double]$conversation.ActualWidth}
    if($available -le 0){$available=[math]::Max(1.0,[double]$scroll.ActualWidth-[double]$scroll.Padding.Left-[double]$scroll.Padding.Right)}
    $maximum=[math]::Max(1.0,[math]::Round($available*$WidthPercent/100.0,1))
    $updated=0
    for($index=0;$index -lt $conversation.Items.Count;$index++){$container=$conversation.ItemContainerGenerator.ContainerFromIndex($index);if($null -eq $container){continue};$bubble=$conversation.ItemTemplate.FindName('ConversationBubble',$container);if($null -ne $bubble){$bubble.MaxWidth=$maximum;$updated++}}
    if($null -ne $slider){$slider.Value=$WidthPercent};if($null -ne $value){$value.Text=('{0}%' -f $WidthPercent)}
    return [pscustomobject][ordered]@{width_percent=$WidthPercent;available_width=$available;max_width=$maximum;updated_items=$updated}
}

function Set-AtaraxiaWpfProgressMotion([System.Windows.Window]$Window,[bool]$IsRunning,[bool]$ReduceMotion) {
    if($null -eq $Window){throw 'A WPF window is required for workflow progress motion.'}
    $progress=$Window.FindName('Progress');if($null -eq $progress){throw 'Workflow progress control is unavailable.'}
    $hide=$IsRunning -and $ReduceMotion
    $progress.IsIndeterminate=$IsRunning -and -not $ReduceMotion
    $progress.Visibility=if($hide){[Windows.Visibility]::Collapsed}else{[Windows.Visibility]::Visible}
    return [pscustomobject][ordered]@{running=$IsRunning;reduce_motion=$ReduceMotion;animated=[bool]$progress.IsIndeterminate;visible=($progress.Visibility -eq [Windows.Visibility]::Visible)}
}

function Set-AtaraxiaWpfReducedMotion([System.Windows.Window]$Window,[bool]$ReduceMotion,[bool]$IsRunning) {
    if($null -eq $Window){throw 'A WPF window is required for reduced motion.'}
    $progressResult=Set-AtaraxiaWpfProgressMotion $Window $IsRunning $ReduceMotion
    if($ReduceMotion){
        $pending=[Collections.Generic.Stack[Windows.DependencyObject]]::new();$pending.Push($Window)
        while($pending.Count -gt 0){$node=$pending.Pop();if($node -is [Windows.Controls.Expander]){$node.ApplyTemplate();$clip=$node.Template.FindName('ExpandClip',$node);if($null -ne $clip){$clip.BeginAnimation([Windows.FrameworkElement]::HeightProperty,$null);$clip.BeginAnimation([Windows.UIElement]::OpacityProperty,$null);if($node.IsExpanded){$clip.Visibility=[Windows.Visibility]::Visible;$clip.Height=[double]::NaN;$clip.Opacity=1}else{$clip.Visibility=[Windows.Visibility]::Collapsed;$clip.Height=0;$clip.Opacity=0}}};try{$count=[Windows.Media.VisualTreeHelper]::GetChildrenCount($node)}catch{continue};for($index=0;$index -lt $count;$index++){$child=[Windows.Media.VisualTreeHelper]::GetChild($node,$index);if($null -ne $child){$pending.Push($child)}}}
    }
    return [pscustomobject][ordered]@{reduced_motion=$ReduceMotion;progress=$progressResult}
}
