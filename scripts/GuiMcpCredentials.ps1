Set-StrictMode -Version Latest

function Set-AtaraxiaMcpCredential([object]$Server,[string]$Token,[scriptblock]$CredentialWrite) {
    if($CredentialWrite -isnot [scriptblock]){throw 'MCP credential write adapter is required.'}
    if([string]::IsNullOrEmpty($Token)){throw 'MCP bearer credential cannot be empty.'}
    $null=Get-AtaraxiaMcpAuthorizationHeader $Server {return $Token}.GetNewClosure()
    $target=Get-AtaraxiaMcpCredentialTarget $Server
    & $CredentialWrite $target $Token
    return $target
}

function Get-AtaraxiaMcpCredential([object]$Server,[scriptblock]$CredentialRead) {
    if($CredentialRead -isnot [scriptblock]){throw 'MCP credential read adapter is required.'}
    $target=Get-AtaraxiaMcpCredentialTarget $Server
    $token=& $CredentialRead $target
    if($null -eq $token -or [string]::IsNullOrEmpty([string]$token)){return $null}
    $null=Get-AtaraxiaMcpAuthorizationHeader $Server {return [string]$token}.GetNewClosure()
    return [string]$token
}

function Remove-AtaraxiaMcpCredential([object]$Server,[scriptblock]$CredentialDelete) {
    if($CredentialDelete -isnot [scriptblock]){throw 'MCP credential delete adapter is required.'}
    $target=Get-AtaraxiaMcpCredentialTarget $Server
    & $CredentialDelete $target
    return $target
}

function Get-AtaraxiaMcpOAuthCredentialTarget([object]$Server,[string]$ClientId) {
    $validated=New-AtaraxiaMcpServerConfig $Server
    if([string]::IsNullOrWhiteSpace($ClientId) -or $ClientId.Length -gt 512 -or $ClientId -match '[\x00-\x20\x7f]'){throw 'MCP OAuth client ID is empty, oversized, or contains whitespace/control characters.'}
    $identity=[Text.UTF8Encoding]::new($false,$true).GetBytes($validated.id+"`n"+([Uri]$validated.endpoint).AbsoluteUri+"`n"+$ClientId);$sha=[Security.Cryptography.SHA256]::Create()
    try{$hex=[BitConverter]::ToString($sha.ComputeHash($identity)).Replace('-','').ToLowerInvariant();return "ataraxia:mcp:oauth:$hex"}finally{$sha.Dispose();[Array]::Clear($identity,0,$identity.Length)}
}

