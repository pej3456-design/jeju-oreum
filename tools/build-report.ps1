# docs/설문결과.xlsx 를 읽어 report.html 을 새로 만듭니다. (엑셀이 설치된 PC에서 실행)
#   실행:  powershell -File tools\build-report.ps1
$root = Split-Path $PSScriptRoot -Parent
$src = Join-Path $root 'docs\설문결과.xlsx'
$xl = New-Object -ComObject Excel.Application; $xl.Visible = $false; $xl.DisplayAlerts = $false
try {
  $wb = $xl.Workbooks.Open($src, 0, $true); $v = $wb.Worksheets.Item(1).UsedRange.Value2
  $rows = $v.GetLength(0); $cols = $v.GetLength(1)
  $data = @()
  for ($r = 2; $r -le $rows; $r++) {            # 1행은 머리글, 1열은 타임스탬프라 건너뜀
    $o = @(); for ($c = 2; $c -le $cols; $c++) { $o += [string]$v[$r, $c] }; $data += ,$o
  }
  $wb.Close($false)
} finally { $xl.Quit(); [void][Runtime.InteropServices.Marshal]::ReleaseComObject($xl) }
$json = ConvertTo-Json -InputObject $data -Depth 4 -Compress
$tpl = [IO.File]::ReadAllText((Join-Path $PSScriptRoot 'report.template.html'), [Text.Encoding]::UTF8)
[IO.File]::WriteAllText((Join-Path $root 'report.html'), $tpl.Replace('__DATA__', $json), (New-Object Text.UTF8Encoding($false)))
"report.html 을 만들었습니다. 응답 $($data.Count)건"
