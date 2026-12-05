Set-StrictMode -Version Latest

function New-AtaraxiaGuiRequestQueue([scriptblock]$NewId,[scriptblock]$UtcNow) {
    if($NewId -isnot [scriptblock] -or $UtcNow -isnot [scriptblock]){throw 'GUI request queue requires injected identifier and clock providers.'}
    return [pscustomobject]@{items=[Collections.Generic.List[object]]::new();new_id=$NewId;utc_now=$UtcNow;next_order=0L;maximum_items=100;maximum_request_length=100000}
}

function Copy-AtaraxiaGuiQueuedRequest([object]$Item) {
    if($null -eq $Item){return $null}
    $hashes=[ordered]@{};foreach($property in @($Item.reference_hashes.PSObject.Properties)){$hashes[[string]$property.Name]=[string]$property.Value}
    return [pscustomobject][ordered]@{id=[string]$Item.id;session_path=[string]$Item.session_path;request=[string]$Item.request;media_paths=[string[]]@($Item.media_paths);reference_paths=[string[]]@($Item.reference_paths);reference_hashes=[pscustomobject]$hashes;enqueued_at=[string]$Item.enqueued_at;order=[long]$Item.order}
}

function ConvertTo-AtaraxiaGuiQueueReferenceHashes([object]$Hashes) {
    $copy=[ordered]@{}
    if($null -eq $Hashes){return [pscustomobject]$copy}
    foreach($property in @($Hashes.PSObject.Properties)){
        $path=[string]$property.Name;$hash=[string]$property.Value
        if([string]::IsNullOrWhiteSpace($path) -or $hash -notmatch '^[A-Fa-f0-9]{64}$'){throw 'Queued reference attachment hashes must contain a relative path and a SHA-256 value.'}
        $copy[$path]=$hash.ToLowerInvariant()
    }
    return [pscustomobject]$copy
}

function Add-AtaraxiaGuiQueuedRequest([object]$Queue,[string]$SessionPath,[string]$Request,[string[]]$MediaPaths=@(),[string[]]$ReferencePaths=@(),[object]$ReferenceHashes=$null) {
    if($null -eq $Queue -or $Queue.items -isnot [Collections.Generic.List[object]]){throw 'GUI request queue is invalid.'}
    if([string]::IsNullOrWhiteSpace($SessionPath)){throw 'A queued request requires a session task path.'}
    $cleanRequest=$Request.Trim();if([string]::IsNullOrWhiteSpace($cleanRequest) -or $cleanRequest.Length -gt [int]$Queue.maximum_request_length){throw 'Queued request text is empty or exceeds the supported length.'}
    if($Queue.items.Count -ge [int]$Queue.maximum_items){throw 'The GUI request queue is full.'}
    $media=@($MediaPaths|ForEach-Object{[string]$_});$references=@($ReferencePaths|ForEach-Object{[string]$_})
    if($media.Count -gt 32 -or $references.Count -gt 64 -or @($media+$references|Where-Object{[string]::IsNullOrWhiteSpace($_)}).Count -gt 0){throw 'Queued attachment paths are empty or exceed their supported count.'}
    foreach($path in @($media+$references)){if([IO.Path]::IsPathRooted($path) -or $path.Contains(':') -or @($path -split '[\\/]'|Where-Object{$_ -in @('','.','..')}).Count -gt 0){throw 'Queued attachment paths must be safe workspace-relative file paths.'}}
    $normalizedHashes=ConvertTo-AtaraxiaGuiQueueReferenceHashes $ReferenceHashes;$referencePathSet=[Collections.Generic.HashSet[string]]::new([StringComparer]::OrdinalIgnoreCase);foreach($path in $references){$null=$referencePathSet.Add($path)}
    foreach($path in $references){if(@($normalizedHashes.PSObject.Properties|Where-Object{[string]$_.Name -ieq $path}).Count -ne 1){throw 'Every queued reference attachment must have a matching SHA-256 snapshot.'}}
    foreach($property in @($normalizedHashes.PSObject.Properties)){if(-not $referencePathSet.Contains([string]$property.Name)){throw 'Queued reference attachment hashes must match the selected reference paths.'}}
    $resolvedSession=[IO.Path]::GetFullPath($SessionPath);$id=[string](& $Queue.new_id);if([string]::IsNullOrWhiteSpace($id) -or @($Queue.items|Where-Object{[string]$_.id -ceq $id}).Count -gt 0){throw 'Queued request identifier is empty or already exists.'}
    $timestamp=& $Queue.utc_now;if($timestamp -isnot [DateTime]){throw 'Queued request clock must return a DateTime value.'};$timestamp=([DateTime]$timestamp).ToUniversalTime().ToString("yyyy-MM-dd'T'HH:mm:ss.fffffff'Z'",[Globalization.CultureInfo]::InvariantCulture)
    $Queue.next_order=[long]$Queue.next_order+1L;$item=[pscustomobject][ordered]@{id=$id;session_path=$resolvedSession;request=$cleanRequest;media_paths=[string[]]$media;reference_paths=[string[]]$references;reference_hashes=$normalizedHashes;enqueued_at=$timestamp;order=[long]$Queue.next_order};$Queue.items.Add($item);return (Copy-AtaraxiaGuiQueuedRequest $item)
}