function ConvertTo-AtaraxiaMcpOAuthCredentialSecret([object]$Server,[string]$ClientId,[Uri]$TokenEndpoint,[object]$TokenRecord,[DateTimeOffset]$Now=[DateTimeOffset]::UtcNow) {
    $validated=New-AtaraxiaMcpServerConfig $Server;$null=Get-AtaraxiaMcpOAuthCredentialTarget $validated $ClientId;$tokenUrl=Assert-AtaraxiaMcpMetadataUrl $(if($null -ne $TokenEndpoint){$TokenEndpoint.AbsoluteUri}else{''}) 'OAuth token endpoint'
    if($null -eq $TokenRecord){throw 'MCP OAuth token record is required.'}
    foreach($name in @('access_token','refresh_token','token_type','expires_at','granted_scopes')){if($null -eq $TokenRecord.PSObject.Properties[$name]){throw "MCP OAuth token record is missing '$name'."}}
    foreach($name in @('access_token','refresh_token','token_type','expires_at')){if($TokenRecord.$name -isnot [string]){throw "MCP OAuth token record '$name' must be text."}}
    $access=[string]$TokenRecord.access_token;$refresh=[string]$TokenRecord.refresh_token;$type=[string]$TokenRecord.token_type
    if($type -cne 'Bearer' -or $access.Length -lt 1 -or $access.Length -gt 4096 -or $access -cnotmatch '^[A-Za-z0-9._~+/-]+=*$'){throw 'MCP OAuth credential has an invalid access token or token type.'}
    if(-not [string]::IsNullOrEmpty($refresh) -and ($refresh.Length -gt 4096 -or $refresh -cnotmatch '^[A-Za-z0-9._~+/-]+=*$')){throw 'MCP OAuth credential has an invalid refresh token.'}
    $expires=[DateTimeOffset]::MinValue;if(-not [DateTimeOffset]::TryParse([string]$TokenRecord.expires_at,[ref]$expires) -or $expires -le $Now){throw 'MCP OAuth credential must expire in the future.'}
    if(($TokenRecord.granted_scopes -isnot [array] -and $TokenRecord.granted_scopes -isnot [Collections.IList]) -or @($TokenRecord.granted_scopes).Count -gt 32){throw 'MCP OAuth granted scopes must be a bounded array.'}
    $scopes=[Collections.Generic.List[string]]::new();foreach($scope in @($TokenRecord.granted_scopes)){if([string]::IsNullOrWhiteSpace([string]$scope) -or [string]$scope -cnotmatch '^[A-Za-z0-9:._/-]{1,128}$' -or $scopes.Contains([string]$scope)){throw 'MCP OAuth credential contains a malformed or repeated scope.'};$scopes.Add([string]$scope)}
    $record=[pscustomobject][ordered]@{version=1;endpoint=([Uri]$validated.endpoint).AbsoluteUri;client_id=$ClientId;token_endpoint=$tokenUrl.AbsoluteUri;access_token=$access;refresh_token=$refresh;token_type='Bearer';expires_unix=$expires.ToUnixTimeSeconds();granted_scopes=[string[]]$scopes.ToArray()}
    $json=ConvertTo-Json -InputObject $record -Depth 8 -Compress;$utf8=[Text.UTF8Encoding]::new($false,$true);$bytes=$utf8.GetBytes($json)
    try{if($bytes.Length -gt 3000){throw 'MCP OAuth credential exceeds the Windows Credential Manager storage limit.'};$encoded=[Convert]::ToBase64String($bytes).TrimEnd('=').Replace('+','-').Replace('/','_');$secret='ataraxia-oauth-v1.'+$encoded;if($secret.Length -gt 4096){throw 'MCP OAuth credential exceeds the Windows Credential Manager storage limit.'};return $secret}finally{[Array]::Clear($bytes,0,$bytes.Length)}
}

function ConvertFrom-AtaraxiaMcpOAuthCredentialSecret([object]$Server,[string]$ClientId,[string]$Secret) {
    $validated=New-AtaraxiaMcpServerConfig $Server;$null=Get-AtaraxiaMcpOAuthCredentialTarget $validated $ClientId
    if([string]::IsNullOrEmpty($Secret)){return $null};if($Secret.Length -gt 4096 -or -not $Secret.StartsWith('ataraxia-oauth-v1.',[StringComparison]::Ordinal)){throw 'Stored MCP OAuth credential has an invalid version or exceeds its size limit.'}
    $encoded=$Secret.Substring('ataraxia-oauth-v1.'.Length);if($encoded -cnotmatch '^[A-Za-z0-9_-]+$'){throw 'Stored MCP OAuth credential encoding is malformed.'}
    $base64=$encoded.Replace('-','+').Replace('_','/');switch($base64.Length%4){2 {$base64+='=='} 3 {$base64+='='} 1 {throw 'Stored MCP OAuth credential encoding is malformed.'}}
    $bytes=$null
    try{$bytes=[Convert]::FromBase64String($base64);if($bytes.Length -gt 3000){throw 'Stored MCP OAuth credential exceeds its decoded size limit.'};$json=[Text.UTF8Encoding]::new($false,$true).GetString($bytes);$record=ConvertFrom-Json -InputObject $json -ErrorAction Stop}catch{throw 'Stored MCP OAuth credential could not be decoded safely.'}finally{if($null -ne $bytes){[Array]::Clear($bytes,0,$bytes.Length)}}
    if($null -eq $record -or $record -is [array] -or @($record.PSObject.Properties).Count -ne 9 -or [int]$record.version -ne 1 -or $record.endpoint -cne ([Uri]$validated.endpoint).AbsoluteUri -or [string]$record.client_id -cne $ClientId){throw 'Stored MCP OAuth credential does not match its exact schema, server, and client identity.'}
    foreach($name in @('endpoint','client_id','token_endpoint','access_token','refresh_token','token_type')){if($record.$name -isnot [string]){throw 'Stored MCP OAuth credential contains an invalid field type.'}}
    if($record.expires_unix -isnot [int] -and $record.expires_unix -isnot [long]){throw 'Stored MCP OAuth credential expiry has an invalid field type.'}
    if(($record.granted_scopes -isnot [array] -and $record.granted_scopes -isnot [Collections.IList]) -or @($record.granted_scopes|Where-Object{$_ -isnot [string]}).Count -gt 0){throw 'Stored MCP OAuth credential scopes have an invalid shape.'}
    $null=Assert-AtaraxiaMcpMetadataUrl ([string]$record.token_endpoint) 'OAuth token endpoint';try{$expires=[DateTimeOffset]::FromUnixTimeSeconds([long]$record.expires_unix)}catch{throw 'Stored MCP OAuth credential expiry is malformed.'}
    $token=[pscustomobject]@{access_token=[string]$record.access_token;refresh_token=[string]$record.refresh_token;token_type=[string]$record.token_type;expires_at=$expires.ToUniversalTime().ToString('o');granted_scopes=[string[]]@($record.granted_scopes)}
    $null=ConvertTo-AtaraxiaMcpOAuthCredentialSecret $validated $ClientId ([Uri]$record.token_endpoint) $token ([DateTimeOffset]::MinValue)
    return [pscustomobject]@{client_id=$ClientId;endpoint=([Uri]$validated.endpoint).AbsoluteUri;token_endpoint=([Uri]$record.token_endpoint).AbsoluteUri;access_token=$token.access_token;refresh_token=$token.refresh_token;token_type=$token.token_type;expires_at=$token.expires_at;granted_scopes=$token.granted_scopes}
}

