[CmdletBinding()]
param()

$ErrorActionPreference='Stop'
$repositoryRoot=Split-Path -Parent $PSScriptRoot
. (Join-Path $repositoryRoot 'scripts/StructuredData.ps1')
. (Join-Path $repositoryRoot 'scripts/GuiMcp.ps1')

$source=@'
using System;
using System.Collections.Concurrent;
using System.IO;
using System.Net;
using System.Net.Sockets;
using System.Text;
using System.Text.Json;
using System.Threading;

public static class AtaraxiaMcpLoopbackFixture
{
    private static TcpListener listener;
    private static Thread worker;
    public static readonly ConcurrentQueue<string> Methods = new ConcurrentQueue<string>();
    public static readonly ConcurrentQueue<string> Errors = new ConcurrentQueue<string>();
    public static readonly ConcurrentQueue<string> Events = new ConcurrentQueue<string>();

    public static string Prefix { get; private set; }

    public static void Start()
    {
        listener = new TcpListener(IPAddress.Loopback, 0);
        listener.Start();
        int port = ((IPEndPoint)listener.LocalEndpoint).Port;
        Prefix = "http://127.0.0.1:" + port.ToString() + "/";
        worker = new Thread(Serve) { IsBackground = true, Name = "Ataraxia MCP loopback fixture" };
        worker.Start();
    }

    private static void Serve()
    {
        while (listener != null)
        {
            TcpClient client;
            try { client = listener.AcceptTcpClient(); }
            catch { if (listener == null) return; throw; }
            try
            {
                using var stream = client.GetStream();
                var headerBytes = new MemoryStream();
                while (true)
                {
                    int value = stream.ReadByte();
                    if (value < 0) throw new EndOfStreamException("Incomplete HTTP request headers.");
                    headerBytes.WriteByte((byte)value);
                    var headerData = headerBytes.ToArray();
                    int length = headerData.Length;
                    if (length >= 4 && headerData[length-4] == 13 && headerData[length-3] == 10 && headerData[length-2] == 13 && headerData[length-1] == 10) break;
                    if (length > 16384) throw new InvalidDataException("HTTP headers exceeded the test limit.");
                }
                string headers = Encoding.ASCII.GetString(headerBytes.ToArray());
                int contentLength = 0;
                foreach (var line in headers.Split(new[] { "\r\n" }, StringSplitOptions.RemoveEmptyEntries))
                    if (line.StartsWith("Content-Length:", StringComparison.OrdinalIgnoreCase)) contentLength = Int32.Parse(line.Substring(15).Trim());
                if (contentLength < 1 || contentLength > 1048576) throw new InvalidDataException("HTTP body length was invalid.");
                var body = new byte[contentLength];
                int offset = 0;
                while (offset < body.Length) { int read = stream.Read(body, offset, body.Length-offset); if (read == 0) throw new EndOfStreamException("Incomplete HTTP body."); offset += read; }
                string requestBody = Encoding.UTF8.GetString(body);
                using var document = JsonDocument.Parse(requestBody);
                var root = document.RootElement;
                var method = root.GetProperty("method").GetString();
                var id = root.GetProperty("id").GetInt64();
                Methods.Enqueue(method);
                Events.Enqueue("request-read:" + method + ":" + offset.ToString() + "/" + contentLength.ToString());
                string response;
                if (method == "resources/list")
                    response = "{\"jsonrpc\":\"2.0\",\"id\":" + id + ",\"result\":{\"resources\":[{\"name\":\"Fixture guide\",\"title\":\"Local guide\",\"uri\":\"ataraxia://fixture/guide\",\"mimeType\":\"text/plain\"}]}}";
                else if (method == "resources/templates/list")
                    response = "{\"jsonrpc\":\"2.0\",\"id\":" + id + ",\"result\":{\"resourceTemplates\":[{\"name\":\"Fixture project file\",\"title\":\"Project file\",\"uriTemplate\":\"ataraxia://fixture/project/{project}/file/{name}\",\"mimeType\":\"text/plain\"}]}}";
                else if (method == "resources/read")
                {
                    string uri = root.GetProperty("params").GetProperty("uri").GetString();
                    string text = uri == "ataraxia://fixture/guide" ? "Loopback resource text" : "Loopback template text: " + uri;
                    response = "{\"jsonrpc\":\"2.0\",\"id\":" + id + ",\"result\":{\"contents\":[{\"uri\":" + JsonSerializer.Serialize(uri) + ",\"mimeType\":\"text/plain\",\"text\":" + JsonSerializer.Serialize(text) + "}]}}";
                }
                else
                    response = "{\"jsonrpc\":\"2.0\",\"id\":" + id + ",\"error\":{\"code\":-32601,\"message\":\"Method not found\"}}";
                var payloadBytes = Encoding.UTF8.GetBytes(response);
                var responseHeaders = Encoding.ASCII.GetBytes("HTTP/1.1 200 OK\r\nContent-Type: application/json; charset=utf-8\r\nContent-Length: " + payloadBytes.Length + "\r\nConnection: close\r\n\r\n");
                stream.Write(responseHeaders, 0, responseHeaders.Length);
                stream.Write(payloadBytes, 0, payloadBytes.Length);
                stream.Flush();
                client.Client.Shutdown(SocketShutdown.Send);
                Events.Enqueue("response-sent:" + method + ":" + payloadBytes.Length.ToString());
                client.ReceiveTimeout = 2000;
                int trailing = stream.ReadByte();
                if (trailing >= 0) throw new InvalidDataException("HTTP client sent data after its request body.");
                Events.Enqueue("client-closed:" + method);
            }
            catch (Exception error) { Errors.Enqueue(error.ToString()); Events.Enqueue("request-error:" + error.GetType().FullName); }
            finally { client.Close(); }
        }
    }

