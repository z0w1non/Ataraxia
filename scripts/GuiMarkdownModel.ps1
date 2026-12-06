Set-StrictMode -Version Latest

function ConvertTo-AtaraxiaMarkdownInlines([string]$Text) {
    $value=[string]$Text;$tokens=[System.Collections.Generic.List[object]]::new();$pattern='`(?<code>[^`\r\n]+)`|\*\*(?<strong>.+?)\*\*|__(?<strong_alt>.+?)__|~~(?<strike>[^~\r\n]+)~~|\*(?<italic>[^*\r\n]+)\*|_(?<italic_alt>[^_\r\n]+)_|\[(?<link_text>[^\]]+)\]\((?<link_target>[^)\s]+)\)';$matches=[regex]::Matches($value,$pattern)
    $cursor=0
    foreach($match in $matches){if($match.Index -gt $cursor){$tokens.Add([pscustomobject]@{kind='text';text=$value.Substring($cursor,$match.Index-$cursor)})};$kind='';$content='';$target=''
        if($match.Groups['code'].Success){$kind='code';$content=$match.Groups['code'].Value}
        elseif($match.Groups['strong'].Success){$kind='strong';$content=$match.Groups['strong'].Value}
        elseif($match.Groups['strong_alt'].Success){$kind='strong';$content=$match.Groups['strong_alt'].Value}
        elseif($match.Groups['strike'].Success){$kind='strike';$content=$match.Groups['strike'].Value}
        elseif($match.Groups['italic'].Success){$kind='italic';$content=$match.Groups['italic'].Value}
        elseif($match.Groups['italic_alt'].Success){$kind='italic';$content=$match.Groups['italic_alt'].Value}
        else{$kind='link_text';$content=$match.Groups['link_text'].Value;$target=$match.Groups['link_target'].Value}
        $tokens.Add([pscustomobject]@{kind=$kind;text=$content;target=$target});$cursor=$match.Index+$match.Length
    }
    if($cursor -lt $value.Length){$tokens.Add([pscustomobject]@{kind='text';text=$value.Substring($cursor)})}
    if($tokens.Count -eq 0){$tokens.Add([pscustomobject]@{kind='text';text=$value})}
    return @($tokens.ToArray())
}

function ConvertFrom-AtaraxiaMarkdownTableRow([string]$Line,[string[]]$Alignment) {
    $value=[string]$Line.Trim();if($value.StartsWith('|')){$value=$value.Substring(1)};if($value.EndsWith('|')){$value=$value.Substring(0,$value.Length-1)}
    $cells=[regex]::Split($value,'(?<!\\)\|');$result=[System.Collections.Generic.List[object]]::new()
    for($index=0;$index -lt $cells.Length;$index++){$cellText=([string]$cells[$index] -replace '\\\|','|').Trim();$align=if($null -ne $Alignment -and $index -lt $Alignment.Length){[string]$Alignment[$index]}else{'left'};$result.Add([pscustomobject]@{text=$cellText;inlines=@(ConvertTo-AtaraxiaMarkdownInlines $cellText);alignment=$align})}
    return @($result.ToArray())
}

function ConvertFrom-AtaraxiaMermaidNodeToken([string]$Token,[System.Collections.Generic.List[object]]$Nodes,[System.Collections.IDictionary]$NodeIndexes) {
    $match=[regex]::Match(([string]$Token).Trim(),'^(?<id>[A-Za-z][A-Za-z0-9_]{0,31})(?<shape>\[[^\]\r\n]{0,160}\]|\{[^}\r\n]{0,160}\}|\([^\)\r\n]{0,160}\))?$');if(-not $match.Success){return $false};$id=[string]$match.Groups['id'].Value;$shape='rect';$label=$id
    if($match.Groups['shape'].Success){$raw=[string]$match.Groups['shape'].Value;$label=$raw.Substring(1,$raw.Length-2);if($raw.StartsWith('{')){$shape='diamond'}elseif($raw.StartsWith('(')){$shape='round'}}
    if($NodeIndexes.Contains($id)){if($label -cne $id){$node=$Nodes[[int]$NodeIndexes[$id]];$node.label=$label;$node.shape=$shape};return $true}
    if($Nodes.Count -ge 32){return $false};$NodeIndexes[$id]=$Nodes.Count;$Nodes.Add([pscustomobject][ordered]@{id=$id;label=$label;shape=$shape});return $true
}

