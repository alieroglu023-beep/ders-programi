# Reads the weekly schedule blocks straight from the .xlsx (no Excel needed).
# Works in Windows PowerShell 5.1 and PowerShell 7 (GitHub Actions).

$script:NsMain = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'
$script:NsA = 'http://schemas.openxmlformats.org/drawingml/2006/main'
$script:NsRel = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'

# Excel's built-in indexed palette (0-63)
$script:IndexedColors = @(
  '000000', 'FFFFFF', 'FF0000', '00FF00', '0000FF', 'FFFF00', 'FF00FF', '00FFFF',
  '000000', 'FFFFFF', 'FF0000', '00FF00', '0000FF', 'FFFF00', 'FF00FF', '00FFFF',
  '800000', '008000', '000080', '808000', '800080', '008080', 'C0C0C0', '808080',
  '9999FF', '993366', 'FFFFCC', 'CCFFFF', '660066', 'FF8080', '0066CC', 'CCCCFF',
  '000080', 'FF00FF', 'FFFF00', '00FFFF', '800080', '800000', '008080', '0000FF',
  '00CCFF', 'CCFFFF', 'CCFFCC', 'FFFF99', '99CCFF', 'FF99CC', 'CC99FF', 'FFCC99',
  '3366FF', '33CCCC', '99CC00', 'FFCC00', 'FF9900', 'FF6600', '666699', '969696',
  '003366', '339966', '003300', '333300', '993300', '993366', '333399', '333333')

function Read-XmlFile([string]$Path) {
  $x = New-Object System.Xml.XmlDocument
  $x.PreserveWhitespace = $true
  $x.Load($Path)
  , $x   # comma: XmlDocument is enumerable, keep it whole
}

function New-Ns([xml]$Doc) {
  $ns = New-Object System.Xml.XmlNamespaceManager($Doc.NameTable)
  $ns.AddNamespace('m', $script:NsMain)
  $ns.AddNamespace('a', $script:NsA)
  $ns.AddNamespace('r', $script:NsRel)
  , $ns
}

function Convert-Tint([string]$Hex, [double]$Tint) {
  if ($Tint -eq 0) { return $Hex }
  $r = [Convert]::ToInt32($Hex.Substring(0, 2), 16) / 255.0
  $g = [Convert]::ToInt32($Hex.Substring(2, 2), 16) / 255.0
  $b = [Convert]::ToInt32($Hex.Substring(4, 2), 16) / 255.0
  $max = [Math]::Max($r, [Math]::Max($g, $b)); $min = [Math]::Min($r, [Math]::Min($g, $b))
  $l = ($max + $min) / 2; $h = 0.0; $s = 0.0
  if ($max -ne $min) {
    $d = $max - $min
    $s = if ($l -gt 0.5) { $d / (2 - $max - $min) } else { $d / ($max + $min) }
    if ($max -eq $r) { $h = ($g - $b) / $d + $(if ($g -lt $b) { 6 } else { 0 }) }
    elseif ($max -eq $g) { $h = ($b - $r) / $d + 2 }
    else { $h = ($r - $g) / $d + 4 }
    $h /= 6
  }
  if ($Tint -lt 0) { $l = $l * (1 + $Tint) } else { $l = $l * (1 - $Tint) + $Tint }
  function HueToRgb($p, $q, $t) {
    if ($t -lt 0) { $t += 1 }; if ($t -gt 1) { $t -= 1 }
    if ($t -lt 1 / 6) { return $p + ($q - $p) * 6 * $t }
    if ($t -lt 1 / 2) { return $q }
    if ($t -lt 2 / 3) { return $p + ($q - $p) * (2 / 3 - $t) * 6 }
    return $p
  }
  if ($s -eq 0) { $r = $g = $b = $l } else {
    $q = if ($l -lt 0.5) { $l * (1 + $s) } else { $l + $s - $l * $s }
    $p = 2 * $l - $q
    $r = HueToRgb $p $q ($h + 1 / 3); $g = HueToRgb $p $q $h; $b = HueToRgb $p $q ($h - 1 / 3)
  }
  '{0:X2}{1:X2}{2:X2}' -f [int][Math]::Round($r * 255), [int][Math]::Round($g * 255), [int][Math]::Round($b * 255)
}