function Get-AtaraxiaGuiQueuedRequests([object]$Queue,[string]$SessionPath) {
    if($null -eq $Queue -or [string]::IsNullOrWhiteSpace($SessionPath)){return @()}
    $resolvedSession=[IO.Path]::GetFullPath($SessionPath);return @($Queue.items|Where-Object{[string]$_.session_path -ieq $resolvedSession}|Sort-Object order|ForEach-Object{Copy-AtaraxiaGuiQueuedRequest $_})
}

function Get-AtaraxiaNextGuiQueuedRequest([object]$Queue,[string]$SessionPath) {
    $items=@(Get-AtaraxiaGuiQueuedRequests $Queue $SessionPath);if($items.Count -eq 0){return $null};return $items[0]
}

function Get-AtaraxiaGuiQueueActionState([object]$Queue,[string]$SessionPath,[bool]$WorkflowRunning,[string]$Draft) {
    $items=@(Get-AtaraxiaGuiQueuedRequests $Queue $SessionPath);$hasDraft=-not [string]::IsNullOrWhiteSpace($Draft)
    if($WorkflowRunning){return [pscustomobject]@{mode='enqueue';visible=$true;enabled=$hasDraft;pending_count=$items.Count;next_item=$null}}
    $next=if($items.Count -gt 0){$items[0]}else{$null};return [pscustomobject]@{mode=$(if($null -ne $next){'send_next'}else{'none'});visible=($null -ne $next);enabled=($null -ne $next -and -not $hasDraft);pending_count=$items.Count;next_item=$next}
}

function Resolve-AtaraxiaGuiQueuedDispatch([object]$Queue,[bool]$Succeeded,[bool]$PendingProjectDialog,[string]$Draft,[string]$CompletedSessionPath,[string]$SelectedSessionPath) {
    $reason='dispatch';if(-not $Succeeded){$reason='workflow_failed'}elseif($PendingProjectDialog){$reason='project_dialog_pending'}elseif(-not [string]::IsNullOrWhiteSpace($Draft)){$reason='draft_present'}elseif([string]::IsNullOrWhiteSpace($CompletedSessionPath) -or [string]::IsNullOrWhiteSpace($SelectedSessionPath)){$reason='session_unavailable'}else{try{$completed=[IO.Path]::GetFullPath($CompletedSessionPath);$selected=[IO.Path]::GetFullPath($SelectedSessionPath);if(-not $completed.Equals($selected,[StringComparison]::OrdinalIgnoreCase)){$reason='session_changed'}}catch{$reason='session_invalid'}}
    if($reason -ne 'dispatch'){return [pscustomobject]@{should_dispatch=$false;reason=$reason;item=$null}}
    $next=Get-AtaraxiaNextGuiQueuedRequest $Queue $completed;if($null -eq $next){return [pscustomobject]@{should_dispatch=$false;reason='queue_empty';item=$null}}
    return [pscustomobject]@{should_dispatch=$true;reason='dispatch';item=$next}
}

function Update-AtaraxiaGuiQueuedRequest([object]$Queue,[string]$Id,[string]$Request) {
    $cleanRequest=$Request.Trim();if([string]::IsNullOrWhiteSpace($cleanRequest) -or $cleanRequest.Length -gt [int]$Queue.maximum_request_length){throw 'Queued request text is empty or exceeds the supported length.'}
    $item=@($Queue.items|Where-Object{[string]$_.id -ceq $Id})|Select-Object -First 1;if($null -eq $item){throw 'Queued request was not found.'};$item.request=$cleanRequest;return (Copy-AtaraxiaGuiQueuedRequest $item)
}

function Remove-AtaraxiaGuiQueuedRequest([object]$Queue,[string]$Id) {
    if($null -eq $Queue -or [string]::IsNullOrWhiteSpace($Id)){throw 'Queued request identifier is required.'}
    for($index=0;$index -lt $Queue.items.Count;$index++){if([string]$Queue.items[$index].id -ceq $Id){$item=Copy-AtaraxiaGuiQueuedRequest $Queue.items[$index];$Queue.items.RemoveAt($index);return $item}}
    throw 'Queued request was not found.'
}