function ConvertFrom-AtaraxiaMermaidFlowchart([string]$Text) {
    $source=[string]$Text;if($source.Length -gt 8192){return $null};$lines=@($source -split "`r?`n");if($lines.Count -lt 2 -or $lines[0] -notmatch '^\s*(?:flowchart|graph)\s+(?<direction>TD|TB|BT|LR|RL)\s*$'){return $null};$direction=[string]$Matches['direction'];$nodes=[System.Collections.Generic.List[object]]::new();$edges=[System.Collections.Generic.List[object]]::new();$indexes=[System.Collections.Hashtable]::new([StringComparer]::OrdinalIgnoreCase);$nodePattern='^[A-Za-z][A-Za-z0-9_]{0,31}(?:\[[^\]\r\n]{0,160}\]|\{[^}\r\n]{0,160}\}|\([^\)\r\n]{0,160}\))?$';$edgePattern='^(?<from>[A-Za-z][A-Za-z0-9_]{0,31}(?:\[[^\]\r\n]{0,160}\]|\{[^}\r\n]{0,160}\}|\([^\)\r\n]{0,160}\))?)\s*(?<arrow>-->)\s*(?:\|(?<label>[^|\r\n]{0,80})\|\s*)?(?<to>[A-Za-z][A-Za-z0-9_]{0,31}(?:\[[^\]\r\n]{0,160}\]|\{[^}\r\n]{0,160}\}|\([^\)\r\n]{0,160}\))?)$'
    for($index=1;$index -lt $lines.Count;$index++){$line=([string]$lines[$index]).Trim();if([string]::IsNullOrWhiteSpace($line) -or $line.StartsWith('%%')){continue};$edgeMatch=[regex]::Match($line,$edgePattern);if($edgeMatch.Success){$fromToken=[string]$edgeMatch.Groups['from'].Value;$toToken=[string]$edgeMatch.Groups['to'].Value;$label=[string]$edgeMatch.Groups['label'].Value;if(-not (ConvertFrom-AtaraxiaMermaidNodeToken $fromToken $nodes $indexes) -or -not (ConvertFrom-AtaraxiaMermaidNodeToken $toToken $nodes $indexes) -or $edges.Count -ge 64){return $null};$fromId=([regex]::Match($fromToken,'^[A-Za-z][A-Za-z0-9_]{0,31}')).Value;$toId=([regex]::Match($toToken,'^[A-Za-z][A-Za-z0-9_]{0,31}')).Value;$edges.Add([pscustomobject][ordered]@{from=$fromId;to=$toId;label=$label;arrow='-->'});continue};if([regex]::IsMatch($line,$nodePattern)){if(-not (ConvertFrom-AtaraxiaMermaidNodeToken $line $nodes $indexes)){return $null};continue};return $null}
    if($nodes.Count -eq 0){return $null};return [pscustomobject][ordered]@{direction=$direction;nodes=@($nodes.ToArray());edges=@($edges.ToArray())}
}

