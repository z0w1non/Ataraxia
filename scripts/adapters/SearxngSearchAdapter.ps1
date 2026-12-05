Set-StrictMode -Version Latest

function Invoke-AtaraxiaSearxngJson([Uri]$Uri,[int]$TimeoutSeconds=12,[long]$MaximumResponseBytes=1048576) {
    if($null -eq $Uri -or $TimeoutSeconds -lt 1 -or $TimeoutSeconds -gt 30 -or $MaximumResponseBytes -lt 1024 -or $MaximumResponseBytes -gt 4194304){throw 'SearXNG request limits are invalid.'}
    $request=[System.Net.HttpWebRequest]::Create($Uri);$request.Method='GET';$request.Accept='application/json';$request.AllowAutoRedirect=$false;$request.Timeout=$TimeoutSeconds*1000;$request.ReadWriteTimeout=$TimeoutSeconds*1000;$request.KeepAlive=$false
    $response=$null;$stream=$null;$memory=[IO.MemoryStream]::new()
    try{
        $response=[System.Net.HttpWebResponse]$request.GetResponse()
        if([int]$response.StatusCode -lt 200 -or [int]$response.StatusCode -ge 300){throw "SearXNG returned HTTP $([int]$response.StatusCode)."}
        if([string]$response.ContentType -notmatch '(?i)^application/(json|[a-z0-9.+-]+\+json)(;|$)'){throw 'SearXNG response content type is not JSON.'}
        if($response.ContentLength -gt $MaximumResponseBytes){throw 'SearXNG response exceeded the configured byte limit.'}
        $stream=$response.GetResponseStream();$buffer=[byte[]]::new(8192);$total=0L
        while(($read=$stream.Read($buffer,0,$buffer.Length)) -gt 0){$total+=$read;if($total -gt $MaximumResponseBytes){throw 'SearXNG response exceeded the configured byte limit.'};$memory.Write($buffer,0,$read)}
        $utf8=[Text.UTF8Encoding]::new($false,$true);$json=$utf8.GetString($memory.ToArray())
        try{return ConvertFrom-Json -InputObject $json -ErrorAction Stop}catch{throw 'SearXNG returned invalid JSON.'}
    }catch [System.Net.WebException]{
        if($null -ne $_.Exception.Response){$failedResponse=[System.Net.HttpWebResponse]$_.Exception.Response;try{throw "SearXNG request failed with HTTP $([int]$failedResponse.StatusCode)."}finally{$failedResponse.Dispose()}}
        throw 'SearXNG request failed before receiving a response.'
    }finally{if($null -ne $stream){$stream.Dispose()};if($null -ne $response){$response.Dispose()};$memory.Dispose()}
}
