Set-StrictMode -Version Latest

function Set-AtaraxiaWpfMediaAttachmentPresentation([Windows.Controls.Button]$Button,[Windows.Shapes.Path]$Icon,[bool]$HasAttachments,[Windows.Media.Geometry]$AttachGeometry,[Windows.Media.Geometry]$RemoveGeometry,[string]$AttachLabel,[string]$RemoveLabel) {
    if($null -eq $Button -or $null -eq $Icon -or $Button.Content -ne $Icon){throw 'Media attachment presentation requires the button content icon.'}
    if($null -eq $AttachGeometry -or $null -eq $RemoveGeometry){throw 'Media attachment icon geometries are required.'}
    if([string]::IsNullOrWhiteSpace($AttachLabel) -or [string]::IsNullOrWhiteSpace($RemoveLabel)){throw 'Media attachment labels are required.'}
    $state=if($HasAttachments){'remove'}else{'attach'};$label=if($HasAttachments){$RemoveLabel}else{$AttachLabel};$Icon.Data=if($HasAttachments){$RemoveGeometry}else{$AttachGeometry};$Button.ToolTip=$label;$Button.Tag=$state
    [Windows.Automation.AutomationProperties]::SetName($Button,$label)
    return [pscustomobject][ordered]@{state=$state;label=$label;icon=$Icon.Data}
}

function Set-AtaraxiaWpfConversationImagePreviews([object[]]$Items,[object[]]$Media,[int]$MaximumImages=4,[long]$MaximumImageBytes=2097152) {
    if($MaximumImages -lt 0 -or $MaximumImages -gt 16){throw 'Conversation image preview count must be between zero and sixteen.'}
    if($MaximumImageBytes -lt 1 -or $MaximumImageBytes -gt 8388608){throw 'Conversation image preview byte limit must be between one byte and eight MiB.'}
    $mediaByPath=@{}
    foreach($item in @($Media)){
        if($null -eq $item -or $item.path -isnot [string] -or $item.mime_type -isnot [string] -or $item.data_base64 -isnot [string]){continue}
        if($item.path -match '(^|[/\\])\.\.?([/\\]|$)' -or [IO.Path]::IsPathRooted([string]$item.path) -or [string]$item.path -match '^[A-Za-z]:'){continue}
        $mediaByPath[[string]$item.path]=$item
    }
    $imageByPath=@{};$added=0
    foreach($entry in @($Items)){
        if($null -eq $entry -or [string]$entry.kind -cne 'user'){continue}
        $previews=[Collections.Generic.List[object]]::new()
        foreach($path in @($entry.attachments)){
            $relative=[string]$path;$extension=[IO.Path]::GetExtension($relative).ToLowerInvariant()
            if($extension -notin @('.png','.jpg','.jpeg') -or $relative -match '(^|[/\\])\.\.?([/\\]|$)' -or [IO.Path]::IsPathRooted($relative) -or $relative -match '^[A-Za-z]:'){continue}
            if($imageByPath.ContainsKey($relative)){$previews.Add($imageByPath[$relative]);continue}
            if($added -ge $MaximumImages -or -not $mediaByPath.ContainsKey($relative)){continue}
            $mediaItem=$mediaByPath[$relative];$expectedMime=if($extension -eq '.png'){'image/png'}else{'image/jpeg'};if([string]$mediaItem.mime_type -cne $expectedMime){continue}
            try{$bytes=[Convert]::FromBase64String([string]$mediaItem.data_base64)}catch{continue}
            if($bytes.Length -lt 8 -or $bytes.Length -gt $MaximumImageBytes){continue}
            $isPng=$extension -eq '.png' -and $bytes[0] -eq 137 -and $bytes[1] -eq 80 -and $bytes[2] -eq 78 -and $bytes[3] -eq 71 -and $bytes[4] -eq 13 -and $bytes[5] -eq 10 -and $bytes[6] -eq 26 -and $bytes[7] -eq 10
            $isJpeg=$extension -in @('.jpg','.jpeg') -and $bytes[0] -eq 255 -and $bytes[1] -eq 216 -and $bytes[2] -eq 255
            if(-not($isPng -or $isJpeg)){continue}
            $stream=[IO.MemoryStream]::new($bytes,$false)
            try{$decoder=[Windows.Media.Imaging.BitmapDecoder]::Create($stream,[Windows.Media.Imaging.BitmapCreateOptions]::DelayCreation,[Windows.Media.Imaging.BitmapCacheOption]::None);if($decoder.Frames.Count -ne 1){continue};$pixelWidth=[int]$decoder.Frames[0].PixelWidth;$pixelHeight=[int]$decoder.Frames[0].PixelHeight;if($pixelWidth -lt 1 -or $pixelHeight -lt 1 -or $pixelWidth -gt 32768 -or $pixelHeight -gt 32768){continue};$stream.Position=0;$bitmap=[Windows.Media.Imaging.BitmapImage]::new();$bitmap.BeginInit();$bitmap.CacheOption=[Windows.Media.Imaging.BitmapCacheOption]::OnLoad;$bitmap.CreateOptions=[Windows.Media.Imaging.BitmapCreateOptions]::IgnoreColorProfile;if($pixelWidth -ge $pixelHeight){$bitmap.DecodePixelWidth=[Math]::Min(640,$pixelWidth)}else{$bitmap.DecodePixelHeight=[Math]::Min(640,$pixelHeight)};$bitmap.StreamSource=$stream;$bitmap.EndInit();$bitmap.Freeze();$preview=[pscustomobject][ordered]@{path=$relative;image_source=$bitmap};$imageByPath[$relative]=$preview;$previews.Add($preview);$added++}catch{}finally{$stream.Dispose()}
            if($added -ge $MaximumImages){break}
        }
        $entry|Add-Member -NotePropertyName attachment_previews -NotePropertyValue @($previews.ToArray()) -Force
    }
    return $added
}

