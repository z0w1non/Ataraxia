Set-StrictMode -Version Latest

function Get-AtaraxiaTextComparisonRows([string]$OriginalText,[string]$ProposedText,[int]$MaximumCharacters=65536,[int]$MaximumLines=512) {
    if($null -eq $OriginalText -or $null -eq $ProposedText -or $MaximumCharacters -lt 1 -or $MaximumCharacters -gt 262144 -or $MaximumLines -lt 1 -or $MaximumLines -gt 1024){throw 'Text comparison input or limits are invalid.'}
    if($OriginalText.Length -gt $MaximumCharacters -or $ProposedText.Length -gt $MaximumCharacters){throw 'Text comparison input exceeds its character limit.'}
    $originalLines=[regex]::Split($OriginalText,"\r\n|\n|\r");$proposedLines=[regex]::Split($ProposedText,"\r\n|\n|\r")
    if($originalLines.Length -gt $MaximumLines -or $proposedLines.Length -gt $MaximumLines){throw 'Text comparison input exceeds its line limit.'}
    $columnCount=$proposedLines.Length+1;$table=[int[]]::new(($originalLines.Length+1)*$columnCount)
    for($originalIndex=$originalLines.Length-1;$originalIndex -ge 0;$originalIndex--){for($proposedIndex=$proposedLines.Length-1;$proposedIndex -ge 0;$proposedIndex--){$nextOriginalIndex=$originalIndex+1;$nextProposedIndex=$proposedIndex+1;$currentCell=$originalIndex*$columnCount+$proposedIndex;$nextOriginalCell=$nextOriginalIndex*$columnCount+$proposedIndex;$nextProposedCell=$originalIndex*$columnCount+$nextProposedIndex;if([string]::Equals($originalLines[$originalIndex],$proposedLines[$proposedIndex],[StringComparison]::Ordinal)){$table[$currentCell]=1+$table[$nextOriginalIndex*$columnCount+$nextProposedIndex]}else{$table[$currentCell]=[Math]::Max($table[$nextOriginalCell],$table[$nextProposedCell])}}}
    $rows=[Collections.Generic.List[object]]::new();$left=0;$right=0
    while($left -lt $originalLines.Length -or $right -lt $proposedLines.Length){
        if($left -lt $originalLines.Length -and $right -lt $proposedLines.Length -and [string]::Equals($originalLines[$left],$proposedLines[$right],[StringComparison]::Ordinal)){$rows.Add([pscustomobject][ordered]@{kind='same';original=$originalLines[$left];proposed=$proposedLines[$right]});$left++;$right++;continue}
        $nextLeft=$left+1;$nextRight=$right+1;if($left -lt $originalLines.Length -and ($right -ge $proposedLines.Length -or $table[$nextLeft*$columnCount+$right] -ge $table[$left*$columnCount+$nextRight])){$rows.Add([pscustomobject][ordered]@{kind='removed';original=$originalLines[$left];proposed=''});$left++;continue}
        $rows.Add([pscustomobject][ordered]@{kind='added';original='';proposed=$proposedLines[$right]});$right++
    }
    return @($rows.ToArray())
}