function ConvertFrom-AtaraxiaMermaidSequence([string]$Text) {
    $source=[string]$Text;if($source.Length -gt 8192){return $null};$lines=@($source -split "`r?`n");if($lines.Count -lt 3 -or [string]$lines[0] -notmatch '^\s*sequenceDiagram\s*$'){return $null}
    $participants=[System.Collections.Generic.List[object]]::new();$messages=[System.Collections.Generic.List[object]]::new();$indexes=[System.Collections.Hashtable]::new([StringComparer]::OrdinalIgnoreCase)
    for($lineIndex=1;$lineIndex -lt $lines.Count;$lineIndex++){$line=([string]$lines[$lineIndex]).Trim();if([string]::IsNullOrWhiteSpace($line) -or $line.StartsWith('%%')){continue};if($line.Length -gt 240){return $null}
        $participantMatch=[regex]::Match($line,'^participant\s+(?<id>[A-Za-z][A-Za-z0-9_]{0,31})(?:\s+as\s+(?<label>[^\r\n]{1,120}))?$');if($participantMatch.Success){$id=[string]$participantMatch.Groups['id'].Value;if($indexes.Contains($id) -or $participants.Count -ge 16){return $null};$label=if($participantMatch.Groups['label'].Success){([string]$participantMatch.Groups['label'].Value).Trim()}else{$id};if([string]::IsNullOrWhiteSpace($label)){return $null};$indexes[$id]=$participants.Count;$participants.Add([pscustomobject][ordered]@{id=$id;label=$label});continue}
        $messageMatch=[regex]::Match($line,'^(?<from>[A-Za-z][A-Za-z0-9_]{0,31})\s*(?<arrow>-->>|->>|-->|->)\s*(?<to>[A-Za-z][A-Za-z0-9_]{0,31})\s*:\s*(?<text>[^\r\n]{1,160})$');if(-not $messageMatch.Success -or $messages.Count -ge 64){return $null};$from=[string]$messageMatch.Groups['from'].Value;$to=[string]$messageMatch.Groups['to'].Value;$messageText=([string]$messageMatch.Groups['text'].Value).Trim();if(-not $indexes.Contains($from) -or -not $indexes.Contains($to) -or [string]::IsNullOrWhiteSpace($messageText)){return $null};$messages.Add([pscustomobject][ordered]@{from=$from;to=$to;arrow=[string]$messageMatch.Groups['arrow'].Value;text=$messageText})
    }
    if($participants.Count -lt 2 -or $messages.Count -lt 1){return $null};return [pscustomobject][ordered]@{participants=@($participants.ToArray());messages=@($messages.ToArray())}
}

function ConvertFrom-AtaraxiaMermaidClassDiagram([string]$Text) {
    $source=[string]$Text;if($source.Length -gt 8192){return $null};$lines=@($source -split "`r?`n");if($lines.Count -lt 3 -or [string]$lines[0] -notmatch '^\s*classDiagram\s*$'){return $null}
    $classes=[System.Collections.Generic.List[object]]::new();$relations=[System.Collections.Generic.List[object]]::new();$indexes=[System.Collections.Hashtable]::new([StringComparer]::OrdinalIgnoreCase);$currentClass=$null
    for($lineIndex=1;$lineIndex -lt $lines.Count;$lineIndex++){$line=([string]$lines[$lineIndex]).Trim();if([string]::IsNullOrWhiteSpace($line) -or $line.StartsWith('%%')){continue};if($line.Length -gt 240){return $null}
        if($line -ceq '}'){if($null -eq $currentClass){return $null};$currentClass=$null;continue}
        $classMatch=[regex]::Match($line,'^class\s+(?<id>[A-Za-z][A-Za-z0-9_]{0,31})(?<open>\s*\{)?$');if($classMatch.Success){$id=[string]$classMatch.Groups['id'].Value;if($indexes.Contains($id) -or $classes.Count -ge 16 -or $null -ne $currentClass){return $null};$class=[pscustomobject][ordered]@{id=$id;members=[System.Collections.Generic.List[string]]::new()};$indexes[$id]=$classes.Count;$classes.Add($class);if($classMatch.Groups['open'].Success){$currentClass=$class};continue}
        if($null -ne $currentClass){if($currentClass.members.Count -ge 20 -or $line.Length -gt 80 -or $line -notmatch '^[-+#~]?[A-Za-z][A-Za-z0-9_]*(?:\([^()\r\n]{0,80}\))?(?:\s*:\s*[^\r\n]{1,80})?$'){return $null};$currentClass.members.Add($line);continue}
        $relationMatch=[regex]::Match($line,'^(?<from>[A-Za-z][A-Za-z0-9_]{0,31})\s+(?<relation><\|--|\*--|o--|-->|<--|--|\.\.\>|\.\.\|>)\s+(?<to>[A-Za-z][A-Za-z0-9_]{0,31})(?:\s*:\s*(?<label>[^\r\n]{1,120}))?$');if(-not $relationMatch.Success -or $relations.Count -ge 32){return $null};$from=[string]$relationMatch.Groups['from'].Value;$to=[string]$relationMatch.Groups['to'].Value;$label=([string]$relationMatch.Groups['label'].Value).Trim();if(-not $indexes.Contains($from) -or -not $indexes.Contains($to)){return $null};$relations.Add([pscustomobject][ordered]@{from=$from;to=$to;operator=[string]$relationMatch.Groups['relation'].Value;label=$label})
    }
    if($null -ne $currentClass -or $classes.Count -lt 1){return $null};$classModels=@($classes.ToArray()|ForEach-Object{[pscustomobject][ordered]@{id=[string]$_.id;members=@($_.members.ToArray())}});return [pscustomobject][ordered]@{classes=$classModels;relations=@($relations.ToArray())}
}