function Set-AtaraxiaMcpOAuthCredential([object]$Server,[string]$ClientId,[Uri]$TokenEndpoint,[object]$TokenRecord,[scriptblock]$CredentialWrite,[DateTimeOffset]$Now=[DateTimeOffset]::UtcNow) {
    if($CredentialWrite -isnot [scriptblock]){throw 'MCP OAuth credential write adapter is required.'};$target=Get-AtaraxiaMcpOAuthCredentialTarget $Server $ClientId;$secret=ConvertTo-AtaraxiaMcpOAuthCredentialSecret $Server $ClientId $TokenEndpoint $TokenRecord $Now
    & $CredentialWrite $target $secret;return $target
}

function Get-AtaraxiaMcpOAuthCredential([object]$Server,[string]$ClientId,[scriptblock]$CredentialRead) {
    if($CredentialRead -isnot [scriptblock]){throw 'MCP OAuth credential read adapter is required.'};$target=Get-AtaraxiaMcpOAuthCredentialTarget $Server $ClientId;$secret=& $CredentialRead $target
    if($null -eq $secret -or [string]::IsNullOrEmpty([string]$secret)){return $null};return ConvertFrom-AtaraxiaMcpOAuthCredentialSecret $Server $ClientId ([string]$secret)
}

function Remove-AtaraxiaMcpOAuthCredential([object]$Server,[string]$ClientId,[scriptblock]$CredentialDelete) {
    if($CredentialDelete -isnot [scriptblock]){throw 'MCP OAuth credential delete adapter is required.'};$target=Get-AtaraxiaMcpOAuthCredentialTarget $Server $ClientId;& $CredentialDelete $target;return $target
}