function Resolve-Color($Node, [string[]]$Theme, [string]$Default) {
  if ($null -eq $Node) { return $Default }
  $hex = $null
  $rgb = $Node.GetAttribute('rgb'); $th = $Node.GetAttribute('theme'); $ix = $Node.GetAttribute('indexed')
  if ($rgb) { $hex = $rgb.Substring($rgb.Length - 6) }
  elseif ($th -ne '') { $hex = $Theme[[int]$th] }
  elseif ($ix -ne '') { $i = [int]$ix; if ($i -lt 64) { $hex = $script:IndexedColors[$i] } else { return $Default } }
  elseif ($Node.GetAttribute('auto') -eq '1') { return $Default }
  else { return $Default }
  $tint = $Node.GetAttribute('tint')
  if ($tint) { $hex = Convert-Tint $hex ([double]::Parse($tint, [Globalization.CultureInfo]::InvariantCulture)) }
  '#' + $hex.ToUpper()
}

function ConvertFrom-CellRef([string]$Ref) {
  $m = [regex]::Match($Ref, '^([A-Z]+)(\d+)$')
  $col = 0; foreach ($ch in $m.Groups[1].Value.ToCharArray()) { $col = $col * 26 + ([int]$ch - 64) }
  , @([int]$m.Groups[2].Value, $col)
}

