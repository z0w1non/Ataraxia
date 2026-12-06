Set-StrictMode -Version Latest

function New-AtaraxiaMcpStdioProcessStartInfo([object]$Resolved,[string]$WorkingDirectory,[scriptblock]$EnvironmentReader={param($Name)[Environment]::GetEnvironmentVariable([string]$Name)},[System.Collections.IDictionary]$AdditionalEnvironment=@{}) {
    if($null -eq $Resolved -or [string]::IsNullOrWhiteSpace([string]$Resolved.executable) -or [string]::IsNullOrWhiteSpace($WorkingDirectory) -or -not [IO.Path]::IsPathRooted($WorkingDirectory) -or $null -eq $EnvironmentReader -or $null -eq $AdditionalEnvironment){throw 'MCP stdio process start information is invalid.'}
    $start=[Diagnostics.ProcessStartInfo]::new();$start.FileName=[string]$Resolved.executable;$start.WorkingDirectory=[IO.Path]::GetFullPath($WorkingDirectory);$start.UseShellExecute=$false;$start.CreateNoWindow=$true;$start.RedirectStandardInput=$true;$start.RedirectStandardOutput=$true;$start.RedirectStandardError=$true
    $start.Environment.Clear()
    foreach($name in @('PATH','PATHEXT','SYSTEMROOT','WINDIR','TEMP','TMP','USERPROFILE','APPDATA','LOCALAPPDATA','PROGRAMDATA')){$value=& $EnvironmentReader $name;if($null -ne $value -and [string]$value -ne ''){$start.Environment[$name]=[string]$value}}
    if($AdditionalEnvironment.Count -gt 16){throw 'MCP stdio additional environment exceeds 16 variables.'};$additionalBytes=0;foreach($name in $AdditionalEnvironment.Keys){if([string]::IsNullOrWhiteSpace([string]$name) -or [string]$name -notmatch '^[A-Za-z_][A-Za-z0-9_]{0,127}$' -or $start.Environment.Contains([string]$name)){throw 'MCP stdio additional environment contains an invalid or reserved name.'};$value=$AdditionalEnvironment[$name];if($value -isnot [string] -or [string]::IsNullOrEmpty([string]$value) -or [string]$value -match '[\x00]'){throw 'MCP stdio additional environment contains an invalid value.'};$valueBytes=[Text.Encoding]::UTF8.GetByteCount([string]$value);if($valueBytes -gt 4096){throw 'MCP stdio additional environment value exceeds 4 KiB.'};$additionalBytes+=$valueBytes;if($additionalBytes -gt 16384){throw 'MCP stdio additional environment exceeds 16 KiB.'};$start.Environment[[string]$name]=[string]$value}
    foreach($argument in [string[]]$Resolved.arguments){$start.ArgumentList.Add([string]$argument)}
    return $start
}

function New-AtaraxiaMcpStdioProcessPort {
    return [pscustomobject]@{
        start={param($Resolved,$WorkingDirectory,$AdditionalEnvironment=@{})
            $start=New-AtaraxiaMcpStdioProcessStartInfo $Resolved $WorkingDirectory {param($Name)[Environment]::GetEnvironmentVariable([string]$Name)} $AdditionalEnvironment
            $process=[Diagnostics.Process]::new();$process.StartInfo=$start;if(-not $process.Start()){$process.Dispose();throw 'MCP stdio server process did not start.'};$stderrDrain=$process.StandardError.BaseStream.CopyToAsync([IO.Stream]::Null);return [pscustomobject]@{process=$process;timeout_seconds=[int]$Resolved.timeout_seconds;stderr_drain=$stderrDrain;disposed=$false}
        }.GetNewClosure()
        write_line={param($Session,[string]$Line)
            if($null -eq $Session -or [bool]$Session.disposed -or $Session.process.HasExited){throw 'MCP stdio server process is not running.'};if($null -eq $Line -or $Line.Length -gt 1048576 -or $Line -match '[\r\n]'){throw 'MCP stdio request line is invalid or exceeds 1 MiB.'};$Session.process.StandardInput.WriteLine($Line);$Session.process.StandardInput.Flush()
        }.GetNewClosure()
        read_line={param($Session,[int]$MaximumCharacters,[int]$TimeoutSeconds)
            if($null -eq $Session -or [bool]$Session.disposed -or $MaximumCharacters -lt 1 -or $MaximumCharacters -gt 1048576 -or $TimeoutSeconds -lt 1 -or $TimeoutSeconds -gt 300){throw 'MCP stdio response limits are invalid.'};if($Session.process.HasExited){return $null};$clock=[Diagnostics.Stopwatch]::StartNew();$builder=[Text.StringBuilder]::new();$buffer=[char[]]::new(1)
            while($true){$remaining=[int]($TimeoutSeconds*1000-$clock.ElapsedMilliseconds);if($remaining -le 0){throw 'MCP stdio server response timed out.'};$task=$Session.process.StandardOutput.ReadAsync($buffer,0,1);if(-not $task.Wait($remaining)){throw 'MCP stdio server response timed out.'};$read=[int]$task.GetAwaiter().GetResult();if($read -eq 0){if($builder.Length -eq 0){return $null};throw 'MCP stdio server ended with an incomplete JSONL line.'};$character=$buffer[0];if($character -eq "`n"){$line=$builder.ToString();if($line.EndsWith("`r",[StringComparison]::Ordinal)){$line=$line.Substring(0,$line.Length-1)};if([Text.UTF8Encoding]::new($false,$true).GetByteCount($line) -gt $MaximumCharacters){throw 'MCP stdio server response exceeds 1 MiB.'};return $line};if($builder.Length -ge $MaximumCharacters){throw 'MCP stdio server response exceeds 1 MiB.'};$null=$builder.Append($character)}
        }.GetNewClosure()
        stop={param($Session)
            if($null -eq $Session -or [bool]$Session.disposed){return};$process=$Session.process;try{if(-not $process.HasExited){try{$process.Kill($true)}catch{$process.Kill()};$null=$process.WaitForExit(2000)};$null=$Session.stderr_drain.GetAwaiter().GetResult()}catch{}finally{$Session.disposed=$true;$process.Dispose()}
        }.GetNewClosure()
    }
}