function Revoke-AtaraxiaMcpOAuthGrant([object]$Server,[object]$AuthorizationServerMetadata,[string]$ClientId,[object]$TokenRecord,[scriptblock]$HttpPostAdapter,[scriptblock]$CredentialDelete) {
    $validated=New-AtaraxiaMcpServerConfig $Server
    if(-not $validated.enabled){throw 'MCP OAuth revocation requires an enabled server.'}
    if($null -eq $AuthorizationServerMetadata -or $null -eq $AuthorizationServerMetadata.PSObject.Properties['revocation_endpoint'] -or $AuthorizationServerMetadata.revocation_endpoint -isnot [string]){throw 'Validated OAuth revocation endpoint metadata is required.'}
    $endpoint=Assert-AtaraxiaMcpMetadataUrl ([string]$AuthorizationServerMetadata.revocation_endpoint) 'OAuth revocation endpoint'
    $null=Get-AtaraxiaMcpOAuthCredentialTarget $validated $ClientId
    if($null -eq $TokenRecord -or $TokenRecord.token_type -cne 'Bearer'){throw 'A validated Bearer OAuth token record is required for revocation.'}
    if($HttpPostAdapter -isnot [scriptblock] -or $CredentialDelete -isnot [scriptblock]){throw 'OAuth revocation transport and credential deletion adapters are required.'}
    $tokens=[Collections.Generic.List[object]]::new()
    foreach($pair in @(@('refresh_token',[string]$TokenRecord.refresh_token),@('access_token',[string]$TokenRecord.access_token))){$value=[string]$pair[1];if([string]::IsNullOrEmpty($value)){continue};if($value.Length -gt 4096 -or $value -cnotmatch '^[A-Za-z0-9._~+/-]+=*$'){throw 'OAuth token record contains an invalid token value.'};$tokens.Add([pscustomobject]@{hint=[string]$pair[0];value=$value})}
    if($tokens.Count -eq 0){throw 'OAuth token record contains no revocable token.'}
    try{foreach($token in $tokens){$body='token='+[Uri]::EscapeDataString($token.value)+'&token_type_hint='+[Uri]::EscapeDataString($token.hint)+'&client_id='+[Uri]::EscapeDataString($ClientId);$headers=@{'Content-Type'='application/x-www-form-urlencoded';Accept='application/json'};$response=& $HttpPostAdapter $endpoint $headers $body 15 65536;if($null -eq $response -or $null -eq $response.PSObject.Properties['status_code'] -or [int]$response.status_code -ne 200){throw 'OAuth authorization server did not confirm token revocation.'}}
        return Remove-AtaraxiaMcpOAuthCredential $validated $ClientId $CredentialDelete
    }finally{foreach($token in $tokens){$token.value=''};$body='';$response=$null}
}

function Start-AtaraxiaMcpOAuthRevocationAsync([string]$RepositoryRoot,[object]$Server,[string]$ClientId) {
    if([string]::IsNullOrWhiteSpace($RepositoryRoot)){throw 'MCP OAuth revocation requires a repository root.'};$root=[IO.Path]::GetFullPath($RepositoryRoot);$validated=New-AtaraxiaMcpServerConfig $Server;if(-not $validated.enabled){throw 'MCP OAuth revocation requires an enabled server.'};$null=Get-AtaraxiaMcpOAuthCredentialTarget $validated $ClientId;$serverJson=ConvertTo-Json -InputObject $validated -Depth 8 -Compress
    $worker=@'
param($Root,$ServerJson,$ClientId)
$ErrorActionPreference='Stop'
. (Join-Path $Root 'scripts/GuiMcp.ps1')
. (Join-Path $Root 'scripts/GuiMcpCredentials.ps1')
. (Join-Path $Root 'scripts/adapters/WindowsCredentialManagerAdapter.ps1')
$server=New-AtaraxiaMcpServerConfig (ConvertFrom-Json -InputObject $ServerJson -ErrorAction Stop)
$vault=New-AtaraxiaWindowsMcpCredentialVault
$metadataGet={param($Uri,$TimeoutSeconds,$MaximumResponseBytes)Invoke-AtaraxiaMcpOAuthMetadataHttpGet $Uri $TimeoutSeconds $MaximumResponseBytes}.GetNewClosure()
$protected=Get-AtaraxiaMcpProtectedResourceMetadata $server '' $metadataGet
$issuers=@(Get-AtaraxiaMcpAuthorizationServerUris $protected)
if($issuers.Count -ne 1){throw 'OAuth revocation requires exactly one advertised authorization server.'}
$metadata=Get-AtaraxiaMcpAuthorizationServerMetadata ([Uri]$issuers[0]) $metadataGet
$record=Get-AtaraxiaMcpOAuthCredential $server $ClientId $vault.read
try{$httpPost={param($Uri,$Headers,$Body,$TimeoutSeconds,$MaximumResponseBytes)Invoke-AtaraxiaMcpOAuthTokenHttpPost $Uri $Headers $Body $TimeoutSeconds $MaximumResponseBytes}.GetNewClosure();$null=Revoke-AtaraxiaMcpOAuthGrant $server $metadata $ClientId $record $httpPost $vault.delete;return [pscustomobject]@{revoked=$true;server_id=$server.id;client_id=$ClientId}}finally{if($null -ne $record){$record.access_token='';$record.refresh_token=''}}
'@
    $runspace=[Management.Automation.Runspaces.RunspaceFactory]::CreateRunspace();$runspace.ApartmentState=[Threading.ApartmentState]::MTA;$runspace.ThreadOptions=[Management.Automation.Runspaces.PSThreadOptions]::ReuseThread;$runspace.Open();$powershell=[PowerShell]::Create();$powershell.Runspace=$runspace
    try{$null=$powershell.AddScript($worker).AddArgument($root).AddArgument($serverJson).AddArgument($ClientId);$async=$powershell.BeginInvoke();return [pscustomobject]@{powershell=$powershell;runspace=$runspace;async=$async;disposed=$false}}
    catch{$powershell.Dispose();$runspace.Dispose();throw}
}

