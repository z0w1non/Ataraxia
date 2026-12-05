[CmdletBinding()]
param([Parameter(Mandatory=$true)][string]$RepositoryRoot)

Set-StrictMode -Version Latest
$ErrorActionPreference='Stop'
$root=[IO.Path]::GetFullPath($RepositoryRoot)
$projectsRoot=[IO.Path]::GetFullPath((Join-Path $root 'projects'))
$runtimeRoot=[IO.Path]::GetFullPath((Join-Path $root 'runtime/core-chain-disabled-e2e'))
$id=[guid]::NewGuid().ToString('N')
$projectName="Ataraxia-e2e-$id";$project=Join-Path $projectsRoot $projectName
$marker=Join-Path $project '.ataraxia-e2e-owned';$sessionPath=$null;$api=$null;$child=$null
$originalUserDataDirectory=$env:ATARAXIA_USER_DATA_DIRECTORY
function Quote-CoreChainArgument([string]$Value){return '"'+$Value.Replace('"','\"')+'"'}
try {
    New-Item -ItemType Directory -Path $runtimeRoot,$project -Force|Out-Null
    [IO.File]::WriteAllText($marker,$id,[Text.UTF8Encoding]::new($false))
    if(-not ('AtaraxiaCoreChainDisabledFakeApi' -as [type])){
        Add-Type -TypeDefinition @'
using System;using System.Collections.Concurrent;using System.IO;using System.Net;using System.Net.Sockets;using System.Text;using System.Threading;
public sealed class AtaraxiaCoreChainDisabledFakeApi:IDisposable{
 readonly TcpListener listener;readonly Thread worker;volatile bool stopping;int count;
 public readonly ConcurrentQueue<string> Requests=new ConcurrentQueue<string>();public string Prefix{get;private set;}
 public AtaraxiaCoreChainDisabledFakeApi(){listener=new TcpListener(IPAddress.Loopback,0);listener.Start();Prefix="http://127.0.0.1:"+((IPEndPoint)listener.LocalEndpoint).Port+"/";worker=new Thread(Serve);worker.IsBackground=true;worker.Start();}
 static string Read(NetworkStream s){var h=new MemoryStream();int m=0;byte[] d={13,10,13,10};while(h.Length<65536){int b=s.ReadByte();if(b<0)throw new IOException();h.WriteByte((byte)b);if((byte)b==d[m])m++;else m=((byte)b==13)?1:0;if(m==4)break;}string hs=Encoding.ASCII.GetString(h.ToArray());int n=0;foreach(string l in hs.Split(new string[]{"\r\n"},StringSplitOptions.None))if(l.StartsWith("Content-Length:",StringComparison.OrdinalIgnoreCase))int.TryParse(l.Substring(15).Trim(),out n);byte[] body=new byte[n];int o=0;while(o<n){int c=s.Read(body,o,n-o);if(c<=0)throw new IOException();o+=c;}return hs+Encoding.UTF8.GetString(body);}
 static void Reply(NetworkStream s,string b){byte[] x=Encoding.UTF8.GetBytes(b);byte[] h=Encoding.ASCII.GetBytes("HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nContent-Length: "+x.Length+"\r\nConnection: close\r\n\r\n");s.Write(h,0,h.Length);s.Write(x,0,x.Length);}
 static string Esc(string s){return s.Replace("\\","\\\\").Replace("\"","\\\"").Replace("\r","\\r").Replace("\n","\\n");}
 void Serve(){while(!stopping){TcpClient c=null;try{c=listener.AcceptTcpClient();}catch{if(stopping)return;continue;}try{using(c)using(NetworkStream s=c.GetStream()){string q=Read(s);int a=q.IndexOf(' '),b=q.IndexOf(' ',a+1);string p=q.Substring(a+1,b-a-1);if(p=="/api/extra/tokencount")Reply(s,"{\"value\":16}");else if(p=="/v1/chat/completions"){string req=q.Substring(q.IndexOf("\r\n\r\n",StringComparison.Ordinal)+4);Requests.Enqueue(req);int i=Interlocked.Increment(ref count);string answer=i==1?"{\\\"findings\\\":[\\\"6と7の積は42です。\\\"],\\\"workspace_sources\\\":[],\\\"open_questions\\\":[],\\\"role_text\\\":\\\"積を計算しました。\\\",\\\"result\\\":\\\"6×7=42です。\\\"}":"{\\\"role_text\\\":\\\"回答を作成しました。\\\",\\\"response_text\\\":\\\"6 × 7 = 42です。\\\",\\\"result\\\":\\\"調査結果に基づき回答しました。\\\"}";Reply(s,"{\"choices\":[{\"message\":{\"role\":\"assistant\",\"content\":\""+answer+"\"},\"finish_reason\":\"stop\"}]}");}else Reply(s,"{}" );}}catch{try{c.Close();}catch{}}}}
 public void Dispose(){stopping=true;try{listener.Stop();}catch{}try{worker.Join(2000);}catch{}}
}
'@ -Language CSharp
    }
    . (Join-Path $root 'scripts/AgentCore.ps1');. (Join-Path $root 'scripts/SessionStore.ps1');. (Join-Path $root 'scripts/CommonPrompts.ps1')
    Set-AppLanguage 'Japanese';$contracts=Import-RoleContracts ([pscustomobject]@{})
    $session=New-AtaraxiaSession $project $contracts 'Core連鎖無効E2E';$sessionPath=$session.path
    $taskPath=Join-Path $sessionPath ([string]$session.task_file);$task=Read-AtaraxiaJsonStoreFile $taskPath
    $task.goal='What is 6 multiplied by 7?';$task.working_directory=(Join-Path $sessionPath 'workspace');Write-AtaraxiaJsonStoreFile $taskPath $task
    $session.title_generated=$true;Write-AtaraxiaJsonStoreFile (Join-Path $sessionPath 'session.json') $session
    Set-AtaraxiaProjectCoreWorkflowEnabled $project $false
    $api=[AtaraxiaCoreChainDisabledFakeApi]::new()
    $settingsPath=Join-Path $project 'koboldcpp-settings.json';Copy-Item (Join-Path $root 'configs/koboldcpp-settings.json') $settingsPath
    $settings=Get-Content $settingsPath -Raw -Encoding UTF8|ConvertFrom-Json;$port=([uri]$api.Prefix).Port;$settings.server.host='127.0.0.1';$settings.server.port=$port;$settings.server.generate_path='/v1/chat/completions';foreach($p in @($settings.connection_profiles)){$p.host='127.0.0.1';$p.port=$port;$p.generate_path='/v1/chat/completions'};[IO.File]::WriteAllText($settingsPath,($settings|ConvertTo-Json -Depth 100),[Text.UTF8Encoding]::new($false))
    $config=Get-Content (Join-Path $root 'configs/config.json') -Raw -Encoding UTF8|ConvertFrom-Json;$config.api_server=$api.Prefix.TrimEnd('/');$config.project_name=$projectName;$config.resources_root=$root;$config.resources_user='default-user';$config|Add-Member koboldcpp_settings_path $settingsPath -Force;$config|Add-Member role_contracts_path (Join-Path $root 'configs/role-contracts.json') -Force;$config|Add-Member workflow_settings_path (Join-Path $root 'configs/workflow-settings.json') -Force;$config|Add-Member agent_harness_path (Join-Path $root 'configs/agent-harness.json') -Force
    $configPath=Join-Path $project 'config.json';[IO.File]::WriteAllText($configPath,($config|ConvertTo-Json -Depth 100),[Text.UTF8Encoding]::new($false))
    $env:ATARAXIA_USER_DATA_DIRECTORY=Join-Path $project 'user-data';$pwsh=(Get-Command pwsh).Source;$runner=Join-Path $root 'scripts/Invoke-Agent.ps1';$taskPath=[IO.Path]::GetFullPath($taskPath)
    $child=Start-Process -FilePath $pwsh -ArgumentList (@('-NoProfile','-File',(Quote-CoreChainArgument $runner),'-Run',(Quote-CoreChainArgument $taskPath),'-ConfigPath',(Quote-CoreChainArgument $configPath),'-Step','-1') -join ' ') -WindowStyle Hidden -PassThru -RedirectStandardOutput (Join-Path $runtimeRoot "$id-out.log") -RedirectStandardError (Join-Path $runtimeRoot "$id-err.log")
    if(-not $child.WaitForExit(90000)){try{$child.Kill()}catch{};throw 'Core-disabled CLI workflow exceeded 90 seconds.'};$child.Refresh()
    $calls=@($api.Requests.ToArray());if($child.ExitCode -ne 0){throw "CLI exited $($child.ExitCode): $([IO.File]::ReadAllText((Join-Path $runtimeRoot "$id-err.log")))"};if($calls.Count -ne 2){throw "Expected researcher and reporter calls only, got $($calls.Count)."}
    $state=Get-Content (Join-Path $sessionPath 'state.json') -Raw -Encoding UTF8|ConvertFrom-Json;$roles=@($state.history|Where-Object status -eq 'complete'|ForEach-Object role);if(($roles -join ',') -cne 'researcher,reporter'){throw "Unexpected executed role sequence: $($roles -join ',')."};if([string]$state.phase -cne 'Complete' -or [string]$state.results.Q1_Report.response_text -cne '6 × 7 = 42です。'){throw 'The final answer was not persisted in the terminal state.'}
    foreach($call in $calls){$req=$call|ConvertFrom-Json;if(@($req.messages|Where-Object{$_.content -match 'Core'}).Count -gt 0){throw 'A Core prompt was sent despite the project setting.'}}
    Write-Output "PASS: Core chaining disabled through project metadata; CLI made researcher and reporter calls only and persisted the final answer."
    Write-Output ("Evidence: project={0}; completion_calls={1}; roles={2}; final_answer_persisted={3}" -f $projectName,$calls.Count,($roles -join ' -> '),$state.results.Q1_Report.response_text)
} finally {
    if($child -and -not $child.HasExited){try{$child.Kill();$child.WaitForExit()}catch{}}
    if($api){$api.Dispose()}
    if($originalUserDataDirectory){$env:ATARAXIA_USER_DATA_DIRECTORY=$originalUserDataDirectory}else{Remove-Item Env:ATARAXIA_USER_DATA_DIRECTORY -ErrorAction SilentlyContinue}
    if(Test-Path -LiteralPath $project -PathType Container){$actual=[IO.Path]::GetFullPath((Resolve-Path -LiteralPath $project).Path);$expected=[IO.Path]::GetFullPath($projectsRoot).TrimEnd('\')+'\'+$projectName;if($actual -ceq $expected -and (Test-Path -LiteralPath $marker -PathType Leaf) -and [IO.File]::ReadAllText($marker) -ceq $id){$items=@(Get-ChildItem -LiteralPath $project -Force -Recurse);if(@($items|Where-Object{($_.Attributes -band [IO.FileAttributes]::ReparsePoint)-ne 0}).Count -eq 0){Remove-Item -LiteralPath $project -Recurse -Force}}}
}
