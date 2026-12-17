# 하위 에이전트용: AI 요청이 들어올 때까지 기다렸다가 요청 파일 경로와 내용을 한 번 출력한다.
# 요청이 없으면 최대 -Seconds 초 기다린 뒤 NONE 을 출력한다. 종료 신호 파일(STOP-AGENT)이 있으면 STOP 을 출력한다.
param([int]$Seconds = 480)
$dir  = Join-Path $PSScriptRoot 'inbox'
$stop = Join-Path $PSScriptRoot 'STOP-AGENT'
New-Item -ItemType Directory -Force $dir | Out-Null
[Console]::OutputEncoding = [Text.Encoding]::UTF8
$end = (Get-Date).AddSeconds($Seconds)
while ((Get-Date) -lt $end) {
  if (Test-Path $stop) { 'STOP'; exit 0 }
  $f = Get-ChildItem $dir -Filter '*.req.json' -ErrorAction SilentlyContinue | Sort-Object LastWriteTime | Select-Object -First 1
  if ($f) {
    Start-Sleep -Milliseconds 300
    "REQUEST_FILE: $($f.FullName)"
    "ANSWER_FILE: " + (Join-Path (Join-Path $PSScriptRoot 'outbox') ($f.Name -replace '\.req\.json$', '.res.json'))
    '--- BODY ---'
    [IO.File]::ReadAllText($f.FullName, [Text.Encoding]::UTF8)
    # 같은 요청을 다시 집지 않도록 이름을 바꿔 둔다
    Rename-Item $f.FullName ($f.Name -replace '\.req\.json$', '.taken.json') -Force
    exit 0
  }
  Start-Sleep -Milliseconds 700
}
'NONE'
