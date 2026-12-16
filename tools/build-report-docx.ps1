# report.html 의 분석 결과를 Word 파일(report.docx)로 만듭니다. (그래프 대신 숫자 표)
#   실행:  powershell -File tools\build-report-docx.ps1      (Word·Edge 가 설치된 PC, 먼저 build-report.ps1 로 report.html 을 만들어 두세요)
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent
$html = Join-Path $root 'report.html'
$dst = Join-Path $root 'report.docx'
$tmp = Join-Path $env:TEMP ('report-docx-' + [guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $tmp | Out-Null

# 1) report.html 을 Edge 로 한 번 열어, 화면을 만드는 데 쓰인 집계 결과(JSON)를 꺼냅니다.
$edge = 'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe'
if (-not (Test-Path $edge)) { $edge = 'C:\Program Files\Microsoft\Edge\Application\msedge.exe' }
$url = 'file:///' + ($html -replace '\\', '/')
Start-Process -FilePath $edge -ArgumentList @('--headless=new', '--disable-gpu', "--user-data-dir=$tmp\profile", '--virtual-time-budget=6000', '--dump-dom', "`"$url`"") `
  -RedirectStandardOutput "$tmp\dom.html" -Wait -WindowStyle Hidden
$dom = [IO.File]::ReadAllText("$tmp\dom.html", [Text.Encoding]::UTF8)
$m = [regex]::Match($dom, '<script type="application/json" id="report-data">(.*?)</script>', 'Singleline')
if (-not $m.Success) { throw 'report.html 에서 집계 데이터를 찾지 못했습니다. build-report.ps1 을 먼저 실행하세요.' }
$d = [Net.WebUtility]::HtmlDecode($m.Groups[1].Value) | ConvertFrom-Json

function Rgb($r, $g, $b) { return [int]($r + $g * 256 + $b * 65536) }
$SEA = Rgb 15 111 122; $SOFT = Rgb 214 236 238; $GRAY = Rgb 107 115 120

$word = New-Object -ComObject Word.Application; $word.Visible = $false; $word.DisplayAlerts = 0
try {
  $doc = $word.Documents.Add()
  $ps = $doc.PageSetup; $ps.PaperSize = 7; $ps.TopMargin = 56; $ps.BottomMargin = 56; $ps.LeftMargin = 62; $ps.RightMargin = 62   # A4
  $n = $doc.Styles.Item(-1); $n.Font.Name = '맑은 고딕'; $n.Font.NameFarEast = '맑은 고딕'; $n.Font.Size = 10.5; $n.ParagraphFormat.SpaceAfter = 4; $n.ParagraphFormat.LineSpacingRule = 5; $n.ParagraphFormat.LineSpacing = 15
  foreach ($h in @(@(-2, 17), @(-3, 13), @(-4, 11.5))) {
    $s = $doc.Styles.Item($h[0]); $s.Font.Name = '맑은 고딕'; $s.Font.NameFarEast = '맑은 고딕'; $s.Font.Size = [single]$h[1]; $s.Font.Bold = $true; $s.Font.Color = $SEA
    $s.ParagraphFormat.SpaceBefore = 14; $s.ParagraphFormat.SpaceAfter = 6; $s.ParagraphFormat.KeepWithNext = $true
  }
  $sel = $word.Selection

  function Para($text, $style = -1, $bold = $false, $color = $null, $size = $null) {
    try { $sel.Style = $doc.Styles.Item([int]$style) } catch { throw ("style=" + $style + " type=" + $style.GetType().Name + " text=" + $text) }
    $sel.Font.Bold = $bold
    if ($color -ne $null) { $sel.Font.Color = $color }
    if ($size) { $sel.Font.Size = $size }
    $sel.TypeText($text); $sel.TypeParagraph()
    $sel.Style = $doc.Styles.Item(-1); $sel.Font.Bold = $false; $sel.Font.Color = -16777216
  }
  # 표: $rows 는 배열의 배열. 첫 줄이 머리글. $widths 는 열 너비 비율.
  function Table($rows, $widths, $center = @()) {
    $nr = $rows.Count; $nc = $rows[0].Count
    $t = $doc.Tables.Add($sel.Range, $nr, $nc)
    $t.Borders.Enable = $true
    $t.Borders.InsideColor = Rgb 200 200 200; $t.Borders.OutsideColor = Rgb 160 160 160
    $t.AllowAutoFit = $false
    $total = $ps.PageWidth - $ps.LeftMargin - $ps.RightMargin; $sum = ($widths | Measure-Object -Sum).Sum
    for ($c = 1; $c -le $nc; $c++) { $t.Columns.Item($c).Width = $total * $widths[$c - 1] / $sum }
    $t.Range.ParagraphFormat.SpaceAfter = 0; $t.Range.Font.Size = 10
    $t.TopPadding = 3; $t.BottomPadding = 3; $t.LeftPadding = 5; $t.RightPadding = 5
    for ($r = 0; $r -lt $nr; $r++) { for ($c = 0; $c -lt $nc; $c++) {
      $cell = $t.Cell($r + 1, $c + 1); $cell.Range.Text = [string]$rows[$r][$c]
      if ($center -contains $c) { $cell.Range.ParagraphFormat.Alignment = 1 }
    } }
    $hr = $t.Rows.Item(1); $hr.Range.Font.Bold = $true; $hr.Range.Font.Color = Rgb 255 255 255; $hr.Shading.BackgroundPatternColor = $SEA; $hr.HeadingFormat = $true
    $t.Rows.AllowBreakAcrossPages = $false
    $sel.EndKey(6) | Out-Null
    $sel.TypeParagraph()
  }
  # 항목|내용 형태의 2열 표(왼쪽 열 강조, 머리글 없음)
  function KvTable($pairs, $w1 = 22, $w2 = 78) {
    $t = $doc.Tables.Add($sel.Range, $pairs.Count, 2)
    $t.Borders.Enable = $true; $t.Borders.InsideColor = Rgb 200 200 200; $t.Borders.OutsideColor = Rgb 160 160 160
    $t.AllowAutoFit = $false
    $total = $ps.PageWidth - $ps.LeftMargin - $ps.RightMargin
    $t.Columns.Item(1).Width = $total * $w1 / 100; $t.Columns.Item(2).Width = $total * $w2 / 100
    $t.Range.ParagraphFormat.SpaceAfter = 0; $t.Range.Font.Size = 10
    $t.TopPadding = 3; $t.BottomPadding = 3; $t.LeftPadding = 5; $t.RightPadding = 5
    for ($r = 0; $r -lt $pairs.Count; $r++) {
      $t.Cell($r + 1, 1).Range.Text = [string]$pairs[$r][0]; $t.Cell($r + 1, 2).Range.Text = [string]$pairs[$r][1]
      $t.Cell($r + 1, 1).Range.Font.Bold = $true; $t.Cell($r + 1, 1).Shading.BackgroundPatternColor = $SOFT
    }
    $t.Rows.AllowBreakAcrossPages = $false
    $sel.EndKey(6) | Out-Null
    $sel.TypeParagraph()
  }

  # ───── 표지·요약 ─────
  Para '제주 여행자 불편 사항 설문 리포트' -63 $true $SEA 24
  Para '제주 여행 중 겪는 불편을 알아보기 위한 설문 결과 (앱 기획용)' -1 $false $GRAY 11
  KvTable @(, @('알림', ($d.notice -replace '^알림\s*', '')))
  Table (@(, @('응답자 수', '일정 짜기가 불편했다', '여행 중 불편을 겪었다', '휴무·영업시간 확인이 가장 필요')) + @(, @($d.kpis | ForEach-Object { $_.value }))) @(1, 1, 1, 1) @(0, 1, 2, 3)

  Para '한눈에 보기' -2
  foreach ($s in $d.summary) { Para ('• ' + $s) }

  # ───── 인사이트 ─────
  Para '인사이트 5가지' -2
  Para '설문 결과를 종합해 앱 기획에 바로 쓸 수 있는 시사점입니다. 근거 숫자는 아래 문항별 결과와 교차 집계에서 가져왔습니다.' -1 $false $GRAY
  $i = 1
  foreach ($x in $d.insights) {
    Para ("인사이트 $i. " + $x.title) -3
    KvTable @(@('근거 숫자', $x.evidence), @('앱 반영', $x.action))
    $i++
  }

  # ───── 대표 그룹 ─────
  Para '응답자 대표 그룹 4가지' -2
  Para '동행·거주지·연령·이동 수단이 비슷한 응답자끼리 묶은 그룹입니다. 비율은 전체 응답자(50명) 기준입니다.' -1 $false $GRAY
  $gr = @(, @('그룹', '인원', '비율'))
  foreach ($g in $d.groups) { $gr += , @($g.name, ('' + $g.n + '명'), ('' + $g.p + '%')) }
  Table $gr @(6, 1.5, 1.5) @(1, 2)
  foreach ($g in $d.groups) {
    Para ($g.name + ' (' + $g.n + '명, ' + $g.p + '%)') -3
    Para $g.desc -1 $false $GRAY
    $pain = ($g.pain | ForEach-Object { $_.label + ' ' + $_.p + '% (' + $_.c + '명)' }) -join "`n"
    $want = ($g.want | ForEach-Object { $_.label + ' ' + $_.p + '% (' + $_.c + '명)' }) -join "`n"
    KvTable @(
      @('동행', $g.companion), @('연령대', $g.age), @('이동 수단', $g.move),
      @('가장 큰 불편', $pain), @('가장 원하는 기능', $want),
      @('예상 밖 상황에서', '실시간 정보·대안 장소 찾기가 가장 어렵다고 답한 사람 ' + $g.hard + '명 (' + $g.hardP + '%)'))
  }

  # ───── 페르소나 ─────
  Para '대표 페르소나' -2
  Para '대표 그룹마다 "이런 사람"을 한 장으로 그린 것입니다. 모든 내용은 위 그룹 집계에서 가져왔고, 이름·말투 같은 꾸밈은 넣지 않았습니다.' -1 $false $GRAY
  $k = 1
  foreach ($g in $d.groups) {
    $age = ($g.age -split ' · ')[0]; $comp = ($g.companion -split ' · ')[0]; $mv = ($g.move -split ' · ')[0]
    Para ("페르소나 $k. " + $g.name) -3
    KvTable @(
      @('한 줄 소개', ($g.desc + '. 응답자의 ' + $g.p + '%.')),
      @('이런 사람', ('연령은 ' + $age + ', 동행은 ' + $comp + ', 이동은 ' + $mv + ' 쪽이 가장 많습니다.')),
      @('여행 중 겪는 일', ((($g.pain | ForEach-Object { $_.label + '(' + $_.p + '%)' }) -join ', ') + '이(가) 가장 크게 겹칩니다.')),
      @('앱에 바라는 것', (($g.want | ForEach-Object { $_.label + '(' + $_.p + '%)' }) -join ', ')),
      @('앱이 해줄 일', ('이 그룹이 가장 자주 고른 "' + $g.want[0].label + '"을(를) 홈 화면 첫 기능으로 둔다.')))
    $k++
  }

  # ───── 문항별 결과 ─────
  Para '문항별 결과' -2
  Para '그래프 대신 응답 수와 비율을 표로 정리했습니다. 비율은 전체 응답자(50명) 기준이라, 복수 선택 문항은 합이 100%를 넘습니다.' -1 $false $GRAY
  foreach ($q in $d.questions) {
    Para ('Q' + $q.no + '. ' + $q.title) -3
    if ($q.kind -eq 'text') {
      Para ('답변 ' + $q.answers + '건 (무응답 ' + $q.blank + '명). 비슷한 내용끼리 묶어 많이 나온 순서로 정리했습니다.') -1 $false $GRAY
      $rows = @(, @('주제', '건수', '비율', '대표 답변'))
      foreach ($t in $q.themes) { $rows += , @($t.name, ('' + $t.n), ('' + $t.p + '%'), (($t.samples | ForEach-Object { '“' + $_ + '”' }) -join "`n")) }
      Table $rows @(3, 1, 1, 6) @(1, 2)
    } else {
      $rows = @(, @('보기', '응답 수', '비율'))
      foreach ($it in $q.items) { $rows += , @($it.label, ('' + $it.n + '명'), ('' + $it.p + '%')) }
      Table $rows @(7, 1.5, 1.5) @(1, 2)
    }
    Para ('분석: ' + $q.analysis)
  }

  # ───── 쪽 번호·저장 ─────
  $f = $doc.Sections.Item(1).Footers.Item(1).Range
  $f.Text = ''; $f.ParagraphFormat.Alignment = 1; $f.Font.Size = 9; $f.Font.Color = $GRAY
  $f.InsertAfter('제주 여행자 불편 사항 설문 리포트 · 시험용 가상 응답 ' + $d.n + '건 · ')
  $null = $doc.Sections.Item(1).Footers.Item(1).PageNumbers.Add(1, $false)
  if (Test-Path $dst) { Remove-Item $dst -Force }
  $doc.SaveAs([string]$dst, 16)
  $pages = $doc.ComputeStatistics(2)
  $doc.Close($false)
}
finally { $word.Quit(); [void][Runtime.InteropServices.Marshal]::ReleaseComObject($word); Remove-Item $tmp -Recurse -Force -ErrorAction SilentlyContinue }
"report.docx 를 만들었습니다. $pages 쪽"
