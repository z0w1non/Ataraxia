Set-StrictMode -Version Latest

function Invoke-AtaraxiaKoboldCppGet([Uri]$Uri,[int]$TimeoutMilliseconds=250) {
    if($null -eq $Uri -or $Uri.Scheme -notin @('http','https') -or $TimeoutMilliseconds -lt 1){throw 'KoboldCpp GET request requires an HTTP URI and positive timeout.'}
    $request=[Net.HttpWebRequest]::Create($Uri);$request.Method='GET';$request.Timeout=$TimeoutMilliseconds;$request.ReadWriteTimeout=$TimeoutMilliseconds;$request.AllowAutoRedirect=$false
    if($Uri.IsLoopback){$request.Proxy=$null}
    $response=$null;$reader=$null
    try {
        try{$response=[Net.HttpWebResponse]$request.GetResponse()}
        catch [Net.WebException]{if($null -ne $_.Exception.Response){$response=[Net.HttpWebResponse]$_.Exception.Response}else{return [pscustomobject]@{status_code=0;body=''}}}
        $status=[int]$response.StatusCode;$body=''
        if($null -ne $response.GetResponseStream()){$reader=[IO.StreamReader]::new($response.GetResponseStream(),[Text.Encoding]::UTF8,$true);$body=$reader.ReadToEnd()}
        return [pscustomobject]@{status_code=$status;body=$body}
    } finally {if($null -ne $reader){$reader.Dispose()};if($null -ne $response){$response.Dispose()}}
}

function Request-AtaraxiaGuiChildProcessStop([object]$Process) {
    if($null -eq $Process -or $null -eq $Process.PSObject.Methods['Refresh']){throw 'GUI child process handle is required.'}
    $Process.Refresh();if(-not [bool]$Process.HasExited){$Process.Kill()}
}
