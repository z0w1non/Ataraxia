Set-StrictMode -Version Latest

function Invoke-AtaraxiaKoboldCppGet([Uri]$Uri,[int]$TimeoutMilliseconds=250) {
    if($null -eq $Uri -or $Uri.Scheme -notin @('http','https') -or $TimeoutMilliseconds -lt 1){throw 'KoboldCpp GET request requires an HTTP URI and positive timeout.'}
    $request=[Net.HttpWebRequest]::Create($Uri);$request.Method='GET';$request.Timeout=$TimeoutMilliseconds;$request.ReadWriteTimeout=$TimeoutMilliseconds;$request.AllowAutoRedirect=$false
    if($Uri.IsLoopback){$request.Proxy=$null}
    $response=$null;$reader=$null
    try {
        try{$response=[Net.HttpWebResponse]$request.GetResponse()}
        catch [Net.WebException]{if($null -ne $_.Exception.Response){$response=[Net.HttpWebResponse]$_.Exception.Response}else{$statusName=[string]$_.Exception.Status;$failureKind=switch($statusName){'Timeout'{'timeout'}'NameResolutionFailure'{'name_resolution_failed'}'ConnectFailure'{'connection_failed'}'ConnectionClosed'{'connection_closed'}'ReceiveFailure'{'receive_failed'}'SendFailure'{'send_failed'}default{'request_failed'}};return [pscustomobject]@{status_code=0;body='';error_kind=[string]$failureKind}}}
        $status=[int]$response.StatusCode;$body=''
        if($null -ne $response.GetResponseStream()){$reader=[IO.StreamReader]::new($response.GetResponseStream(),[Text.Encoding]::UTF8,$true);$body=$reader.ReadToEnd()}
        return [pscustomobject]@{status_code=$status;body=$body;error_kind=if($status -eq 200){''}else{'http_status'}}
    } finally {if($null -ne $reader){$reader.Dispose()};if($null -ne $response){$response.Dispose()}}
}

function Request-AtaraxiaGuiChildProcessStop([object]$Process) {
    if($null -eq $Process -or $null -eq $Process.PSObject.Methods['Refresh']){throw 'GUI child process handle is required.'}
    $Process.Refresh();if(-not [bool]$Process.HasExited){$Process.Kill()}
}