function Complete-AtaraxiaMcpOAuthRevocationAsync([object]$Operation) {
    if($null -eq $Operation -or [bool]$Operation.disposed){throw 'MCP OAuth revocation worker is missing or already disposed.'};if(-not $Operation.async.IsCompleted){return [pscustomobject]@{completed=$false;revoked=$false}}
    try{$output=@($Operation.powershell.EndInvoke($Operation.async));if($Operation.powershell.HadErrors -or $output.Count -ne 1 -or $null -eq $output[0] -or $null -eq $output[0].PSObject.Properties['revoked'] -or -not [bool]$output[0].revoked){throw 'MCP OAuth revocation worker failed.'};return [pscustomobject]@{completed=$true;revoked=$true;server_id=[string]$output[0].server_id;client_id=[string]$output[0].client_id}}catch{return [pscustomobject]@{completed=$true;revoked=$false;error=$_.Exception.GetType().FullName}}finally{$Operation.powershell.Dispose();$Operation.runspace.Dispose();$Operation.disposed=$true}
}

function Stop-AtaraxiaMcpOAuthRevocationAsync([object]$Operation) {
    if($null -eq $Operation -or [bool]$Operation.disposed){return};try{$Operation.powershell.Stop()}catch{};$Operation.powershell.Dispose();$Operation.runspace.Dispose();$Operation.disposed=$true
}

function Get-AtaraxiaMcpOAuthAccessToken([object]$Server,[string]$ClientId,[scriptblock]$CredentialRead,[scriptblock]$CredentialWrite,[scriptblock]$TokenPostAdapter,[DateTimeOffset]$Now=[DateTimeOffset]::UtcNow,[int]$RefreshBeforeExpirySeconds=60) {
    if($RefreshBeforeExpirySeconds -lt 0 -or $RefreshBeforeExpirySeconds -gt 3600){throw 'MCP OAuth refresh threshold is invalid.'}
    $record=Get-AtaraxiaMcpOAuthCredential $Server $ClientId $CredentialRead;if($null -eq $record){throw 'No MCP OAuth credential is stored for this server and client.'}
    $expires=[DateTimeOffset]::Parse($record.expires_at);if($expires -gt $Now.AddSeconds($RefreshBeforeExpirySeconds)){return [string]$record.access_token}
    if([string]::IsNullOrEmpty($record.refresh_token)){throw 'MCP OAuth access token expired and no refresh token is available.'}
    if($TokenPostAdapter -isnot [scriptblock]){throw 'MCP OAuth token POST adapter is required to refresh an expiring credential.'}
    $refreshed=Invoke-AtaraxiaMcpOAuthTokenRefresh ([Uri]$record.token_endpoint) $ClientId $record.refresh_token ([Uri]$record.endpoint) ([string[]]$record.granted_scopes) $TokenPostAdapter $Now
    if([string]::IsNullOrEmpty($refreshed.refresh_token)){$refreshed.refresh_token=$record.refresh_token}
    $null=Set-AtaraxiaMcpOAuthCredential $Server $ClientId ([Uri]$record.token_endpoint) $refreshed $CredentialWrite $Now
    return [string]$refreshed.access_token
}