function Add-AtaraxiaLatexNode([System.Collections.Generic.List[object]]$Nodes,[object]$Node,[hashtable]$State) {
    $State.node_count=[int]$State.node_count+1;if($State.node_count -gt 512){return $false};$Nodes.Add($Node);return $true
}

function Read-AtaraxiaLatexGroup([hashtable]$State,[int]$Depth) {
    if([int]$State.position -ge ([string]$State.source).Length -or [string]$State.source[[int]$State.position] -cne '{'){return $null};$State.position=[int]$State.position+1;$group=Read-AtaraxiaLatexSequence $State $Depth $true;if($null -eq $group -or @($group.nodes).Count -eq 0){return $null};return $group
}

function Read-AtaraxiaLatexMatrix([hashtable]$State,[int]$Depth,[string]$Environment) {
    $rows=[System.Collections.Generic.List[object]]::new();$cells=[System.Collections.Generic.List[object]]::new()
    while($true){if($cells.Count -ge 8){return $null};$cell=Read-AtaraxiaLatexSequence $State ($Depth+1) $false $Environment;if($null -eq $cell -or @($cell.nodes).Count -eq 0){return $null};$cells.Add($cell);if([string]$cell.delimiter -eq 'cell'){continue};if([string]$cell.delimiter -eq 'row'){$rows.Add([object[]]$cells.ToArray());$cells.Clear();if($rows.Count -ge 8){return $null};continue};if([string]$cell.delimiter -eq 'end'){$rows.Add([object[]]$cells.ToArray());break};return $null}
    if($rows.Count -eq 0){return $null};$columnCount=@($rows[0]).Count;if($columnCount -lt 1 -or $columnCount -gt 8){return $null};foreach($row in $rows){if(@($row).Count -ne $columnCount){return $null}};$brackets=if($Environment -eq 'bmatrix'){'[]'}elseif($Environment -eq 'pmatrix'){'()'}else{''};return [pscustomobject][ordered]@{kind='matrix';environment=$Environment;brackets=$brackets;rows=@($rows.ToArray())}
}

