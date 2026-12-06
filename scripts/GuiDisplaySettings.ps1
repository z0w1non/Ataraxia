Set-StrictMode -Version Latest

function Get-AtaraxiaGuiDisplayFontSizes([int]$ScalePercent) {
    if($ScalePercent -lt 80 -or $ScalePercent -gt 140 -or $ScalePercent % 10 -ne 0){throw 'GUI font scale must be an 80 to 140 percent value in ten point steps.'}
    $scale=[double]$ScalePercent/100.0
    return [pscustomobject][ordered]@{scale_percent=$ScalePercent;body_font_size=[math]::Round(14.0*$scale,1);heading_font_size=[math]::Round(14.0*$scale,1)}
}

function New-AtaraxiaGuiDisplaySettings([object]$SavedScale=$null,[object]$SavedWidth=$null,[object]$SavedReducedMotion=$false,[object]$SavedAutoScroll=$true) {
    $scale=100
    if($null -ne $SavedScale){$parsed=0;if($SavedScale -isnot [bool] -and [int]::TryParse([string]$SavedScale,[ref]$parsed) -and $parsed -ge 80 -and $parsed -le 140 -and $parsed % 10 -eq 0){$scale=$parsed}}
    $width=100
    if($null -ne $SavedWidth){$parsed=0;if($SavedWidth -isnot [bool] -and [int]::TryParse([string]$SavedWidth,[ref]$parsed) -and $parsed -ge 25 -and $parsed -le 100 -and $parsed % 5 -eq 0){$width=$parsed}}
    $reducedMotion=$false;if($SavedReducedMotion -is [bool]){$reducedMotion=[bool]$SavedReducedMotion}
    $autoScroll=$true;if($SavedAutoScroll -is [bool]){$autoScroll=[bool]$SavedAutoScroll}
    return [pscustomobject][ordered]@{scale_percent=$scale;width_percent=$width;reduce_motion=$reducedMotion;auto_scroll=$autoScroll}
}

function Set-AtaraxiaGuiDisplayScale([object]$State,[object]$Scale,[scriptblock]$SavePreference) {
    if($null -eq $State -or $null -eq $State.PSObject.Properties['scale_percent']){throw 'GUI display state is required.'}
    if($SavePreference -isnot [scriptblock]){throw 'GUI display settings require a persistence adapter.'}
    $parsed=0
    if($Scale -is [bool] -or -not [int]::TryParse([string]$Scale,[ref]$parsed) -or $parsed -lt 80 -or $parsed -gt 140 -or $parsed % 10 -ne 0){return [pscustomobject][ordered]@{accepted=$false;changed=$false;state=$State}}
    if([int]$State.scale_percent -eq $parsed){return [pscustomobject][ordered]@{accepted=$true;changed=$false;state=$State}}
    $null=Get-AtaraxiaGuiDisplayFontSizes $parsed
    & $SavePreference $parsed
    $width=if($null -ne $State.PSObject.Properties['width_percent']){[int]$State.width_percent}else{100};$reduceMotion=if($null -ne $State.PSObject.Properties['reduce_motion']){[bool]$State.reduce_motion}else{$false};$autoScroll=if($null -ne $State.PSObject.Properties['auto_scroll']){[bool]$State.auto_scroll}else{$true}
    $next=[pscustomobject][ordered]@{scale_percent=$parsed;width_percent=$width;reduce_motion=$reduceMotion;auto_scroll=$autoScroll}
    return [pscustomobject][ordered]@{accepted=$true;changed=$true;state=$next}
}