function New-AtaraxiaMcpOAuthStreamableHttpTransport([string]$ClientId,[scriptblock]$CredentialRead,[scriptblock]$CredentialWrite,[scriptblock]$OAuthTokenPostAdapter=$null,[scriptblock]$McpHttpPostAdapter=$null,[scriptblock]$NowProvider=$null) {
    if([string]::IsNullOrWhiteSpace($ClientId) -or $ClientId.Length -gt 512 -or $ClientId -match '[\x00-\x20\x7f]'){throw 'MCP OAuth client ID is empty, oversized, or contains whitespace/control characters.'}
    if($CredentialRead -isnot [scriptblock] -or $CredentialWrite -isnot [scriptblock]){throw 'MCP OAuth transport requires credential read and write adapters.'}
    if($null -eq $OAuthTokenPostAdapter){$OAuthTokenPostAdapter={param($Uri,$Headers,$Body,$TimeoutSeconds,$MaximumResponseBytes)Invoke-AtaraxiaMcpOAuthTokenHttpPost $Uri $Headers $Body $TimeoutSeconds $MaximumResponseBytes}.GetNewClosure()}elseif($OAuthTokenPostAdapter -isnot [scriptblock]){throw 'MCP OAuth token POST adapter is invalid.'}
    if($null -eq $McpHttpPostAdapter){$McpHttpPostAdapter={param($Uri,$Headers,$Body,$TimeoutSeconds,$MaximumResponseBytes)Invoke-AtaraxiaMcpHttpPost $Uri $Headers $Body $TimeoutSeconds $MaximumResponseBytes}.GetNewClosure()}elseif($McpHttpPostAdapter -isnot [scriptblock]){throw 'MCP Streamable HTTP POST adapter is invalid.'}
    if($null -eq $NowProvider){$NowProvider={return [DateTimeOffset]::UtcNow}.GetNewClosure()}elseif($NowProvider -isnot [scriptblock]){throw 'MCP OAuth clock adapter is invalid.'}
    $serverValidator=Get-Command New-AtaraxiaMcpServerConfig -ErrorAction Stop;$accessTokenCommand=Get-Command Get-AtaraxiaMcpOAuthAccessToken -ErrorAction Stop;$httpTransportCommand=Get-Command Invoke-AtaraxiaMcpStreamableHttp -ErrorAction Stop
    $accessTokenProvider={param($Server)$now=& $NowProvider;if($now -isnot [DateTimeOffset]){throw 'MCP OAuth clock adapter returned an invalid timestamp.'};$validated=& $serverValidator $Server;return & $accessTokenCommand $validated $ClientId $CredentialRead $CredentialWrite $OAuthTokenPostAdapter $now}.GetNewClosure()
    return {param($Server,$Request)& $httpTransportCommand $Server $Request $McpHttpPostAdapter $null $accessTokenProvider}.GetNewClosure()
}

function New-AtaraxiaMcpConfiguredServerTransport([object]$Server,[scriptblock]$CredentialRead,[scriptblock]$CredentialWrite,[scriptblock]$OAuthTokenPostAdapter=$null,[scriptblock]$McpHttpPostAdapter=$null,[scriptblock]$NowProvider=$null,[object]$HarnessSettings=$null,[object]$StdioProcessPort=$null,[string]$WorkingDirectory='',[object]$SharedStdioState=$null) {
    $validated=New-AtaraxiaMcpServerConfig $Server
    if($validated.transport -ceq 'stdio'){if($null -eq (Get-Command New-AtaraxiaMcpStdioTransport -ErrorAction SilentlyContinue)){throw 'MCP stdio adapter is required.'};return New-AtaraxiaMcpStdioTransport $validated $HarnessSettings $StdioProcessPort $WorkingDirectory $SharedStdioState}
    if($CredentialRead -isnot [scriptblock] -or $CredentialWrite -isnot [scriptblock]){throw 'MCP configured transport requires credential read and write adapters.'}
    if([string]::IsNullOrEmpty($validated.oauth_client_id)){return New-AtaraxiaMcpStreamableHttpTransport $CredentialRead}
    return New-AtaraxiaMcpOAuthStreamableHttpTransport $validated.oauth_client_id $CredentialRead $CredentialWrite $OAuthTokenPostAdapter $McpHttpPostAdapter $NowProvider
}

