# 내 컴퓨터에서만 쓰는 AI 추천 테스트 서버
#  - 앱 파일(index.html 등)을 http://localhost:8787/ 으로 보여 주고
#  - 화면의 AI 추천 요청(POST /recommend)을 받아 tools/ai-test/inbox 에 넣은 뒤
#  - 하위 에이전트가 tools/ai-test/outbox 에 답을 쓰면 그 답을 화면으로 돌려줍니다.
# 실행:  powershell -ExecutionPolicy Bypass -File tools\test-ai-server.ps1
# 끄기:  이 창에서 Ctrl+C  (또는 tools\ai-test\STOP-SERVER 파일을 만들면 종료)

param([int]$Port = 8787, [int]$WaitSeconds = 150)

$root   = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$inbox  = Join-Path $root 'tools\ai-test\inbox'
$outbox = Join-Path $root 'tools\ai-test\outbox'
New-Item -ItemType Directory -Force $inbox, $outbox | Out-Null
$stopFile = Join-Path $root 'tools\ai-test\STOP-SERVER'
Remove-Item $stopFile -ErrorAction SilentlyContinue

$utf8 = New-Object System.Text.UTF8Encoding($false)
$mime = @{ '.html'='text/html; charset=utf-8'; '.js'='text/javascript; charset=utf-8'; '.json'='application/json; charset=utf-8';
           '.md'='text/markdown; charset=utf-8'; '.webp'='image/webp'; '.png'='image/png'; '.css'='text/css; charset=utf-8' }
# 앱에 필요한 파일만 내보낸다 (루트의 html/js/json, assets, prompts, images). 비밀 파일·도구·문서는 내보내지 않는다.
function Test-Servable([string]$rel) {
  if ($rel -match '(^|[\\/])\.' ) { return $false }
  if ($rel -match '^(assets|prompts|images)[\\/]') { return $true }
  if ($rel -match '^[^\\/]+\.(html|js|json)$') { return $true }
  return $false
}
function Send([System.Net.HttpListenerContext]$ctx, [int]$code, [byte[]]$bytes, [string]$type) {
  $res = $ctx.Response
  $res.StatusCode = $code
  $res.ContentType = $type
  $res.Headers['Access-Control-Allow-Origin']  = '*'
  $res.Headers['Access-Control-Allow-Methods'] = 'POST, GET, OPTIONS'
  $res.Headers['Access-Control-Allow-Headers'] = 'Content-Type'
  $res.Headers['Cache-Control'] = 'no-store'
  $res.ContentLength64 = $bytes.Length
  $res.OutputStream.Write($bytes, 0, $bytes.Length)
  $res.OutputStream.Close()
}
function SendText($ctx, [int]$code, [string]$text, [string]$type = 'text/plain; charset=utf-8') { Send $ctx $code ($utf8.GetBytes($text)) $type }

$listener = New-Object System.Net.HttpListener
$listener.Prefixes.Add("http://localhost:$Port/")
try { $listener.Start() } catch { Write-Host "서버를 열지 못했어요: $($_.Exception.Message)"; exit 1 }
Write-Host "테스트 서버가 열렸어요:  http://localhost:$Port/index.html"
Write-Host "AI 요청 대기 폴더:       $inbox"
Write-Host "끄려면 Ctrl+C"

try {
  while ($listener.IsListening -and -not (Test-Path $stopFile)) {
    $task = $listener.GetContextAsync()
    while (-not $task.Wait(500)) { if (Test-Path $stopFile) { break } }
    if (-not $task.IsCompleted) { break }
    $ctx = $task.Result
    $path = $ctx.Request.Url.AbsolutePath
    try {
      if ($ctx.Request.HttpMethod -eq 'OPTIONS') { Send $ctx 204 ([byte[]]@()) 'text/plain'; continue }

      if ($path -eq '/recommend' -and $ctx.Request.HttpMethod -eq 'POST') {
        $reader = New-Object System.IO.StreamReader($ctx.Request.InputStream, $utf8)
        $body = $reader.ReadToEnd()
        $id = [guid]::NewGuid().ToString('N').Substring(0, 8)
        [IO.File]::WriteAllText((Join-Path $inbox "$id.req.json"), $body, $utf8)
        Write-Host ("[{0}] 요청 {1} 받음 → 하위 에이전트 답을 기다리는 중" -f (Get-Date -Format HH:mm:ss), $id)
        $resFile = Join-Path $outbox "$id.res.json"
        $deadline = (Get-Date).AddSeconds($WaitSeconds); $answer = $null
        while ((Get-Date) -lt $deadline) {
          if (Test-Path $resFile) {
            Start-Sleep -Milliseconds 300
            try { $answer = [IO.File]::ReadAllText($resFile, $utf8); $null = $answer | ConvertFrom-Json; break } catch { $answer = $null }
          }
          Start-Sleep -Milliseconds 400
        }
        Remove-Item (Join-Path $inbox "$id.req.json"), $resFile -ErrorAction SilentlyContinue
        if ($answer) {
          Write-Host ("[{0}] 요청 {1} 답 전달" -f (Get-Date -Format HH:mm:ss), $id)
          $out = @{ text = $answer } | ConvertTo-Json -Compress
          SendText $ctx 200 $out 'application/json; charset=utf-8'
        } else {
          Write-Host ("[{0}] 요청 {1} 시간 초과" -f (Get-Date -Format HH:mm:ss), $id)
          SendText $ctx 504 'no answer in time'
        }
        continue
      }

      if ($ctx.Request.HttpMethod -eq 'GET') {
        $rel = [Uri]::UnescapeDataString($path.TrimStart('/')); if ($rel -eq '') { $rel = 'index.html' }
        if ($rel -eq 'health') { SendText $ctx 200 'ok'; continue }
        $full = [IO.Path]::GetFullPath((Join-Path $root $rel))
        if ($full.StartsWith($root, [StringComparison]::OrdinalIgnoreCase) -and (Test-Servable $rel) -and (Test-Path $full -PathType Leaf)) {
          $ext = [IO.Path]::GetExtension($full).ToLower()
          $type = if ($mime.ContainsKey($ext)) { $mime[$ext] } else { 'application/octet-stream' }
          Send $ctx 200 ([IO.File]::ReadAllBytes($full)) $type
        } else { SendText $ctx 404 'not found' }
        continue
      }
      SendText $ctx 405 'method not allowed'
    } catch {
      try { SendText $ctx 500 'server error' } catch {}
      Write-Host "오류: $($_.Exception.Message)"
    }
  }
} finally { $listener.Stop(); Write-Host '서버를 껐어요.' }