function Set-AtaraxiaGuiDisplayWidth([object]$State,[object]$Width,[scriptblock]$SavePreference) {
    if($null -eq $State -or $null -eq $State.PSObject.Properties['scale_percent']){throw 'GUI display state is required.'}
    if($SavePreference -isnot [scriptblock]){throw 'GUI display settings require a persistence adapter.'}
    $parsed=0
    if($Width -is [bool] -or -not [int]::TryParse([string]$Width,[ref]$parsed) -or $parsed -lt 25 -or $parsed -gt 100 -or $parsed % 5 -ne 0){return [pscustomobject][ordered]@{accepted=$false;changed=$false;state=$State}}
    $current=if($null -ne $State.PSObject.Properties['width_percent']){[int]$State.width_percent}else{100}
    if($current -eq $parsed){return [pscustomobject][ordered]@{accepted=$true;changed=$false;state=$State}}
    & $SavePreference $parsed
    $reduceMotion=if($null -ne $State.PSObject.Properties['reduce_motion']){[bool]$State.reduce_motion}else{$false};$autoScroll=if($null -ne $State.PSObject.Properties['auto_scroll']){[bool]$State.auto_scroll}else{$true}
    $next=[pscustomobject][ordered]@{scale_percent=[int]$State.scale_percent;width_percent=$parsed;reduce_motion=$reduceMotion;auto_scroll=$autoScroll}
    return [pscustomobject][ordered]@{accepted=$true;changed=$true;state=$next}
}

function Set-AtaraxiaGuiReducedMotion([object]$State,[object]$Value,[scriptblock]$SavePreference) {
    if($null -eq $State -or $null -eq $State.PSObject.Properties['scale_percent']){throw 'GUI display state is required.'}
    if($SavePreference -isnot [scriptblock]){throw 'GUI display settings require a persistence adapter.'}
    if($Value -isnot [bool]){return [pscustomobject][ordered]@{accepted=$false;changed=$false;state=$State}}
    $current=if($null -ne $State.PSObject.Properties['reduce_motion']){[bool]$State.reduce_motion}else{$false}
    if($current -eq [bool]$Value){return [pscustomobject][ordered]@{accepted=$true;changed=$false;state=$State}}
    & $SavePreference ([bool]$Value)
    $width=if($null -ne $State.PSObject.Properties['width_percent']){[int]$State.width_percent}else{100};$autoScroll=if($null -ne $State.PSObject.Properties['auto_scroll']){[bool]$State.auto_scroll}else{$true}
    $next=[pscustomobject][ordered]@{scale_percent=[int]$State.scale_percent;width_percent=$width;reduce_motion=[bool]$Value;auto_scroll=$autoScroll}
    return [pscustomobject][ordered]@{accepted=$true;changed=$true;state=$next}
}

function Set-AtaraxiaGuiAutoScroll([object]$State,[object]$Value,[scriptblock]$SavePreference) {
    if($null -eq $State -or $null -eq $State.PSObject.Properties['scale_percent']){throw 'GUI display state is required.'}
    if($SavePreference -isnot [scriptblock]){throw 'GUI display settings require a persistence adapter.'}
    if($Value -isnot [bool]){return [pscustomobject][ordered]@{accepted=$false;changed=$false;state=$State}}
    $current=if($null -ne $State.PSObject.Properties['auto_scroll']){[bool]$State.auto_scroll}else{$true}
    if($current -eq [bool]$Value){return [pscustomobject][ordered]@{accepted=$true;changed=$false;state=$State}}
    & $SavePreference ([bool]$Value)
    $width=if($null -ne $State.PSObject.Properties['width_percent']){[int]$State.width_percent}else{100};$reduceMotion=if($null -ne $State.PSObject.Properties['reduce_motion']){[bool]$State.reduce_motion}else{$false}
    $next=[pscustomobject][ordered]@{scale_percent=[int]$State.scale_percent;width_percent=$width;reduce_motion=$reduceMotion;auto_scroll=[bool]$Value}
    return [pscustomobject][ordered]@{accepted=$true;changed=$true;state=$next}
}

function Test-AtaraxiaGuiShouldAutoScroll([object]$State,[bool]$IsLoadingEarlier=$false) {
    if($IsLoadingEarlier){return $false}
    if($null -eq $State -or $null -eq $State.PSObject.Properties['auto_scroll']){return $true}
    return [bool]$State.auto_scroll
}