function Read-Workbook([string]$XlsxPath, [string]$SheetPattern = 'Prog') {
  $tmp = Join-Path ([IO.Path]::GetTempPath()) ('xlsx_' + [guid]::NewGuid().ToString('N'))
  New-Item -ItemType Directory -Path $tmp | Out-Null
  try {
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    [IO.Compression.ZipFile]::ExtractToDirectory((Resolve-Path $XlsxPath).Path, $tmp)

    # theme colors in Excel's index order: lt1, dk1, lt2, dk2, accent1..6, hlink, folHlink
    $theme = @('FFFFFF', '000000', 'EEECE1', '1F497D', '4F81BD', 'C0504D', '9BBB59', '8064A2', '4BACC6', 'F79646', '0000FF', '800080')
    $themePath = Join-Path $tmp 'xl/theme/theme1.xml'
    if (Test-Path $themePath) {
      $tx = Read-XmlFile $themePath; $tns = New-Ns $tx
      $get = { param($n) $e = $tx.SelectSingleNode("//a:clrScheme/a:$n", $tns); if ($e) { $c = $e.SelectSingleNode('a:srgbClr', $tns); if ($c) { $c.GetAttribute('val') } else { $e.SelectSingleNode('a:sysClr', $tns).GetAttribute('lastClr') } } }
      $theme = @((& $get 'lt1'), (& $get 'dk1'), (& $get 'lt2'), (& $get 'dk2'), (& $get 'accent1'), (& $get 'accent2'), (& $get 'accent3'), (& $get 'accent4'), (& $get 'accent5'), (& $get 'accent6'), (& $get 'hlink'), (& $get 'folHlink'))
    }

    # shared strings (rich text runs joined, phonetic runs dropped)
    $strings = New-Object System.Collections.Generic.List[string]
    $ssPath = Join-Path $tmp 'xl/sharedStrings.xml'
    if (Test-Path $ssPath) {
      $sx = Read-XmlFile $ssPath; $sns = New-Ns $sx
      foreach ($si in $sx.SelectNodes('/m:sst/m:si', $sns)) {
        $parts = $si.SelectNodes('m:t | m:r/m:t', $sns)
        $strings.Add((($parts | ForEach-Object { $_.InnerText }) -join ''))
      }
    }

    # styles: cellXfs -> fill color + font
    $stx = Read-XmlFile (Join-Path $tmp 'xl/styles.xml'); $stns = New-Ns $stx
    $fills = @(foreach ($f in $stx.SelectNodes('/m:styleSheet/m:fills/m:fill', $stns)) {
        $pf = $f.SelectSingleNode('m:patternFill', $stns)
        if ($null -eq $pf -or $pf.GetAttribute('patternType') -in @('', 'none')) { $null }
        else { Resolve-Color $pf.SelectSingleNode('m:fgColor', $stns) $theme $null }
      })
    $fonts = @(foreach ($f in $stx.SelectNodes('/m:styleSheet/m:fonts/m:font', $stns)) {
        $b = $f.SelectSingleNode('m:b', $stns)
        $sz = $f.SelectSingleNode('m:sz', $stns); $nm = $f.SelectSingleNode('m:name', $stns)
        [pscustomobject]@{
          bold  = ($null -ne $b -and $b.GetAttribute('val') -notin @('0', 'false'))
          color = Resolve-Color $f.SelectSingleNode('m:color', $stns) $theme '#000000'
          size  = if ($sz) { [double]::Parse($sz.GetAttribute('val'), [Globalization.CultureInfo]::InvariantCulture) } else { 11 }
          font  = if ($nm) { $nm.GetAttribute('val') } else { 'Calibri' }
        }
      })
    $xfs = @(foreach ($x in $stx.SelectNodes('/m:styleSheet/m:cellXfs/m:xf', $stns)) {
        [pscustomobject]@{ fill = $fills[[int]$x.GetAttribute('fillId')]; font = $fonts[[int]$x.GetAttribute('fontId')] }
      })

    # pick the sheet
    $wbx = Read-XmlFile (Join-Path $tmp 'xl/workbook.xml'); $wbns = New-Ns $wbx
    $sheets = @($wbx.SelectNodes('/m:workbook/m:sheets/m:sheet', $wbns))
    $sheet = $sheets | Where-Object { $_.GetAttribute('name') -match $SheetPattern } | Select-Object -Last 1
    if (-not $sheet) { $sheet = $sheets[-1] }
    $rid = $sheet.GetAttribute('id', $script:NsRel)
    $relx = Read-XmlFile (Join-Path $tmp 'xl/_rels/workbook.xml.rels')
    $target = ($relx.DocumentElement.ChildNodes | Where-Object { $_.Id -eq $rid }).Target
    $sheetPath = Join-Path $tmp ('xl/' + ($target -replace '^/?xl/', ''))

    $shx = Read-XmlFile $sheetPath; $shns = New-Ns $shx
    $cells = @{}
    foreach ($c in $shx.SelectNodes('/m:worksheet/m:sheetData/m:row/m:c', $shns)) {
      $rc = ConvertFrom-CellRef $c.GetAttribute('r')
      if ($rc[1] -gt 10) { continue }   # only columns A..J matter (Turkish program)
      $t = $c.GetAttribute('t'); $vNode = $c.SelectSingleNode('m:v', $shns)
      $value = $null; $num = $null
      if ($t -eq 's' -and $vNode) { $value = $strings[[int]$vNode.InnerText] }
      elseif ($t -eq 'inlineStr') { $value = $c.SelectSingleNode('m:is', $shns).InnerText }
      elseif ($t -in @('str', 'e')) { if ($vNode) { $value = $vNode.InnerText } }
      elseif ($vNode) { $value = $vNode.InnerText; $num = [double]::Parse($vNode.InnerText, [Globalization.CultureInfo]::InvariantCulture) }
      $s = $c.GetAttribute('s'); $xf = if ($s) { $xfs[[int]$s] } else { $xfs[0] }
      $cells["$($rc[0]),$($rc[1])"] = [pscustomobject]@{ text = $value; num = $num; fill = $xf.fill; font = $xf.font }
    }
    $merges = @{}; $covered = @{}
    foreach ($mc in $shx.SelectNodes('/m:worksheet/m:mergeCells/m:mergeCell', $shns)) {
      $p = $mc.GetAttribute('ref').Split(':'); $a = ConvertFrom-CellRef $p[0]; $b = ConvertFrom-CellRef $p[1]
      $merges["$($a[0]),$($a[1])"] = @(($b[0] - $a[0] + 1), ($b[1] - $a[1] + 1))
      for ($r = $a[0]; $r -le $b[0]; $r++) { for ($q = $a[1]; $q -le $b[1]; $q++) { if ($r -ne $a[0] -or $q -ne $a[1]) { $covered["$r,$q"] = "$($a[0]),$($a[1])" } } }
    }
    $maxRow = 0; foreach ($k in $cells.Keys) { $r = [int]$k.Split(',')[0]; if ($r -gt $maxRow) { $maxRow = $r } }
    [pscustomobject]@{ sheet = $sheet.GetAttribute('name'); cells = $cells; merges = $merges; covered = $covered; maxRow = $maxRow; defaultFont = $fonts[0] }
  } finally { Remove-Item -Recurse -Force $tmp -ErrorAction SilentlyContinue }
}