function Connect-AtaraxiaMcpOAuthServer([object]$Server,[string]$ClientId,[string[]]$Scopes,[scriptblock]$MetadataGetAdapter,[scriptblock]$ListenerStart,[scriptblock]$ListenerStop,[scriptblock]$OpenAuthorizationPage,[scriptblock]$WaitForCallback,[scriptblock]$TokenPostAdapter,[scriptblock]$CredentialWrite,[scriptblock]$RandomBytesAdapter=$null,[scriptblock]$NowProvider=$null) {
    foreach($adapter in @($MetadataGetAdapter,$ListenerStart,$ListenerStop,$OpenAuthorizationPage,$WaitForCallback,$TokenPostAdapter,$CredentialWrite)){if($adapter -isnot [scriptblock]){throw 'MCP OAuth connect requires metadata, callback, browser, token, and credential adapters.'}}
    if($null -eq $RandomBytesAdapter){$RandomBytesAdapter={param($Length)$bytes=[byte[]]::new($Length);$generator=[Security.Cryptography.RandomNumberGenerator]::Create();try{$generator.GetBytes($bytes);return ,$bytes}finally{$generator.Dispose()}}.GetNewClosure()}elseif($RandomBytesAdapter -isnot [scriptblock]){throw 'MCP OAuth random byte adapter is invalid.'}
    if($null -eq $NowProvider){$NowProvider={return [DateTimeOffset]::UtcNow}.GetNewClosure()}elseif($NowProvider -isnot [scriptblock]){throw 'MCP OAuth clock adapter is invalid.'}
    $serverValidator=Get-Command New-AtaraxiaMcpServerConfig -ErrorAction Stop;$protectedMetadataCommand=Get-Command Get-AtaraxiaMcpProtectedResourceMetadata -ErrorAction Stop;$issuerListCommand=Get-Command Get-AtaraxiaMcpAuthorizationServerUris -ErrorAction Stop;$authorizationMetadataCommand=Get-Command Get-AtaraxiaMcpAuthorizationServerMetadata -ErrorAction Stop;$startAuthorizationCommand=Get-Command Start-AtaraxiaMcpOAuthAuthorization -ErrorAction Stop;$completeAuthorizationCommand=Get-Command Complete-AtaraxiaMcpOAuthAuthorization -ErrorAction Stop;$stopListenerCommand=Get-Command Stop-AtaraxiaMcpOAuthListener -ErrorAction Stop;$saveCredentialCommand=Get-Command Set-AtaraxiaMcpOAuthCredential -ErrorAction Stop
    $validated=& $serverValidator $Server;if(-not $validated.enabled){throw 'MCP OAuth connection requires an enabled server.'};$null=Get-AtaraxiaMcpOAuthCredentialTarget $validated $ClientId
    $now=& $NowProvider;if($now -isnot [DateTimeOffset]){throw 'MCP OAuth clock adapter returned an invalid timestamp.'}
    $operation=$null;$tokenRecord=$null
    try{
        $protected=& $protectedMetadataCommand $validated '' $MetadataGetAdapter;$issuers=@(& $issuerListCommand $protected);if($issuers.Count -ne 1){throw 'MCP OAuth connect requires exactly one advertised authorization server.'}
        $metadata=& $authorizationMetadataCommand ([Uri]$issuers[0]) $MetadataGetAdapter
        $operation=& $startAuthorizationCommand $validated $metadata $ClientId $Scopes $ListenerStart $ListenerStop $OpenAuthorizationPage $RandomBytesAdapter $now 300
        $callback=& $WaitForCallback $operation;if($callback -isnot [Uri]){throw 'MCP OAuth callback adapter did not return an absolute URI.'}
        $tokenRecord=& $completeAuthorizationCommand $operation $callback $TokenPostAdapter $now
        $null=& $saveCredentialCommand $validated $ClientId ([Uri]$metadata.token_endpoint) $tokenRecord $CredentialWrite $now
        return [pscustomobject][ordered]@{connected=$true;server_id=$validated.id;client_id=$ClientId;issuer=[string]$metadata.issuer;granted_scopes=[string[]]@($tokenRecord.granted_scopes);expires_at=[string]$tokenRecord.expires_at}
    }finally{
        if($null -ne $operation){if($null -ne $operation.authorization){$operation.authorization.code_verifier=''};if(-not [bool]$operation.listener_stopped){$operation.consumed=$true;try{& $stopListenerCommand $operation}catch{}}}
        if($null -ne $tokenRecord){$tokenRecord.access_token='';$tokenRecord.refresh_token=''}
    }
}
