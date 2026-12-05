Set-StrictMode -Version Latest

function New-AtaraxiaWpfModelParameterControls {
    param(
        [Parameter(Mandatory)][Windows.Controls.Panel]$Panel,
        [Parameter(Mandatory)][object[]]$Definitions,
        [Parameter(Mandatory)][object]$Values,
        [Parameter(Mandatory)][object]$Port,
        [Parameter(Mandatory)][Windows.Window]$Owner,
        [Parameter(Mandatory)][scriptblock]$GetText,
        [Parameter(Mandatory)][scriptblock]$OnDirty,
        [Parameter(Mandatory)][scriptblock]$OnSave,
        [Parameter(Mandatory)][scriptblock]$GetInputResult,
        [Parameter(Mandatory)][scriptblock]$GetStepValue
    )
    $Panel.Children.Clear();$controls=@{}
    $numericPanel=[Windows.Controls.WrapPanel]::new();$Panel.Children.Add($numericPanel)|Out-Null
    $layoutHandler={param($sender,$eventArgs)$available=[double]$sender.ActualWidth;if($available -le 0){return};$columns=if($available -ge 760){2.0}else{1.0};$gap=12.0;$sender.ItemWidth=[Math]::Max(260.0,($available-$gap*($columns-1))/$columns)}.GetNewClosure()
    $numericPanel.Add_SizeChanged($layoutHandler)
    foreach($definition in $Definitions){
        $row=[Windows.Controls.Grid]::new();$row.Margin=[Windows.Thickness]::new(0,3,6,3);$row.ColumnDefinitions.Add([Windows.Controls.ColumnDefinition]::new());$row.ColumnDefinitions.Add([Windows.Controls.ColumnDefinition]::new());$row.ColumnDefinitions[0].Width=[Windows.GridLength]::new(145);$row.ColumnDefinitions[1].Width=[Windows.GridLength]::new(1,[Windows.GridUnitType]::Star)
        $labelHost=[Windows.Controls.StackPanel]::new();$labelHost.Orientation='Horizontal';$labelHost.VerticalAlignment='Center'
        $label=[Windows.Controls.TextBlock]::new();$label.Text=[string](& $GetText $definition.label_key);$label.VerticalAlignment='Center';$labelHost.Children.Add($label)|Out-Null
        $label.ToolTip=& $GetText $definition.help_key
        if($definition.kind -ne 'string'){[Windows.Controls.Grid]::SetColumn($labelHost,0);$row.Children.Add($labelHost)|Out-Null}
        $value=if($null -ne $Values.PSObject.Properties[$definition.key]){$Values.($definition.key)}elseif($definition.kind -eq 'string'){''}elseif($definition.key -eq 'context_size'){8192}elseif($definition.key -eq 'max_tokens'){1024}else{0}
        if($definition.kind -eq 'number'){
            $controlHost=[Windows.Controls.Grid]::new();$hasSlider=$null -ne $definition.slider_step;$isSeed=([string]$definition.key -ceq 'seed');$inputWidth=if($null -ne $definition.PSObject.Properties['input_width']){[double]$definition.input_width}else{74.0};$numericColumnWidth=130.0
            $controlHost.ColumnDefinitions.Add([Windows.Controls.ColumnDefinition]::new());$controlHost.ColumnDefinitions.Add([Windows.Controls.ColumnDefinition]::new());$controlHost.ColumnDefinitions[0].Width=[Windows.GridLength]::new(1,[Windows.GridUnitType]::Star);$controlHost.ColumnDefinitions[1].Width=[Windows.GridLength]::new($numericColumnWidth)
            $slider=$null;$sliderTarget=$null
            if($hasSlider){
                $slider=[Windows.Controls.Slider]::new();$slider.Minimum=$definition.min;$slider.Maximum=$definition.max;$slider.SmallChange=$definition.slider_step;$slider.LargeChange=$definition.slider_step;$slider.TickFrequency=$definition.slider_step;$slider.IsSnapToTickEnabled=$true;$slider.Value=[Math]::Max($definition.min,[Math]::Min($definition.max,[double]$value));$slider.VerticalAlignment='Center';Set-AtaraxiaWpfAutomationName $slider ([string](& $GetText $definition.label_key));[Windows.Controls.Grid]::SetColumn($slider,0);$controlHost.Children.Add($slider)|Out-Null
                $numericHost=[Windows.Controls.Grid]::new();$numericHost.Width=$inputWidth+18+$(if($isSeed){28}else{0});$numericHost.HorizontalAlignment='Right';if($isSeed){$numericHost.ColumnDefinitions.Add([Windows.Controls.ColumnDefinition]::new());$numericHost.ColumnDefinitions[0].Width=[Windows.GridLength]::new(28);$numericHost.ColumnDefinitions.Add([Windows.Controls.ColumnDefinition]::new());$numericHost.ColumnDefinitions[1].Width=[Windows.GridLength]::new($inputWidth);$numericHost.ColumnDefinitions.Add([Windows.Controls.ColumnDefinition]::new());$numericHost.ColumnDefinitions[2].Width=[Windows.GridLength]::new(18)}else{$numericHost.ColumnDefinitions.Add([Windows.Controls.ColumnDefinition]::new());$numericHost.ColumnDefinitions[0].Width=[Windows.GridLength]::new($inputWidth);$numericHost.ColumnDefinitions.Add([Windows.Controls.ColumnDefinition]::new());$numericHost.ColumnDefinitions[1].Width=[Windows.GridLength]::new(18)}
                $sliderTarget='parameter-slider:'+ [string]$definition.key;Register-AtaraxiaGuiViewTarget $Port $sliderTarget $slider
            }else{$numericHost=[Windows.Controls.Grid]::new();$numericHost.Width=$inputWidth+18+$(if($isSeed){28}else{0});$numericHost.HorizontalAlignment='Right';if($isSeed){$numericHost.ColumnDefinitions.Add([Windows.Controls.ColumnDefinition]::new());$numericHost.ColumnDefinitions[0].Width=[Windows.GridLength]::new(28);$numericHost.ColumnDefinitions.Add([Windows.Controls.ColumnDefinition]::new());$numericHost.ColumnDefinitions[1].Width=[Windows.GridLength]::new($inputWidth);$numericHost.ColumnDefinitions.Add([Windows.Controls.ColumnDefinition]::new());$numericHost.ColumnDefinitions[2].Width=[Windows.GridLength]::new(18)}else{$numericHost.ColumnDefinitions.Add([Windows.Controls.ColumnDefinition]::new());$numericHost.ColumnDefinitions[0].Width=[Windows.GridLength]::new($inputWidth);$numericHost.ColumnDefinitions.Add([Windows.Controls.ColumnDefinition]::new());$numericHost.ColumnDefinitions[1].Width=[Windows.GridLength]::new(18)}}
            $inputColumn=if($isSeed){1}else{0};$spinColumn=if($isSeed){2}else{1}
            $initialNumber=if($hasSlider){[double]$slider.Value}else{[double]$value};$input=[Windows.Controls.TextBox]::new();$input.Text=$initialNumber.ToString([string]$definition.format,[Globalization.CultureInfo]::InvariantCulture);$input.SetValue([Windows.Automation.AutomationProperties]::NameProperty,[string](& $GetText $definition.label_key));$input.MinLines=1;$input.MaxLines=1;$input.AcceptsReturn=$false;$input.TextWrapping='NoWrap';$input.VerticalScrollBarVisibility='Disabled';$input.MinWidth=$inputWidth;$input.Width=$inputWidth;$input.VerticalContentAlignment='Center';[Windows.Controls.Grid]::SetColumn($input,$inputColumn);$numericHost.Children.Add($input)|Out-Null
            $spinButtons=[Windows.Controls.StackPanel]::new();$spinButtons.Orientation='Vertical';$spinButtons.VerticalAlignment='Center';[Windows.Controls.Grid]::SetColumn($spinButtons,$spinColumn);$numericHost.Children.Add($spinButtons)|Out-Null
            if($hasSlider){$slider.Tag=[pscustomobject]@{input=$input;definition=$definition;increase_button=$null;decrease_button=$null};$input.Tag=$slider}else{$input.Tag=[pscustomobject]@{definition=$definition;increase_button=$null;decrease_button=$null;seed_button=$null}}
            if($isSeed){$diceButton=[Windows.Controls.Button]::new();$diceButton.Width=28;$diceButton.Height=28;$diceButton.Padding=[Windows.Thickness]::new(4);$diceButton.ToolTip=& $GetText 'gui_param_seed_auto';Set-AtaraxiaWpfAutomationName $diceButton ([string]$diceButton.ToolTip);$diceButton.Style=$Owner.Resources['IconButtonHover'];$diceIcon=[Windows.Shapes.Path]::new();$diceButton.Content=$diceIcon;Set-AtaraxiaWpfPathIcon $diceIcon $projectRoot 'dice';$diceButton.Tag=$input;$input.Tag.seed_button=$diceButton;$seedTarget='parameter-seed-reset';Register-AtaraxiaGuiViewTarget $Port $seedTarget $diceButton;Register-AtaraxiaGuiViewAction $Port $seedTarget 'activate' {param($sender,$eventArgs)$sender.Tag.Text='-1'}.GetNewClosure();[Windows.Controls.Grid]::SetColumn($diceButton,0);$numericHost.Children.Add($diceButton)|Out-Null}
            foreach($spin in @(@{direction=1;geometry='M4,12 L10,6 L16,12';tooltip_key='gui_param_increase';name='increase'},@{direction=-1;geometry='M4,8 L10,14 L16,8';tooltip_key='gui_param_decrease';name='decrease'})){
                $button=[Windows.Controls.Button]::new();$button.Width=18;$button.Height=14;$button.Padding=[Windows.Thickness]::new(0);$button.BorderThickness=[Windows.Thickness]::new(0);$button.Focusable=$false;$button.IsTabStop=$false;$button.ToolTip=& $GetText $spin.tooltip_key;Set-AtaraxiaWpfAutomationName $button ([string]$button.ToolTip);$button.Style=$Owner.Resources['IconButtonHover']
                $arrow=[Windows.Shapes.Path]::new();$arrow.Data=[Windows.Media.Geometry]::Parse([string]$spin.geometry);$arrow.Width=10;$arrow.Height=8;$arrow.Stretch='Uniform';$arrow.Stroke=$Owner.Resources['IconBrush'];$arrow.StrokeThickness=1.5;$arrow.StrokeStartLineCap='Round';$arrow.StrokeEndLineCap='Round';$arrow.StrokeLineJoin='Round';$button.Content=$arrow
                $button.Tag=[pscustomobject]@{slider=$slider;input=$input;key=[string]$definition.key;direction=[int]$spin.direction};$buttonTarget='parameter-spin:'+ [string]$definition.key+':'+[string]$spin.name;Register-AtaraxiaGuiViewTarget $Port $buttonTarget $button;$spinButtons.Children.Add($button)|Out-Null
                Register-AtaraxiaGuiViewAction $Port $buttonTarget 'activate' {param($sender,$eventArgs)$binding=$sender.Tag;$current=if($null -ne $binding.slider){[double]$binding.slider.Value}else{[double](& $GetInputResult $binding.key $binding.input.Text).value};$next=& $GetStepValue $binding.key $current $binding.direction;if($null -ne $binding.slider){$binding.slider.Value=$next;$binding.input.Text=([double]$binding.slider.Value).ToString([string]$binding.slider.Tag.definition.format,[Globalization.CultureInfo]::InvariantCulture)}else{$binding.input.Text=([double]$next).ToString([string]$binding.input.Tag.definition.format,[Globalization.CultureInfo]::InvariantCulture);& $OnDirty}}.GetNewClosure()
                $buttonSlot=if($hasSlider){$slider.Tag}else{$input.Tag};if($spin.name -eq 'increase'){$buttonSlot.increase_button=$button}else{$buttonSlot.decrease_button=$button}
            }
            if($hasSlider){[Windows.Controls.Grid]::SetColumn($numericHost,1);$controlHost.Children.Add($numericHost)|Out-Null}
            if($hasSlider){Register-AtaraxiaGuiViewAction $Port $sliderTarget 'value_change' {param($sender,$eventArgs)$binding=$sender.Tag;$binding.input.Text=([double]$sender.Value).ToString([string]$binding.definition.format,[Globalization.CultureInfo]::InvariantCulture)}.GetNewClosure()}
            $inputTarget='parameter-input:'+ [string]$definition.key;Register-AtaraxiaGuiViewTarget $Port $inputTarget $input
            Register-AtaraxiaGuiViewAction $Port $inputTarget 'text_change' {param($sender,$eventArgs)$model=if($hasSlider){$sender.Tag.Tag.definition}else{$sender.Tag.definition};$inputResult=& $GetInputResult ([string]$model.key) $sender.Text;if($inputResult.valid){$sender.BorderBrush=[Windows.Media.Brushes]::Gray;& $OnDirty;if($hasSlider){$slider=$sender.Tag;$normalized=[double]$inputResult.value;if([Math]::Abs($slider.Value-$normalized) -gt [double]::Epsilon){$slider.Value=$normalized}}}else{$sender.BorderBrush=[Windows.Media.Brushes]::Red}}.GetNewClosure()
            Register-AtaraxiaGuiViewAction $Port $inputTarget 'lost_focus' {& $OnSave}.GetNewClosure()
            $controls[$definition.key]=$input;$panelControl=if($hasSlider){$controlHost}else{$numericHost}
        }else{
            $input=[Windows.Controls.TextBox]::new();$input.Text=if($definition.key -eq 'stop'){@($value) -join "`r`n"}else{[string]$value};$input.SetValue([Windows.Automation.AutomationProperties]::NameProperty,[string](& $GetText $definition.label_key));$input.AcceptsReturn=$true;$input.TextWrapping='Wrap';$input.VerticalScrollBarVisibility='Auto';$input.SetResourceReference([Windows.Controls.Control]::BackgroundProperty,'SurfaceBrush');$input.SetResourceReference([Windows.Controls.Control]::ForegroundProperty,'PrimaryTextBrush');$input.SetResourceReference([Windows.Controls.Control]::BorderBrushProperty,'BorderBrush');$inputTarget='parameter-input:'+ [string]$definition.key;Register-AtaraxiaGuiViewTarget $Port $inputTarget $input
            Register-AtaraxiaGuiViewAction $Port $inputTarget 'text_change' {param($sender,$eventArgs)& $OnDirty}.GetNewClosure();Register-AtaraxiaGuiViewAction $Port $inputTarget 'lost_focus' {& $OnSave}.GetNewClosure();$controls[$definition.key]=$input;$panelControl=$input
        }
        if($definition.kind -eq 'string'){
            $stopBlock=[Windows.Controls.StackPanel]::new();$stopBlock.Margin=[Windows.Thickness]::new(0,8,6,3);$stopBlock.Children.Add($labelHost)|Out-Null;$input.MinLines=3;$input.MaxLines=10;$stopBlock.Children.Add($input)|Out-Null;$Panel.Children.Add($stopBlock)|Out-Null
        }else{
            [Windows.Controls.Grid]::SetColumn($panelControl,1);$row.Children.Add($panelControl)|Out-Null;$numericPanel.Children.Add($row)|Out-Null
        }
    }
    return $controls
}