function Read-AtaraxiaLatexAtom([hashtable]$State,[int]$Depth) {
    if([int]$State.position -ge ([string]$State.source).Length){return $null};$source=[string]$State.source;$character=[string]$source[[int]$State.position]
    if($character -eq '{'){$group=Read-AtaraxiaLatexGroup $State ($Depth+1);if($null -eq $group){return $null};return [pscustomobject][ordered]@{kind='group';nodes=@($group.nodes)}}
    if($character -eq '\'){$State.position=[int]$State.position+1;$remaining=$source.Substring([int]$State.position);$commandMatch=[regex]::Match($remaining,'^[A-Za-z]+');if($commandMatch.Success){$command=[string]$commandMatch.Value;$State.position=[int]$State.position+$command.Length}else{if([int]$State.position -ge $source.Length){return $null};$command=[string]$source[[int]$State.position];$State.position=[int]$State.position+1};$symbols=@{alpha='α';beta='β';gamma='γ';delta='δ';theta='θ';lambda='λ';mu='μ';pi='π';sigma='σ';omega='ω';infty='∞';times='×';cdot='⋅';pm='±';le='≤';leq='≤';ge='≥';geq='≥';neq='≠';approx='≈';rightarrow='→';leftarrow='←';sum='∑';int='∫'};if($symbols.ContainsKey($command)){return [pscustomobject][ordered]@{kind='symbol';text=[string]$symbols[$command]}};if($command -eq 'begin'){$environmentGroup=Read-AtaraxiaLatexGroup $State ($Depth+1);if($null -eq $environmentGroup){return $null};$environment=(@($environmentGroup.nodes|ForEach-Object{[string]$_.text}) -join '');if($environment -notin @('matrix','bmatrix','pmatrix')){return $null};return Read-AtaraxiaLatexMatrix $State $Depth $environment};if($command -eq 'frac'){$numerator=Read-AtaraxiaLatexGroup $State ($Depth+1);$denominator=Read-AtaraxiaLatexGroup $State ($Depth+1);if($null -eq $numerator -or $null -eq $denominator){return $null};return [pscustomobject][ordered]@{kind='fraction';numerator=$numerator;denominator=$denominator}};if($command -eq 'sqrt'){$radicand=Read-AtaraxiaLatexAtom $State ($Depth+1);if($null -eq $radicand){return $null};return [pscustomobject][ordered]@{kind='root';radicand=$radicand}};if($command -eq 'text'){$textGroup=Read-AtaraxiaLatexGroup $State ($Depth+1);if($null -eq $textGroup){return $null};$text=[System.Text.StringBuilder]::new();foreach($item in @($textGroup.nodes)){if($item.kind -notin @('text','symbol')){return $null};[void]$text.Append([string]$item.text)};return [pscustomobject][ordered]@{kind='text';text=$text.ToString()}};return $null}
    if($character -in @('}','^','_')){return $null};$State.position=[int]$State.position+1;return [pscustomobject][ordered]@{kind='text';text=$character}
}

function Read-AtaraxiaLatexSequence([hashtable]$State,[int]$Depth,[bool]$StopAtBrace=$false,[string]$MatrixEnvironment='') {
    if($Depth -gt 12){return $null};$nodes=[System.Collections.Generic.List[object]]::new();$source=[string]$State.source
    while([int]$State.position -lt $source.Length){if(-not [string]::IsNullOrEmpty($MatrixEnvironment)){$remaining=$source.Substring([int]$State.position);$endToken=([string][char]92)+'end{'+$MatrixEnvironment+'}';if($remaining.StartsWith($endToken,[StringComparison]::Ordinal)){$State.position=[int]$State.position+$endToken.Length;return [pscustomobject][ordered]@{kind='sequence';nodes=@($nodes.ToArray());delimiter='end'}};if([string]$source[[int]$State.position] -ceq '&'){$State.position=[int]$State.position+1;return [pscustomobject][ordered]@{kind='sequence';nodes=@($nodes.ToArray());delimiter='cell'}};if($remaining.StartsWith(([string][char]92)+([string][char]92),[StringComparison]::Ordinal)){$State.position=[int]$State.position+2;return [pscustomobject][ordered]@{kind='sequence';nodes=@($nodes.ToArray());delimiter='row'}}};$character=[string]$source[[int]$State.position];if($character -eq '}'){if(-not $StopAtBrace){return $null};$State.position=[int]$State.position+1;return [pscustomobject][ordered]@{kind='sequence';nodes=@($nodes.ToArray())}};if($character -match '\s'){$State.position=[int]$State.position+1;continue}
        if($character -in @('^','_')){if($nodes.Count -eq 0){return $null};$scriptKind=if($character -eq '^'){'superscript'}else{'subscript'};$State.position=[int]$State.position+1;$scriptAtom=Read-AtaraxiaLatexAtom $State ($Depth+1);if($null -eq $scriptAtom){return $null};$base=$nodes[$nodes.Count-1];if($base.kind -ne 'script'){$base=[pscustomobject][ordered]@{kind='script';base=$base;superscript=$null;subscript=$null};$nodes[$nodes.Count-1]=$base};if($null -ne $base.$scriptKind){return $null};$base.$scriptKind=$scriptAtom;continue}
        $atom=Read-AtaraxiaLatexAtom $State $Depth;if($null -eq $atom -or -not (Add-AtaraxiaLatexNode $nodes $atom $State)){return $null}
    }
    if($StopAtBrace){return $null};return [pscustomobject][ordered]@{kind='sequence';nodes=@($nodes.ToArray())}
}

function ConvertFrom-AtaraxiaLatexMath([string]$Text) {
    $source=[string]$Text;if($source.Length -gt 4096 -or [string]::IsNullOrWhiteSpace($source)){return $null};$state=@{source=$source;position=0;node_count=0};$sequence=Read-AtaraxiaLatexSequence $state 0 $false;if($null -eq $sequence -or [int]$state.position -ne $source.Length -or @($sequence.nodes).Count -eq 0){return $null};return $sequence
}

function ConvertFrom-AtaraxiaAsciiMath([string]$Text) {
    $source=[string]$Text;if($source.Length -gt 4096 -or [string]::IsNullOrWhiteSpace($source)){return $null};$symbolNames=@{alpha='alpha';beta='beta';gamma='gamma';delta='delta';theta='theta';lambda='lambda';mu='mu';pi='pi';sigma='sigma';omega='omega';oo='infty';infty='infty';sqrt='sqrt';int='int';sum='sum';times='times';cdot='cdot';pm='pm';le='le';ge='ge';neq='neq';approx='approx';rightarrow='rightarrow';leftarrow='leftarrow'};$slash=[string][char]92;$normalized=[regex]::Replace($source,'(?<![A-Za-z])(?:alpha|beta|gamma|delta|theta|lambda|mu|pi|sigma|omega|oo|infty|sqrt|int|sum|times|cdot|pm|le|ge|neq|approx|rightarrow|leftarrow)(?![A-Za-z])',{param($match)$slash+[string]$symbolNames[$match.Value.ToLowerInvariant()]},[Text.RegularExpressions.RegexOptions]::IgnoreCase);foreach($pair in @(@('<=','\le'),@('>=','\ge'),@('!=','\neq'),@('->','\rightarrow'),@('+-','\pm'),@('xx','\times'))){$normalized=$normalized.Replace([string]$pair[0],([string][char]92)+([string]$pair[1]).TrimStart('\'))};return ConvertFrom-AtaraxiaLatexMath $normalized
}

function Add-AtaraxiaMarkdownParagraph([System.Collections.Generic.List[object]]$Blocks,[System.Collections.Generic.List[string]]$Lines) {
    if($Lines.Count -eq 0){return};$text=$Lines -join ' ';$Blocks.Add([pscustomobject]@{kind='paragraph';text=$text;inlines=@(ConvertTo-AtaraxiaMarkdownInlines $text)});$Lines.Clear()
}

function ConvertTo-AtaraxiaMarkdownBlocks([string]$Text) {
    $blocks=[System.Collections.Generic.List[object]]::new();$paragraph=[System.Collections.Generic.List[string]]::new();$codeLines=[System.Collections.Generic.List[string]]::new();$inCode=$false;$codeLanguage='';$lines=@(([string]$Text) -split "`r?`n")
    for($lineIndex=0;$lineIndex -lt $lines.Length;$lineIndex++){$line=[string]$lines[$lineIndex]
        if($inCode){if($line -match '^\s{0,3}```\s*$'){$codeText=$codeLines -join "`n";if($codeLanguage -ieq 'mermaid'){$diagram=ConvertFrom-AtaraxiaMermaidFlowchart $codeText;$diagramKind='mermaid_flowchart';if($null -eq $diagram){$diagram=ConvertFrom-AtaraxiaMermaidSequence $codeText;$diagramKind='mermaid_sequence'};if($null -eq $diagram){$diagram=ConvertFrom-AtaraxiaMermaidClassDiagram $codeText;$diagramKind='mermaid_class_diagram'};if($null -ne $diagram){$diagram|Add-Member -NotePropertyName kind -NotePropertyValue $diagramKind -Force;$blocks.Add($diagram)}else{$blocks.Add([pscustomobject]@{kind='code_block';language=$codeLanguage;text=$codeText})}}elseif($codeLanguage -ieq 'latex'){$formula=ConvertFrom-AtaraxiaLatexMath $codeText;if($null -ne $formula){$blocks.Add([pscustomobject]@{kind='latex_math';expression=$formula;text=$codeText})}else{$blocks.Add([pscustomobject]@{kind='code_block';language=$codeLanguage;text=$codeText})}}elseif($codeLanguage -ieq 'asciimath'){$formula=ConvertFrom-AtaraxiaAsciiMath $codeText;if($null -ne $formula){$blocks.Add([pscustomobject]@{kind='asciimath_math';expression=$formula;text=$codeText})}else{$blocks.Add([pscustomobject]@{kind='code_block';language=$codeLanguage;text=$codeText})}}else{$blocks.Add([pscustomobject]@{kind='code_block';language=$codeLanguage;text=$codeText})};$codeLines.Clear();$codeLanguage='';$inCode=$false}else{$codeLines.Add([string]$line)};continue}
        if($line -match '^\s{0,3}```\s*([A-Za-z0-9_+.-]*)\s*$'){Add-AtaraxiaMarkdownParagraph $blocks $paragraph;$codeLanguage=[string]$Matches[1];$inCode=$true;continue}
        if($line -match '^\s*\|?.+\|.+\|?\s*$' -and $lineIndex+1 -lt $lines.Length -and [string]$lines[$lineIndex+1] -match '^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)+\|?\s*$'){
            Add-AtaraxiaMarkdownParagraph $blocks $paragraph;$separator=[string]$lines[$lineIndex+1];$separatorCells=[regex]::Split((($separator.Trim().Trim('|'))),'(?<!\\)\|');$alignment=@($separatorCells|ForEach-Object{$cell=([string]$_).Trim();if($cell.StartsWith(':') -and $cell.EndsWith(':')){'center'}elseif($cell.EndsWith(':')){'right'}else{'left'}});$headers=@(ConvertFrom-AtaraxiaMarkdownTableRow $line $alignment);$rows=[System.Collections.Generic.List[object]]::new();$lineIndex++
            while($lineIndex+1 -lt $lines.Length -and [string]$lines[$lineIndex+1] -match '^\s*\|?.+\|.+\|?\s*$'){$lineIndex++;$cells=@(ConvertFrom-AtaraxiaMarkdownTableRow ([string]$lines[$lineIndex]) $alignment);while($cells.Count -lt $headers.Count){$cells+=,[pscustomobject]@{text='';inlines=@([pscustomobject]@{kind='text';text=''});alignment=$alignment[$cells.Count]}};if($cells.Count -gt $headers.Count){$cells=@($cells|Select-Object -First $headers.Count)};$rows.Add([object[]]$cells)}
            $blocks.Add([pscustomobject]@{kind='table';headers=$headers;rows=@($rows.ToArray())});continue
        }
        if([string]::IsNullOrWhiteSpace($line)){Add-AtaraxiaMarkdownParagraph $blocks $paragraph;continue}
        if($line -match '^\s{0,3}(#{1,6})\s+(.+?)\s*#*\s*$'){Add-AtaraxiaMarkdownParagraph $blocks $paragraph;$content=[string]$Matches[2];$blocks.Add([pscustomobject]@{kind='heading';level=$Matches[1].Length;text=$content;inlines=@(ConvertTo-AtaraxiaMarkdownInlines $content)});continue}
        if($line -match '^\s{0,3}(---+|\*\*\*+|___+)\s*$'){Add-AtaraxiaMarkdownParagraph $blocks $paragraph;$blocks.Add([pscustomobject]@{kind='horizontal_rule';text='──────────';inlines=@([pscustomobject]@{kind='text';text='──────────'})});continue}
        if($line -match '^\s{0,3}>\s?(.*)$'){Add-AtaraxiaMarkdownParagraph $blocks $paragraph;$content=[string]$Matches[1];$blocks.Add([pscustomobject]@{kind='quote';text=$content;inlines=@(ConvertTo-AtaraxiaMarkdownInlines $content)});continue}
        if($line -match '^\s{0,3}[-*+]\s+\[(?<checked>[ xX])\]\s*(?<content>.*)$'){Add-AtaraxiaMarkdownParagraph $blocks $paragraph;$content=[string]$Matches['content'];$checked=$Matches['checked'] -match '[xX]';$blocks.Add([pscustomobject]@{kind='task_list_item';checked=[bool]$checked;text=$content;inlines=@(ConvertTo-AtaraxiaMarkdownInlines $content)});continue}
        if($line -match '^\s{0,3}[-*+]\s+(.+)$'){Add-AtaraxiaMarkdownParagraph $blocks $paragraph;$content=[string]$Matches[1];$blocks.Add([pscustomobject]@{kind='unordered_list_item';text=$content;inlines=@(ConvertTo-AtaraxiaMarkdownInlines $content)});continue}
        if($line -match '^\s{0,3}(\d+)[.)]\s+(.+)$'){Add-AtaraxiaMarkdownParagraph $blocks $paragraph;$number=[int]$Matches[1];$content=[string]$Matches[2];$blocks.Add([pscustomobject]@{kind='ordered_list_item';number=$number;text=$content;inlines=@(ConvertTo-AtaraxiaMarkdownInlines $content)});continue}
        $paragraph.Add([string]$line)
    }
    if($inCode){$blocks.Add([pscustomobject]@{kind='code_block';language=$codeLanguage;text=($codeLines -join "`n")})}
    Add-AtaraxiaMarkdownParagraph $blocks $paragraph
    return @($blocks.ToArray())
}

function Get-AtaraxiaMarkdownCodeBlockClipboardText([string]$Text,[int]$MaximumCharacters=1048576,[int]$MaximumBlocks=64,[int]$MaximumClipboardCharacters=262144) {
    if($MaximumCharacters -lt 1 -or $MaximumBlocks -lt 1 -or $MaximumClipboardCharacters -lt 1){throw 'Code block clipboard limits must be positive.'}
    if($null -eq $Text -or [string]::IsNullOrWhiteSpace($Text)){return ''}
    if($Text.Length -gt $MaximumCharacters){throw "Message exceeds the $MaximumCharacters character code-copy limit."}
    $lines=[regex]::Split($Text,"`r`n|`n|`r");$blocks=[System.Collections.Generic.List[string]]::new();$index=0
    while($index -lt $lines.Length){if([string]$lines[$index] -notmatch '^\s{0,3}```\s*[A-Za-z0-9_+.-]*\s*$'){$index++;continue};$index++;$codeLines=[System.Collections.Generic.List[string]]::new();$closed=$false;while($index -lt $lines.Length){if([string]$lines[$index] -match '^\s{0,3}```\s*$'){$closed=$true;break};$codeLines.Add([string]$lines[$index]);$index++};if($closed){if($blocks.Count -ge $MaximumBlocks){throw "Message contains more than $MaximumBlocks fenced code blocks."};$blocks.Add(($codeLines -join "`n"));$index++}else{break}}
    $result=[string]::Join("`r`n`r`n",$blocks.ToArray());if($result.Length -gt $MaximumClipboardCharacters){throw "Code blocks exceed the $MaximumClipboardCharacters character clipboard limit."};return $result
}
