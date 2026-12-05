Set-StrictMode -Version Latest

$script:ataraxiaPreviewArtifactExtensions=[System.Collections.Generic.HashSet[string]]::new([string[]]@('.bat','.c','.cc','.cmd','.config','.cs','.css','.csv','.go','.h','.hpp','.html','.ini','.java','.js','.json','.jsonl','.jsx','.log','.md','.mjs','.ps1','.psd1','.psm1','.py','.rst','.rs','.sh','.sql','.svg','.toml','.ts','.tsx','.txt','.xml','.xaml','.yaml','.yml'),[StringComparer]::OrdinalIgnoreCase)
$script:ataraxiaPreviewArtifactMaximumBytes=1048576

function Get-AtaraxiaWorkspaceArtifactPreviewManifestFiles([object]$Snapshot,[string]$ExpectedStage) {
    if($null -eq $Snapshot -or $null -eq $Snapshot.PSObject.Properties['manifest'] -or $null -eq $Snapshot.PSObject.Properties['workspace_files']){throw 'Workspace artifact preview requires validated session snapshots.'}
    $manifest=$Snapshot.manifest
    if($manifest -isnot [pscustomobject] -or [string]$manifest.snapshot_stage -cne $ExpectedStage -or [string]::IsNullOrWhiteSpace([string]$manifest.session_id) -or [int]$manifest.query_entry_index -lt 0 -or [string]$manifest.query_sha256 -notmatch '^[0-9a-f]{64}$' -or $manifest.workspace_files -isnot [array] -or $Snapshot.workspace_files -isnot [array]){throw "Workspace artifact preview received an invalid $ExpectedStage snapshot."}
    $manifestFiles=[System.Collections.Generic.Dictionary[string,object]]::new([StringComparer]::OrdinalIgnoreCase);$resolvedFiles=[System.Collections.Generic.Dictionary[string,object]]::new([StringComparer]::OrdinalIgnoreCase)
    foreach($entry in @($manifest.workspace_files)){
        if($null -eq $entry -or $null -eq $entry.PSObject.Properties['path'] -or $null -eq $entry.PSObject.Properties['sha256'] -or $null -eq $entry.PSObject.Properties['byte_length']){throw 'Workspace artifact snapshot manifest entry is incomplete.'}
        $relative=[string]$entry.path;$hash=[string]$entry.sha256;$length=[long]$entry.byte_length
        if([string]::IsNullOrWhiteSpace($relative) -or $relative.Contains('\') -or $relative.Contains(':') -or [IO.Path]::IsPathRooted($relative) -or $relative -match '(^|/)\.\.?(/|$)' -or $relative -match '[\x00-\x1F\x7F]' -or $relative.EndsWith('/') -or $hash -notmatch '^[0-9a-f]{64}$' -or $length -lt 0){throw 'Workspace artifact snapshot manifest contains an unsafe path or invalid content metadata.'}
        if($manifestFiles.ContainsKey($relative)){throw 'Workspace artifact snapshot contains duplicate paths.'}
        $manifestFiles.Add($relative,[pscustomobject]@{relative_path=$relative;sha256=$hash;byte_length=$length})
    }
    foreach($file in @($Snapshot.workspace_files)){
        if($null -eq $file -or $null -eq $file.PSObject.Properties['relative_path'] -or $null -eq $file.PSObject.Properties['sha256'] -or $null -eq $file.PSObject.Properties['byte_length'] -or $null -eq $file.PSObject.Properties['source_path']){throw 'Workspace artifact snapshot source record is incomplete.'}
        $relative=[string]$file.relative_path;$hash=[string]$file.sha256;$length=[long]$file.byte_length;$source=[string]$file.source_path
        if(-not $manifestFiles.ContainsKey($relative) -or [string]$manifestFiles[$relative].sha256 -cne $hash -or [long]$manifestFiles[$relative].byte_length -ne $length -or [IO.Path]::GetFileName($source) -cne ($hash+'.blob')){throw 'Workspace artifact snapshot source does not match its manifest.'}
        if($resolvedFiles.ContainsKey($relative)){throw 'Workspace artifact snapshot contains duplicate sources.'}
        $resolvedFiles.Add($relative,[pscustomobject]@{relative_path=$relative;sha256=$hash;byte_length=$length;source_path=$source})
    }
    if($resolvedFiles.Count -ne $manifestFiles.Count){throw 'Workspace artifact snapshot is missing a verified content source.'}
    return [pscustomobject]@{manifest_files=$manifestFiles;resolved_files=$resolvedFiles}
}

function Get-AtaraxiaWorkspaceArtifactPreviewItems([object]$BaseSnapshot,[object]$CompletedSnapshot) {
    $baseManifest=[object]$BaseSnapshot.manifest;$completedManifest=[object]$CompletedSnapshot.manifest
    if([string]$completedManifest.snapshot_stage -cne 'completed' -or [string]$BaseSnapshot.manifest.session_id -cne [string]$completedManifest.session_id -or [int]$BaseSnapshot.manifest.query_entry_index -ne [int]$completedManifest.query_entry_index -or [string]$BaseSnapshot.manifest.query_sha256 -cne [string]$completedManifest.query_sha256 -or [string]::IsNullOrWhiteSpace([string]$completedManifest.response_candidate_id)){throw 'Workspace artifacts require matching base and selected completed snapshots.'}
    $baseSnapshotData=Get-AtaraxiaWorkspaceArtifactPreviewManifestFiles $BaseSnapshot 'base';$completedSnapshotData=Get-AtaraxiaWorkspaceArtifactPreviewManifestFiles $CompletedSnapshot 'completed';$baseFiles=$baseSnapshotData.manifest_files;$completedFiles=$completedSnapshotData.manifest_files;$completedSources=$completedSnapshotData.resolved_files;$items=[System.Collections.Generic.List[object]]::new()
    foreach($relative in $completedFiles.Keys){$current=$completedFiles[$relative];if($baseFiles.ContainsKey($relative)){$before=$baseFiles[$relative];if([string]$before.sha256 -ceq [string]$current.sha256){continue}};$source=$completedSources[$relative];$extension=[IO.Path]::GetExtension([string]$relative);$supported=$script:ataraxiaPreviewArtifactExtensions.Contains($extension);$withinLimit=[long]$current.byte_length -le $script:ataraxiaPreviewArtifactMaximumBytes;$reason=if(-not $supported){'unsupported_format'}elseif(-not $withinLimit){'too_large'}else{''};$items.Add([pscustomobject][ordered]@{relative_path=$relative;sha256=[string]$current.sha256;byte_length=[long]$current.byte_length;source_path=[string]$source.source_path;previewable=[bool]($supported -and $withinLimit);unavailable_reason=$reason})|Out-Null}
    $result=[Collections.Generic.List[object]]::new();foreach($item in $items){$result.Add($item)};$result.Sort([Comparison[object]]{param($left,$right)[StringComparer]::OrdinalIgnoreCase.Compare([string]$left.relative_path,[string]$right.relative_path)});return $result.ToArray()
}

function Read-AtaraxiaWorkspaceArtifactPreviewContent([object]$Artifact,[scriptblock]$ReadBytes) {
    if($null -eq $Artifact -or $null -eq $Artifact.PSObject.Properties['previewable'] -or -not [bool]$Artifact.previewable -or $null -eq $Artifact.PSObject.Properties['source_path'] -or $null -eq $Artifact.PSObject.Properties['sha256'] -or $null -eq $Artifact.PSObject.Properties['byte_length'] -or $ReadBytes -isnot [scriptblock]){throw 'Workspace artifact is not eligible for read-only preview.'}
    if([long]$Artifact.byte_length -lt 0 -or [long]$Artifact.byte_length -gt $script:ataraxiaPreviewArtifactMaximumBytes -or [string]$Artifact.sha256 -notmatch '^[0-9a-f]{64}$'){throw 'Workspace artifact exceeds the preview limit or has an invalid hash.'}
    $bytes=& $ReadBytes ([string]$Artifact.source_path)
    if($bytes -isnot [byte[]] -or $bytes.LongLength -ne [long]$Artifact.byte_length){throw 'Workspace artifact bytes do not match the verified snapshot length.'}
    $algorithm=[Security.Cryptography.SHA256]::Create();try{$hash=([BitConverter]::ToString($algorithm.ComputeHash($bytes))).Replace('-','').ToLowerInvariant()}finally{$algorithm.Dispose()}
    if($hash -cne [string]$Artifact.sha256){throw 'Workspace artifact bytes changed after snapshot verification.'}
    try{$text=[Text.UTF8Encoding]::new($false,$true).GetString($bytes)}catch{throw 'Workspace artifact is not valid UTF-8 text.'}
    if($text.Length -gt 0 -and $text[0] -eq [char]0xFEFF){$text=$text.Substring(1)}
    foreach($character in $text.ToCharArray()){if([char]::IsControl($character) -and $character -notin @([char]9,[char]10,[char]13)){throw 'Workspace artifact contains binary control characters.'}}
    return $text
}
