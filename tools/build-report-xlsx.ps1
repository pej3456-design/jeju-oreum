# docs/설문결과.xlsx 의 응답으로 report.xlsx (문항별 시트 + 연결된 차트)를 만듭니다. (엑셀이 설치된 PC에서 실행)
#   실행:  powershell -File tools\build-report-xlsx.ps1
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent
$src = Join-Path $root 'docs\설문결과.xlsx'
$dst = Join-Path $root 'report.xlsx'

# 엑셀 색상은 BGR 순서입니다.
function Rgb($r, $g, $b) { return [int]($r + $g * 256 + $b * 65536) }
$SEA = Rgb 15 111 122; $TANGERINE = Rgb 242 140 27; $SEA_SOFT = Rgb 214 236 238; $CREAM = Rgb 251 246 234

# ── 문항 정의 (열 번호는 응답 원본 시트 기준: A=응답번호, B=Q1 … K=Q10) ──
$Q = @(
  @{ n=1;  sheet='Q1 연령대';        title='Q1. 연령대를 선택해 주세요.'; col='B'; multi=$false; chart=51;  sort=$false
     opts=@('10대','20대','30대','40대','50대','60대 이상') },
  @{ n=2;  sheet='Q2 거주지';        title='Q2. 거주지는 어디인가요?'; col='C'; multi=$false; chart=5;  sort=$false
     opts=@('수도권 (서울·경기·인천)','수도권 외 국내 지역','해외') },
  @{ n=3;  sheet='Q3 동행 형태';     title='Q3. 이번 제주 여행의 동행 형태는 어떻게 되나요?'; col='D'; multi=$false; chart=57; sort=$false
     opts=@('혼자','연인·부부','아이를 동반한 가족','부모님 등 어르신을 동반한 가족','친구·동료') },
  @{ n=4;  sheet='Q4 이동 수단';     title='Q4. 제주에서 주로 이용한 이동 수단은 무엇인가요?'; col='E'; multi=$false; chart=5; sort=$false
     opts=@('렌터카','자가용 (배편·차량 선적)','버스·택시 등 대중교통','자전거·도보','기타') },
  @{ n=5;  sheet='Q5 불편한 점';     title='Q5. 여행 중 불편을 느낀 부분을 모두 골라 주세요. (복수 선택)'; col='F'; multi=$true; chart=57; sort=$true
     opts=@('대중교통 노선·배차 정보 부족','렌터카·주차 문제','맛집·카페 정보 신뢰 부족 (광고성 후기 등)','숙소 정보와 실제 상태 차이','날씨 변화에 따른 일정 변경','관광지 혼잡·대기 시간','언어·결제 등 의사소통 문제','특별히 불편한 점 없음') },
  @{ n=6;  sheet='Q6 정보 얻는 곳';  title='Q6. 여행 정보를 주로 어디에서 얻나요? (복수 선택)'; col='G'; multi=$true; chart=57; sort=$true
     opts=@('포털 검색 (네이버, 구글 등)','지도 앱 (네이버지도, 카카오맵 등)','SNS (인스타그램, 유튜브 등)','여행 커뮤니티·블로그','지인 추천','공식 관광 안내 (제주관광공사 등)') },
  @{ n=7;  sheet='Q7 일정 불편 정도'; title='Q7. 여행 일정을 짜는 과정은 얼마나 불편했나요?'; col='H'; multi=$false; chart=51; sort=$false
     opts=@('매우 편했다','편했다','보통이다','불편했다','매우 불편했다') },
  @{ n=8;  sheet='Q8 예상 밖 상황';  title='Q8. 예상과 다른 상황에서 가장 큰 문제는 무엇이었나요?'; col='I'; multi=$false; chart=57; sort=$true
     opts=@('대안 장소를 빨리 찾기 어렵다','이동 경로를 다시 짜기 어렵다','예약 변경·취소가 번거롭다','실시간 정보를 확인하기 어렵다','이런 경험이 없다') },
  @{ n=9;  sheet='Q9 필요한 기능';   title='Q9. 제주 여행 앱에 가장 필요한 기능을 골라 주세요. (복수 선택)'; col='J'; multi=$true; chart=57; sort=$true
     opts=@('실시간 대중교통·택시 안내','날씨에 따른 일정 자동 추천','검증된 맛집·카페 후기','오름·자연 명소의 혼잡도 안내','주차장 위치와 빈자리 정보','외국어·결제 지원','휴무일·영업시간 실시간 확인') }
)