function Get-CellText($Wb, [int]$Row, [int]$Col) {
  $c = $Wb.cells["$Row,$Col"]
  if (-not $c -or -not $c.text) { return '' }
  if ($null -ne $c.num -and $c.num -eq [Math]::Floor($c.num)) { return ([long]$c.num).ToString() }
  ([string]$c.text).Trim()
}

# A row is part of the block if any of C..H has text (or belongs to a merge that has).
function Test-RowEmpty($Wb, [int]$Row) {
  for ($c = 3; $c -le 8; $c++) {
    if (Get-CellText $Wb $Row $c) { return $false }
    if ($Wb.covered["$Row,$c"]) { return $false }
  }
  $true
}

function Get-Weeks($Wb) {
  # Date rows: column D holds Monday's date and most of D..H look like dates.
  # (The other days often carry typos, so only Monday is trusted.)
  $found = @()
  for ($r = 1; $r -le $Wb.maxRow; $r++) {
    $d = $Wb.cells["$r,4"]
    if (-not $d -or $null -eq $d.num -or $d.num -lt 40000 -or $d.num -gt 60000) { continue }
    $n = 0; for ($c = 4; $c -le 8; $c++) { $x = $Wb.cells["$r,$c"]; if ($x -and $null -ne $x.num -and $x.num -gt 30000 -and $x.num -lt 60000) { $n++ } }
    if ($n -ge 3) { $found += [pscustomobject]@{ row = $r; serial = [int]$d.num } }
  }
  # fix typos in the year (e.g. "21 Eylül 2025" between 2026 weeks): snap to previous week + 7 days
  $weeks = @(); $prev = $null; $warnings = @()
  for ($i = 0; $i -lt $found.Count; $i++) {
    $f = $found[$i]
    # a block ends where the next one's header starts (4 rows above its date row)
    $limit = if ($i + 1 -lt $found.Count) { $found[$i + 1].row - 4 } else { $Wb.maxRow }
    $monday = [datetime]::FromOADate($f.serial).Date
    if ($prev) {
      $expected = $prev.AddDays(7)
      if ([Math]::Abs(($monday - $expected).TotalDays) -gt 60) {
        $fixed = $null
        foreach ($y in @(($expected.Year - 1), $expected.Year, ($expected.Year + 1))) {
          try { $cand = Get-Date -Year $y -Month $monday.Month -Day $monday.Day -Hour 0 -Minute 0 -Second 0 -Millisecond 0 } catch { continue }
          if ([Math]::Abs(($cand - $expected).TotalDays) -le 7) { $fixed = $cand.Date }
        }
        if (-not $fixed) { $fixed = $expected }
        $warnings += "Satır $($f.row): tarih $($monday.ToString('yyyy-MM-dd')) olarak yazılmış, $($fixed.ToString('yyyy-MM-dd')) kabul edildi."
        $monday = $fixed
      }
    }
    if ($monday.DayOfWeek -ne [DayOfWeek]::Monday) { $warnings += "Satır $($f.row): $($monday.ToString('yyyy-MM-dd')) pazartesi değil." }
    $block = Get-WeekBlock $Wb $f.row $monday $limit
    if ($block) { $weeks += $block } else { $warnings += "Satır $($f.row): $($monday.ToString('yyyy-MM-dd')) haftası okunamadı." }
    $prev = $monday
  }
  foreach ($w in $warnings) { Write-Warning $w }
  , $weeks
}