function Get-AtaraxiaWpfConversationImagePreviewData([object[]]$Items,[string]$WorkspaceDirectory,[object]$Settings,[object]$Dependencies,[scriptblock]$ReadSelectedMedia,[int]$MaximumImages=4,[long]$MaximumImageBytes=2097152) {
    if([string]::IsNullOrWhiteSpace($WorkspaceDirectory)){throw 'Conversation image previews require the selected workspace directory.'}
    if($null -eq $Settings -or $null -eq $Settings.PSObject.Properties['workspace']){throw 'Conversation image previews require validated workspace settings.'}
    if($null -eq $Dependencies){throw 'Conversation image previews require workspace reader dependencies.'}
    if($ReadSelectedMedia -isnot [scriptblock]){throw 'Conversation image previews require an injected selected-media reader.'}
    if($MaximumImages -lt 0 -or $MaximumImages -gt 16){throw 'Conversation image preview count must be between zero and sixteen.'}
    if($MaximumImageBytes -lt 1 -or $MaximumImageBytes -gt 8388608){throw 'Conversation image preview byte limit must be between one byte and eight MiB.'}
    $paths=[Collections.Generic.List[string]]::new();$seen=[Collections.Generic.HashSet[string]]::new([StringComparer]::OrdinalIgnoreCase)
    for($itemIndex=@($Items).Count-1;$itemIndex -ge 0 -and $paths.Count -lt $MaximumImages;$itemIndex--){$entry=$Items[$itemIndex];if($null -eq $entry -or [string]$entry.kind -cne 'user'){continue};foreach($attachment in @($entry.attachments)){$path=[string]$attachment;$extension=[IO.Path]::GetExtension($path).ToLowerInvariant();if($extension -notin @('.png','.jpg','.jpeg') -or [string]::IsNullOrWhiteSpace($path) -or [IO.Path]::IsPathRooted($path) -or $path -match '^[A-Za-z]:' -or $path -match '(^|[/\\])\.\.?([/\\]|$)' -or -not $seen.Add($path)){continue};$paths.Add($path);if($paths.Count -ge $MaximumImages){break}}}
    $media=@()
    if($paths.Count -gt 0){try{$media=& $ReadSelectedMedia $WorkspaceDirectory $Settings $Dependencies ([string[]]$paths.ToArray())}catch{$collected=[Collections.Generic.List[object]]::new();foreach($path in $paths){try{$individual=& $ReadSelectedMedia $WorkspaceDirectory $Settings $Dependencies ([string[]]@([string]$path));foreach($entry in $individual){$collected.Add($entry)}}catch{}};$media=$collected.ToArray()}}
    $previewCount=Set-AtaraxiaWpfConversationImagePreviews @($Items) @($media) $MaximumImages $MaximumImageBytes
    return [pscustomobject][ordered]@{media_paths=@($paths.ToArray());preview_count=$previewCount}
}