# ── 주관식 묶기 규칙 (리포트 report.html 과 같은 규칙, 위에서부터 먼저 맞는 항목) ──
$THEMES = @(
  @('외국어·결제 등 언어 장벽', '(?i)영어|외국|English|Korean|foreign'),
  @('주차 문제', '주차'),
  @('숙소 정보와 실제 차이', '숙소|게스트하우스'),
  @('후기·정보 신뢰 부족 (광고성 후기)', '광고|후기|믿'),
  @('날씨 변화로 인한 일정 차질', '날씨|비가'),
  @('휴무·영업시간을 몰라 헛걸음', '(?i)휴무|브레이크|영업|쉬는 날|close'),
  @('관광지 혼잡·식당 대기', '혼잡|대기|웨이팅|사람이 너무|인기 장소'),
  @('대중교통·이동 수단 불편', '버스|배차|대중교통|환승|택시|자전거|운전자'),
  @('그 밖의 불편 (일정 짜기·예약·편의시설 등)', '.')
)

# ── 응답 읽기 ──
$xl = New-Object -ComObject Excel.Application; $xl.Visible = $false; $xl.DisplayAlerts = $false
try {
  $wbSrc = $xl.Workbooks.Open($src, 0, $true); $v = $wbSrc.Worksheets.Item(1).UsedRange.Value2
  $rows = @()
  for ($r = 2; $r -le $v.GetLength(0); $r++) { $o = @(); for ($c = 2; $c -le 11; $c++) { $o += [string]$v[$r, $c] }; $rows += ,$o }
  $wbSrc.Close($false)
  $N = $rows.Count; $last = $N + 1

  $wb = $xl.Workbooks.Add()
  while ($wb.Worksheets.Count -gt 1) { $wb.Worksheets.Item($wb.Worksheets.Count).Delete() }
  $raw = $wb.Worksheets.Item(1); $raw.Name = '응답 원본'

  # 응답 원본 시트
  $heads = @('응답번호', 'Q1 연령대', 'Q2 거주지', 'Q3 동행 형태', 'Q4 이동 수단', 'Q5 불편한 점', 'Q6 정보 얻는 곳', 'Q7 일정 불편 정도', 'Q8 예상 밖 상황', 'Q9 필요한 기능', 'Q10 주관식')
  for ($c = 0; $c -lt $heads.Count; $c++) { $raw.Cells.Item(1, $c + 1).Value2 = $heads[$c] }
  for ($i = 0; $i -lt $N; $i++) {
    $rr = $i + 2
    $raw.Range("A$rr").Value2 = [double]($i + 1)
    for ($c = 0; $c -lt 10; $c++) { $raw.Cells.Item($rr, $c + 2).Value2 = [string]$rows[$i][$c] }
  }
  $hr = $raw.Range("A1:K1"); $hr.Font.Bold = $true; $hr.Font.Color = Rgb 255 255 255; $hr.Interior.Color = $SEA
  $raw.Columns.Item(1).ColumnWidth = 9
  for ($c = 2; $c -le 10; $c++) { $raw.Columns.Item($c).ColumnWidth = 28 }
  $raw.Columns.Item(11).ColumnWidth = 60
  $raw.Range("A1:K$last").VerticalAlignment = -4160
  $raw.Range("A1").Select() | Out-Null

  $rawName = "'응답 원본'"
  $prev = $raw
  foreach ($q in $Q) {
    $ws = $wb.Worksheets.Add([Type]::Missing, $wb.Worksheets.Item($wb.Worksheets.Count) )
    $ws.Name = $q.sheet
    $col = $q.col
    $opts = $q.opts
    if ($q.sort) {   # 많이 나온 순서로 놓기 (지금 응답 기준, 이후에는 표 순서가 고정)
      $ci = [int][char]$col - [int][char]'B'
      $cnt = @{}
      foreach ($o in $opts) { $cnt[$o] = @($rows | Where-Object { if ($q.multi) { $_[$ci].Contains($o) } else { $_[$ci] -eq $o } }).Count }
      $opts = @($opts | Sort-Object { -$cnt[$_] })
    }
    $ws.Range("A1").Value2 = $q.title
    $ws.Range("A1").Font.Size = 14; $ws.Range("A1").Font.Bold = $true; $ws.Range("A1").Font.Color = $SEA
    $ws.Range("A2").Value2 = "※ 응답 수(B열)는 '응답 원본' 시트에서 자동으로 센 값입니다. 숫자를 직접 고치면 비율과 오른쪽 차트가 바로 바뀝니다."
    $ws.Range("A2").Font.Color = Rgb 107 115 120; $ws.Range("A2").Font.Size = 10
    $ws.Range("A4").Value2 = '보기'; $ws.Range("B4").Value2 = '응답 수'; $ws.Range("C4").Value2 = '비율'
    $first = 5; $lastRow = $first + $opts.Count - 1; $totRow = $lastRow + 1
    for ($i = 0; $i -lt $opts.Count; $i++) {
      $r = $first + $i
      $ws.Cells.Item($r, 1).Value2 = $opts[$i]
      if ($q.multi) { $ws.Cells.Item($r, 2).Formula = "=COUNTIF($rawName!`$$col`$2:`$$col`$$last,`"*`"&A$r&`"*`")" }
      else          { $ws.Cells.Item($r, 2).Formula = "=COUNTIF($rawName!`$$col`$2:`$$col`$$last,A$r)" }
      $ws.Cells.Item($r, 3).Formula = "=IF(`$B`$$totRow=0,0,B$r/`$B`$$totRow)"
    }
    $ws.Cells.Item($totRow, 1).Value2 = '응답자 수'
    $ws.Cells.Item($totRow, 2).Formula = "=COUNTA($rawName!`$A`$2:`$A`$$last)"
    $ws.Range("C${first}:C$lastRow").NumberFormat = '0%'
    $ws.Range("A${totRow}:C$totRow").Font.Bold = $true
    $ws.Range("A${totRow}:C$totRow").Interior.Color = $SEA_SOFT
    $h = $ws.Range("A4:C4"); $h.Font.Bold = $true; $h.Font.Color = Rgb 255 255 255; $h.Interior.Color = $SEA
    $ws.Range("A4:C$totRow").Borders.LineStyle = 1; $ws.Range("A4:C$totRow").Borders.Color = Rgb 230 223 205
    $ws.Range("B4:C$totRow").HorizontalAlignment = -4108
    $ws.Columns.Item(1).ColumnWidth = 46; $ws.Columns.Item(2).ColumnWidth = 10; $ws.Columns.Item(3).ColumnWidth = 10
    $ws.Range("B${first}:B$lastRow").Interior.Color = $CREAM    # 고쳐 쓰는 칸 표시

    # 표와 연결된 차트 (보기 + 응답 수)
    $top = $ws.Range("E4").Top; $left = $ws.Range("E4").Left
    $co = $ws.ChartObjects().Add($left, $top, 520, 320); $co.Name = '차트_' + $q.n
    $ch = $co.Chart
    $ch.ChartType = $q.chart
    $ch.SetSourceData($ws.Range("A4:B$lastRow"), 2)
    $ch.HasTitle = $true; $ch.ChartTitle.Text = $q.title; $ch.ChartTitle.Font.Size = 12
    $ser = $ch.SeriesCollection(1)
    if ($q.chart -eq 5) {
      $ch.HasLegend = $true; $ch.Legend.Position = -4152
      $ser.HasDataLabels = $true; $ser.DataLabels().ShowPercentage = $true; $ser.DataLabels().ShowValue = $true
      $ser.DataLabels().Separator = "`n"
      $ser.DataLabels().Font.Color = Rgb 255 255 255; $ser.DataLabels().Font.Bold = $true
      $slice = @($SEA, $TANGERINE, (Rgb 63 154 165), (Rgb 217 112 10), (Rgb 127 188 196))   # 리포트와 같은 색
      for ($p = 1; $p -le $opts.Count; $p++) { $ser.Points($p).Format.Fill.ForeColor.RGB = $slice[($p - 1) % $slice.Count] }
    } else {
      $ch.HasLegend = $false
      $ser.Format.Fill.ForeColor.RGB = $SEA
      $ser.HasDataLabels = $true
      $ch.ChartGroups(1).GapWidth = 60
      if ($q.chart -eq 57) { $ch.Axes(1).ReversePlotOrder = $true }   # 위에서부터 첫 보기
    }
    $ws.Range("A1").Select() | Out-Null
  }

  # ── Q10 주관식 ──
  $ws = $wb.Worksheets.Add([Type]::Missing, $wb.Worksheets.Item($wb.Worksheets.Count)); $ws.Name = 'Q10 주관식'
  $ws.Range("A1").Value2 = 'Q10. 가장 불편했던 경험과 필요했던 도움 (주관식)'
  $ws.Range("A1").Font.Size = 14; $ws.Range("A1").Font.Bold = $true; $ws.Range("A1").Font.Color = $SEA
  $ws.Range("A2").Value2 = "※ 아래 답변 목록의 '주제'를 목록에서 바꾸면 건수와 오른쪽 차트가 바로 바뀝니다. 건수를 직접 고쳐도 됩니다."
  $ws.Range("A2").Font.Color = Rgb 107 115 120; $ws.Range("A2").Font.Size = 10
  $answers = @()
  for ($i = 0; $i -lt $N; $i++) { $t = ([string]$rows[$i][9]).Trim(); if ($t) { $answers += [pscustomobject]@{ no = $i + 1; text = $t } } }
  $listTop = 24; $listFirst = $listTop + 1; $listLast = $listTop + $answers.Count
  $ws.Cells.Item($listTop, 1).Value2 = '주제'; $ws.Cells.Item($listTop, 2).Value2 = '응답번호'; $ws.Cells.Item($listTop, 3).Value2 = '답변'
  $lh = $ws.Range("A${listTop}:C$listTop"); $lh.Font.Bold = $true; $lh.Font.Color = Rgb 255 255 255; $lh.Interior.Color = $SEA
  $r = $listFirst
  foreach ($a in $answers) {
    $theme = ($THEMES | Where-Object { $a.text -match $_[1] } | Select-Object -First 1)[0]
    $ws.Cells.Item($r, 1).Value2 = $theme; $ws.Cells.Item($r, 2).Value2 = [double]$a.no; $ws.Cells.Item($r, 3).Value2 = $a.text
    $r++
  }
  # 주제 목록(드롭다운)
  $ws.Range("A4").Value2 = '주제'; $ws.Range("B4").Value2 = '건수'; $ws.Range("C4").Value2 = '비율'
  # 건수가 많은 순서로 표를 놓기 위해 먼저 주제별 건수를 셈
  $cnt = @{}; foreach ($t in $THEMES) { $cnt[$t[0]] = 0 }
  foreach ($a in $answers) { $theme = ($THEMES | Where-Object { $a.text -match $_[1] } | Select-Object -First 1)[0]; $cnt[$theme]++ }
  $others = $THEMES[$THEMES.Count - 1][0]
  $names = @($THEMES | ForEach-Object { $_[0] } | Where-Object { $_ -ne $others } | Sort-Object { -$cnt[$_] }) + @($others)
  $first = 5; $lastRow = $first + $names.Count - 1; $totRow = $lastRow + 1
  for ($i = 0; $i -lt $names.Count; $i++) {
    $rr = $first + $i
    $ws.Cells.Item($rr, 1).Value2 = $names[$i]
    $ws.Cells.Item($rr, 2).Formula = "=COUNTIF(`$A`$${listFirst}:`$A`$$listLast,A$rr)"
    $ws.Cells.Item($rr, 3).Formula = "=IF(`$B`$$totRow=0,0,B$rr/`$B`$$totRow)"
  }
  $ws.Cells.Item($totRow, 1).Value2 = '응답 건수 (무응답 제외)'
  $ws.Cells.Item($totRow, 2).Formula = "=SUM(B${first}:B$lastRow)"
  $ws.Range("C${first}:C$lastRow").NumberFormat = '0%'
  $ws.Range("A${totRow}:C$totRow").Font.Bold = $true; $ws.Range("A${totRow}:C$totRow").Interior.Color = $SEA_SOFT
  $h = $ws.Range("A4:C4"); $h.Font.Bold = $true; $h.Font.Color = Rgb 255 255 255; $h.Interior.Color = $SEA
  $ws.Range("A4:C$totRow").Borders.LineStyle = 1; $ws.Range("A4:C$totRow").Borders.Color = Rgb 230 223 205
  $ws.Range("B4:C$totRow").HorizontalAlignment = -4108
  $ws.Columns.Item(1).ColumnWidth = 46; $ws.Columns.Item(2).ColumnWidth = 10; $ws.Columns.Item(3).ColumnWidth = 10
  # 답변 목록의 주제 칸에 드롭다운
  $dv = $ws.Range("A${listFirst}:A$listLast").Validation; $dv.Delete()
  $dv.Add(3, 1, 1, "=`$A`$${first}:`$A`$$lastRow") | Out-Null
  $ws.Range("A${listFirst}:C$listLast").VerticalAlignment = -4160
  $ws.Range("B${listFirst}:B$listLast").HorizontalAlignment = -4108
  $ws.Range("A${listTop}:C$listLast").Borders.LineStyle = 1; $ws.Range("A${listTop}:C$listLast").Borders.Color = Rgb 230 223 205
  $co = $ws.ChartObjects().Add($ws.Range("E4").Left, $ws.Range("E4").Top, 620, 340); $co.Name = '차트_10'
  $ch = $co.Chart; $ch.ChartType = 57; $ch.SetSourceData($ws.Range("A4:B$lastRow"), 2)
  $ch.HasTitle = $true; $ch.ChartTitle.Text = 'Q10. 주관식 답변 주제별 건수'; $ch.ChartTitle.Font.Size = 12; $ch.HasLegend = $false
  $ch.SeriesCollection(1).Format.Fill.ForeColor.RGB = $TANGERINE; $ch.SeriesCollection(1).HasDataLabels = $true
  $ch.ChartGroups(1).GapWidth = 60; $ch.Axes(1).ReversePlotOrder = $true
  $ws.Range("A1").Select() | Out-Null

  # 첫 시트(Q1)가 먼저 보이도록 순서 조정: 응답 원본을 맨 뒤로
  $raw.Move([Type]::Missing, $wb.Worksheets.Item($wb.Worksheets.Count))
  $wb.Worksheets.Item(1).Activate()
  if (Test-Path $dst) { Remove-Item $dst -Force }
  $sheetCount = $wb.Worksheets.Count
  $wb.SaveAs($dst, 51); $wb.Close($true)
} finally { $xl.Quit(); [void][Runtime.InteropServices.Marshal]::ReleaseComObject($xl) }
"report.xlsx 를 만들었습니다. 응답 $N 건, 시트 $sheetCount 개"