function Get-WeekBlock($Wb, [int]$DateRow, [datetime]$Monday, [int]$Limit) {
  $slots = New-Object System.Collections.ArrayList
  $r = $DateRow + 1
  while ($r -le $Limit) {
    $label = Get-CellText $Wb $r 3
    if ($label -match '^\d{1,2}[.:]\d{2}') {
      $m = $Wb.merges["$r,3"]; $span = if ($m) { $m[0] } else { 1 }
      [void]$slots.Add([pscustomobject]@{ label = ($label -replace '\s+', ' '); start = $r; end = $r + $span - 1 })
      $r += $span; continue
    }
    if ($slots.Count -eq 0) { $r++; continue }
    if (Test-RowEmpty $Wb $r) { break }
    $slots[$slots.Count - 1].end = $r
    $r++
  }
  if ($slots.Count -eq 0) {
    # no time labels (e.g. a holiday week): one untimed slot over the content rows
    $end = 0
    for ($q = $DateRow + 1; $q -le $Limit; $q++) { if (-not (Test-RowEmpty $Wb $q)) { $end = $q } }
    if ($end -eq 0) { return $null }
    [void]$slots.Add([pscustomobject]@{ label = ''; start = $DateRow + 1; end = $end })
  }
  $first = $DateRow + 1; $last = $slots[$slots.Count - 1].end

  $cells = @()
  for ($r = $first; $r -le $last; $r++) {
    for ($c = 4; $c -le 8; $c++) {
      if ($Wb.covered["$r,$c"]) { continue }
      $cell = $Wb.cells["$r,$c"]; $m = $Wb.merges["$r,$c"]
      $rs = 1; $cs = 1; if ($m) { $rs = $m[0]; $cs = $m[1] }
      if ($r + $rs - 1 -gt $last) { $rs = $last - $r + 1 }
      if ($c + $cs - 1 -gt 8) { $cs = 8 - $c + 1 }
      $font = if ($cell) { $cell.font } else { $Wb.defaultFont }
      $cells += [pscustomobject]@{
        r = $r - $first; c = $c - 4; rs = $rs; cs = $cs
        text = if ($cell -and $cell.text) { ([string]$cell.text -replace '\s+', ' ').Trim() } else { '' }
        fill = if ($cell) { $cell.fill } else { $null }
        bold = $font.bold; color = $font.color; size = $font.size; font = $font.font
      }
    }
  }
  $committee = ((Get-CellText $Wb ($DateRow - 3) 3) -replace '\s+', ' ').Trim()
  [pscustomobject]@{
    committee = $committee
    week      = $(
      $wk = Get-CellText $Wb ($DateRow - 2) 5
      if (-not $wk) { $wk = Get-CellText $Wb ($DateRow - 2) 3 }
      ([regex]::Match($wk, '\d+')).Value
    )
    dates     = @(0..4 | ForEach-Object { $Monday.AddDays($_).ToString('yyyy-MM-dd') })
    rows      = $last - $first + 1
    slots     = @($slots | ForEach-Object { [pscustomobject]@{ label = $_.label; r = $_.start - $first; rs = $_.end - $_.start + 1 } })
    cells     = $cells
  }
}