    public static void Stop()
    {
        if (listener != null) { var stopping = listener; listener = null; try { stopping.Stop(); } catch (ObjectDisposedException) { } }
        if (worker != null && worker.IsAlive) worker.Join(TimeSpan.FromSeconds(3));
    }
}
'@

$fixtureType=$null
try {
    Add-Type -TypeDefinition $source -Language CSharp
    $fixtureType='AtaraxiaMcpLoopbackFixture' -as [type];if($null -eq $fixtureType){throw 'The local TCP fixture type was not loaded.'};$null=$fixtureType.GetMethod('Start').Invoke($null,@());$prefix=[string]$fixtureType.GetProperty('Prefix').GetValue($null)
    $server=[pscustomobject]@{id='loopback-fixture';name='Loopback fixture';endpoint=($prefix+'mcp');enabled=$true;transport='streamable-http'}
    $transport=New-AtaraxiaMcpStreamableHttpTransport
    try{$resources=@(Get-AtaraxiaMcpResourceCatalog $server $transport)}catch{$details=$fixtureType.GetField('Errors').GetValue($null).ToArray() -join "`n";throw "Loopback resource discovery failed: $($_.Exception.Message) $details"}
    if($resources.Count -ne 1 -or $resources[0].uri -cne 'ataraxia://fixture/guide'){throw 'Loopback MCP resource discovery returned an unexpected catalog.'}
    $content=Read-AtaraxiaMcpResource $server $resources[0] $transport
    if($content.text -cne 'Loopback resource text'){throw 'Loopback MCP resource read returned unexpected text.'}
    $templates=@(Get-AtaraxiaMcpResourceTemplateCatalog $server $transport)
    if($templates.Count -ne 1 -or $templates[0].uriTemplate -cne 'ataraxia://fixture/project/{project}/file/{name}'){throw 'Loopback MCP resource-template discovery returned an unexpected catalog.'}
    $templateResource=Expand-AtaraxiaMcpResourceTemplate $templates[0] ([pscustomobject]@{project='日本語';name='notes & plans.md'})
    $templateContent=Read-AtaraxiaMcpResource $server $templateResource $transport
    if($templateContent.text -cne 'Loopback template text: ataraxia://fixture/project/%E6%97%A5%E6%9C%AC%E8%AA%9E/file/notes%20%26%20plans.md'){throw 'Loopback MCP resource-template expansion and read returned unexpected content.'}
    $methods=$fixtureType.GetField('Methods').GetValue($null).ToArray()
    if(($methods -join ',') -cne 'resources/list,resources/read,resources/templates/list,resources/read'){throw 'Loopback MCP requests did not use the expected resources/list, resources/read, resources/templates/list, resources/read sequence.'}
    Write-Output 'PASS: Production Streamable HTTP transport listed, expanded, and read static and templated text resources through an isolated loopback listener.'
} catch {
    if($null -ne $fixtureType){$methods=@($fixtureType.GetField('Methods').GetValue($null).ToArray()) -join ',';$errors=@($fixtureType.GetField('Errors').GetValue($null).ToArray()) -join "`n";$events=@($fixtureType.GetField('Events').GetValue($null).ToArray()) -join ',';throw "MCP resources loopback integration failed after methods [$methods]: $($_.Exception.Message) Fixture errors: $errors Events: $events"}
    throw
} finally {
    if($null -ne $fixtureType){$null=$fixtureType.GetMethod('Stop').Invoke($null,@())}
}
