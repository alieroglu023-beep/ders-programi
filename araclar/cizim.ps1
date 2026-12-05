# Draws one week as an HTML page (design "5. Bugün vurgulu"; without -Today it is "2. Modern").
# Cell fill colors come straight from the Excel file and are never changed.

$script:TrDays = @('Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi')
$script:TrMonths = @('', 'Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık')

function ConvertTo-HtmlText($s) { [Net.WebUtility]::HtmlEncode((([string]$s -replace '\s+', ' ').Trim())) }

function Format-TrDate([datetime]$d, [switch]$Year) {
  $s = "$($d.Day) $($script:TrMonths[$d.Month])"; if ($Year) { $s += " $($d.Year)" }; $s
}

function ConvertTo-TrTitle([string]$s) {
  $tr = [Globalization.CultureInfo]::GetCultureInfo('tr-TR')
  $words = $s.ToLower($tr).Split(' ')
  $out = foreach ($w in $words) {
    if ($w -in @('ve', 'ile', 'veya')) { $w }
    elseif ($w.Length -gt 0) { $w.Substring(0, 1).ToUpper($tr) + $w.Substring(1) }
  }
  $out -join ' '
}

# The Excel writes the same lab many ways ("Hist. ve Embr.i LAB", "Histo. ve Embr. LAB", "T. Mikrobiyoloji LAB"...).
# One spelling per lab; anything not recognised is left as written.
# "LAB" is added only where the Excel wrote it (or -Lab: both halves of a cross lesson are labs).
function Get-LabName([string]$s, [switch]$Lab) {
  $s = ($s -replace '\s+', ' ').Trim(' -')
  $son = if ($Lab -or $s -match 'LAB') { ' LAB' } else { '' }
  switch -Regex ($s) {
    '^A\w*tomi\b' { return "Anatomi$son" }
    '^Hist' { return $(if ($son) { 'Histoloji ve Embriyoloji LAB' } else { 'Histoloji' }) }
    '^(T\.|Tıbbi)\s*Mikrobiyoloji' { return "Tıbbi Mikrobiyoloji$son" }
    '^Tıbbi\s*Biyokimya' { return "Tıbbi Biyokimya$son" }
    '^Patoloji' { return "Patoloji$son" }
    '^Fizyoloji' { return "Fizyoloji$son" }
  }
  $s
}

# "Anatomi LAB (Grup A)", "Anatomi LAB-(Grup A)", "Hist.ve Embriyoloji LAB (Grup B)" -> "Anatomi LAB-Grup A" style,
# the way most of the Excel already writes it. Other titles come back unchanged.
function Format-LabTitle([string]$s) {
  $t = ($s -replace '\s+', ' ').Trim()
  if ($t -match '^(.+?)\s*-?\s*(?:\(\s*Gr(?:u|ou)p\s*([A-Z])\s*\)|Gr(?:u|ou)p\s+([A-Z]))$' -and $Matches[1] -notmatch '/') {
    $g = if ($Matches[2]) { $Matches[2] } else { $Matches[3] }
    return "$(Get-LabName $Matches[1])-Grup $g"
  }
  $s
}

# A "cross" lesson: the title says "X LAB (Grup A) / Y LAB (Grup B)", the title cell has X's color and the
# cells under it have Y's color, and topic / instructors are written "for X / for Y".
# Returns the two halves (lab, group, topic, instructors, fill), or $null for an ordinary card.
function Get-CrossHalves($Card) {
  $title = @($Card.parts | Where-Object { $_.role -in @('title', 'whole') -and $_.cell.text }) | Select-Object -First 1
  if (-not $title) { return $null }
  $t = ([string]$title.cell.text -replace '\s+', ' ').Trim()
  # "Anatomi LAB (Grup A) / Histoloji LAB (Grup B)", also "Anatomi LAB-Grup A / ...", optionally "... / Dr. Name" at the end
  $pieces = @($t -split '\s*/\s*')
  if ($pieces.Count -lt 2) { return $null }
  $names = @(); $grps = @()
  foreach ($p in $pieces[0..1]) {
    if ($p -notmatch '^(.+?)\s*(?:\(\s*Grup\s*([A-Z])\s*\)|-?\s*Grup\s+([A-Z]))$') { return $null }
    $names += $Matches[1].Trim(' -'); $grps += $(if ($Matches[2]) { $Matches[2] } else { $Matches[3] })
  }
  if ($grps[0] -eq $grps[1]) { return $null }
  $extra = if ($pieces.Count -gt 2) { ($pieces[2..($pieces.Count - 1)] -join ' / ') } else { '' }
  $rest = @($Card.parts | Where-Object { $_ -ne $title })
  $fillA = if ($title.cell.fill) { $title.cell.fill } else { '#FFFFFF' }
  $other = $rest | Where-Object { $_.cell.fill -and $_.cell.fill -ne $fillA } | Select-Object -First 1
  $fillB = if ($other) { $other.cell.fill } else { $fillA }
  # split "for X / for Y"; if it does not split into exactly two, both halves show the whole text
  $split = {
    param($role)
    $s = (($rest | Where-Object { $_.role -eq $role } | ForEach-Object { $_.cell.text }) -join ' ') -replace '\s+', ' '
    $s = $s.Trim(); if (-not $s) { return , @('', '') }
    $p = @($s -split '\s*/\s*')
    if ($p.Count -eq 2) { , @($p[0].Trim(), $p[1].Trim()) } else { , @($s, $s) }
  }
  $topic = & $split 'topic'; $who = & $split 'who'
  if ($extra -and -not $who[1]) { $who = @($who[0], $extra) }
  @(
    [pscustomobject]@{ name = $names[0]; grp = $grps[0]; topic = $topic[0]; who = $who[0]; fill = $fillA },
    [pscustomobject]@{ name = $names[1]; grp = $grps[1]; topic = $topic[1]; who = $who[1]; fill = $fillB }
  )
}

# Cards of a week: one per (slot, day); a cell running over several slots becomes one tall card.
# Returns slots, cards ("slot,day" -> card), skip ("slot,day" covered by a taller card) and the header texts.
function Get-WeekLayout($Week) {
  $slots = @($Week.slots)
  $slotIndex = {
    param($row)
    for ($i = 0; $i -lt $slots.Count; $i++) { if ($row -ge $slots[$i].r -and $row -lt $slots[$i].r + $slots[$i].rs) { return $i } }
    $slots.Count - 1
  }

  # one card per (slot, day); a cell running over several slots becomes one tall card
  $cards = @{}; $skip = @{}
  foreach ($c in ($Week.cells | Sort-Object r, c)) {
    $si = & $slotIndex $c.r; $sj = & $slotIndex ($c.r + $c.rs - 1)
    for ($dc = 0; $dc -lt $c.cs; $dc++) {
      $col = $c.c + $dc
      if ($dc -gt 0) { for ($k = $si; $k -le $sj; $k++) { $skip["$k,$col"] = 'span' } ; continue }
      $key = "$si,$col"
      if (-not $cards[$key]) { $cards[$key] = [pscustomobject]@{ span = 1; cs = 1; parts = New-Object System.Collections.ArrayList } }
      if ($c.cs -gt 1) { $cards[$key].cs = $c.cs }
      if ($sj -gt $si) { $cards[$key].span = [Math]::Max($cards[$key].span, $sj - $si + 1); for ($k = $si + 1; $k -le $sj; $k++) { $skip["$k,$col"] = 'span' } }
      $s = $slots[$si]
      $role = 'topic'
      if ($c.rs -ge $s.rs -or $s.rs -eq 1) { $role = 'whole' }
      elseif ($c.r -eq $s.r) { $role = 'title' }
      elseif ($c.r -eq $s.r + $s.rs - 1) { $role = 'who' }
      [void]$cards[$key].parts.Add([pscustomobject]@{ cell = $c; role = $role })
    }
  }

  $d0 = [datetime]$Week.dates[0]; $d4 = [datetime]$Week.dates[4]
  $range = if ($d0.Month -eq $d4.Month) { "$($d0.Day)–$($d4.Day) $($script:TrMonths[$d4.Month]) $($d4.Year)" } else { (Format-TrDate $d0) + ' – ' + (Format-TrDate $d4 -Year) }
  $kNo = ''; $kName = $Week.committee
  if ($Week.committee -match '^(KOMİTE\s*\d+)\s*-\s*(.+)$') { $kNo = $Matches[1]; $kName = ConvertTo-TrTitle $Matches[2] }
  elseif ($kName) { $kName = ConvertTo-TrTitle $kName }
  else {
    # no committee title (e.g. a holiday week): use the big text from the cells
    $big = $Week.cells | Where-Object { $_.size -gt 14 -and $_.text } | Select-Object -First 1
    if ($big) { $kName = ConvertTo-TrTitle $big.text }
  }
  $weekLabel = if ($Week.week) { "$($Week.week). Hafta" } else { '' }

  # rows: a one-row slot where every day says the same thing is a full-width break bar
  $rows = for ($i = 0; $i -lt $slots.Count; $i++) {
    $s = $slots[$i]
    $texts = @(0..4 | ForEach-Object { $k = "$i,$_"; if ($skip[$k]) { $null } elseif ($cards[$k]) { ($cards[$k].parts | ForEach-Object { $_.cell.text }) -join ' ' } else { '' } })
    $live = @($texts | Where-Object { $null -ne $_ })
    if ($s.rs -eq 1 -and $live.Count -gt 1 -and @($live | Select-Object -Unique).Count -eq 1 -and $live[0]) {
      [pscustomobject]@{ brk = $true; live = $live.Count; label = $(if ($live[0] -eq 'ARA') { 'ÖĞLE ARASI' } else { $live[0] }); time = ($s.label -replace '\s*-\s*', ' – ') }
    }
    else {
      $times = @($s.label -split '\s*-\s*')
      [pscustomobject]@{ brk = $false; from = $(if ($s.label) { $times[0] } else { '' }); to = $(if ($s.label) { $times[-1] } else { '' }) }
    }
  }
  [pscustomobject]@{ slots = $slots; cards = $cards; skip = $skip; rows = @($rows); kNo = $kNo; kName = $kName; weekLabel = $weekLabel; range = $range }
}

# The pieces of one card, top to bottom: each with its Excel fill and its lines of text.
# A cross lesson gives two halves; otherwise neighbouring cells of the same fill share one piece.
function Get-CardSegments($Card) {
  if (-not $Card) { return , @() }
  $cross = Get-CrossHalves $Card
  if ($cross) {
    return , @(foreach ($h in $cross) {
        $lines = @([pscustomobject]@{ cls = 't'; text = "$(Get-LabName $h.name -Lab)-Grup $($h.grp)"; color = '' })
        if ($h.topic) { $lines += [pscustomobject]@{ cls = 'p'; text = $h.topic; color = '' } }
        if ($h.who) { $lines += [pscustomobject]@{ cls = 'w'; text = $h.who; color = '' } }
        [pscustomobject]@{ fill = $h.fill; half = $true; band = $false; lines = $lines }
      })
  }
  $segs = New-Object System.Collections.ArrayList
  foreach ($p in $Card.parts) {
    $fill = if ($p.cell.fill) { $p.cell.fill } else { '#FFFFFF' }
    if ($segs.Count -and $segs[$segs.Count - 1].fill -eq $fill) { [void]$segs[$segs.Count - 1].parts.Add($p) }
    else { $l = New-Object System.Collections.ArrayList; [void]$l.Add($p); [void]$segs.Add([pscustomobject]@{ fill = $fill; parts = $l }) }
  }
  , @(foreach ($sg in $segs) {
      $lines = @(foreach ($p in $sg.parts) {
          $c0 = $p.cell
          if ([string]::IsNullOrWhiteSpace($c0.text)) { continue }
          $cls = switch ($p.role) { 'title' { 't' } 'who' { 'w' } 'topic' { 'p' } default { if ($c0.bold) { 't' } else { 'p' } } }
          if ($c0.size -gt 14) { $cls = 'big' }
          $yazi = if ($p.role -in @('title', 'whole')) { Format-LabTitle $c0.text } else { $c0.text }
          [pscustomobject]@{ cls = $cls; text = (([string]$yazi -replace '\s+', ' ').Trim()); color = $(if ($c0.color -and $c0.color -ne '#000000') { $c0.color } else { '' }) }
        })
      [pscustomobject]@{ fill = $sg.fill; half = $false; band = ($segs.Count -gt 1 -and $sg.parts.Count -eq 1 -and $sg.parts[0].role -eq 'title'); lines = $lines }
    })
}

# The same week as data, for the phone widget that draws itself (Scriptable).
function ConvertTo-WeekData($Week) {
  $L = Get-WeekLayout $Week
  $days = @(for ($i = 0; $i -lt 5; $i++) { $dt = [datetime]$Week.dates[$i]; [ordered]@{ ad = $script:TrDays[[int]$dt.DayOfWeek]; tarih = (Format-TrDate $dt); iso = $Week.dates[$i] } })
  $rows = @(foreach ($r in $L.rows) { if ($r.brk) { [ordered]@{ ara = $r.label; saat = $r.time } } else { [ordered]@{ bas = $r.from; bit = $r.to } } })
  $cards = @(@(foreach ($k in $L.cards.Keys) {
      $si, $c = $k -split ','
      if ($L.rows[[int]$si].brk) { continue }   # the break bar is drawn from satirlar
      $card = $L.cards[$k]
      [ordered]@{
        satir = [int]$si; gun = [int]$c; boy = $card.span
        parca = @(foreach ($sg in (Get-CardSegments $card)) {
            [ordered]@{ renk = $sg.fill; yarim = $sg.half; bant = $sg.band; yazi = @(foreach ($ln in $sg.lines) { [ordered]@{ tur = $ln.cls; metin = $ln.text; renk = $ln.color } }) }
          })
      }
    }) | Sort-Object { $_.satir }, { $_.gun })
  [ordered]@{ komite = $L.kNo; ad = $L.kName; hafta = $L.weekLabel; aralik = $L.range; gunler = $days; satirlar = $rows; kartlar = $cards }
}

# -Compact: phone widget version, instructor lines hidden so the text can be drawn larger
function ConvertTo-WeekHtml($Week, [string]$Today = '', [int]$Width = 1000, [int]$Height = 1250, [switch]$Compact) {
  $L = Get-WeekLayout $Week
  $cards = $L.cards; $skip = $L.skip
  $kNo = $L.kNo; $kName = $L.kName; $weekLabel = $L.weekLabel; $range = $L.range

  $dayCls = @(0..4 | ForEach-Object { if (-not $Today) { '' } elseif ($Week.dates[$_] -eq $Today) { 'today' } else { 'other' } })

  $sb = New-Object System.Text.StringBuilder
  [void]$sb.Append(@"
<!DOCTYPE html><html lang="tr"><head><meta charset="utf-8"><style>
*{box-sizing:border-box;margin:0;padding:0}
html,body{width:${Width}px;height:${Height}px;overflow:hidden}
body{font-family:Inter,"Segoe UI Variable Text","Segoe UI",system-ui,sans-serif;background:#EEF0F4;color:#111827;padding:18px;display:flex;flex-direction:column;gap:12px}
.top{display:flex;align-items:center;gap:12px;padding:2px 4px;min-height:44px}
.pill{background:#111827;color:#fff;font-weight:700;font-size:14px;letter-spacing:.6px;padding:6px 12px;border-radius:999px;white-space:nowrap}
.name{font-size:21px;font-weight:700;flex:1;letter-spacing:-.2px}
.week{text-align:right;line-height:1.15}
.week b{display:block;font-size:19px}
.week span{font-size:14px;color:#6B7280}
table{flex:1;width:100%;border-collapse:separate;border-spacing:5px;table-layout:fixed;margin:-5px}
th{font-weight:700;font-size:16px;padding:4px 0 2px;line-height:1.15}
th small{display:block;font-weight:500;font-size:12.5px;color:#6B7280}
th.today{color:#fff}
th.today .dn{display:inline-block;background:#111827;border-radius:999px;padding:3px 14px 4px}
th.today small{color:#111827;font-weight:700}
td{vertical-align:middle;padding:0;height:1px}
td.time{text-align:center;line-height:1.2}
td.time b{display:block;font-size:15px}
td.time span{font-size:12.5px;color:#6B7280}
.card{height:100%;border-radius:11px;overflow:hidden;display:flex;flex-direction:column;box-shadow:0 1px 2px rgba(17,24,39,.10),0 0 0 1px rgba(17,24,39,.06);background:#fff}
td.today .card{box-shadow:0 0 0 3px #111827,0 6px 14px rgba(17,24,39,.18)}
.seg{flex:1;display:flex;flex-direction:column;justify-content:center;align-items:center;text-align:center;padding:5px 8px;gap:4px}
.seg.band{flex:0 0 auto;padding:6px 8px}
.seg.plain{background:#fff}
.t{font-weight:700;font-size:13.5px;line-height:1.15}
.p{font-size:13px;line-height:1.18}
.w{font-size:11.5px;line-height:1.15;opacity:.68}
.big{font-weight:800;font-size:46px;letter-spacing:1px}
tr.ara td{height:30px}
.brk{height:30px;display:flex;align-items:center;justify-content:center;gap:12px;border-radius:999px;background:rgba(255,255,255,.7);font-size:13px;font-weight:700;color:#6B7280;letter-spacing:.6px}
.brk span{font-weight:500;letter-spacing:0}
.seg.half{gap:3px;padding:4px 6px}
.seg.half+.seg.half{border-top:2px solid rgba(255,255,255,.9)}$(if ($Compact) { '.w{display:none}' })
</style></head><body>
<div class="top">$(if ($kNo) { "<div class=`"pill`">$(ConvertTo-HtmlText $kNo)</div>" })<div class="name">$(ConvertTo-HtmlText $kName)</div><div class="week"><b>$(ConvertTo-HtmlText $weekLabel)</b><span>$(ConvertTo-HtmlText $range)</span></div></div>
<table><colgroup><col style="width:9%"><col><col><col><col><col></colgroup>
<thead><tr><th></th>
"@)
  for ($i = 0; $i -lt 5; $i++) {
    $dt = [datetime]$Week.dates[$i]
    [void]$sb.Append("<th class=`"$($dayCls[$i])`"><span class=`"dn`">$($script:TrDays[[int]$dt.DayOfWeek])</span><small>$(Format-TrDate $dt)</small></th>")
  }
  [void]$sb.Append("</tr></thead><tbody>`n")

  for ($i = 0; $i -lt $L.rows.Count; $i++) {
    $r = $L.rows[$i]
    if ($r.brk) {
      [void]$sb.Append("<tr class=`"ara`"><td colspan=`"$($r.live + 1)`"><div class=`"brk`"><span>$(ConvertTo-HtmlText $r.time)</span>$(ConvertTo-HtmlText $r.label)</div></td></tr>`n")
      continue
    }
    $timeHtml = if ($r.from) { "<b>$(ConvertTo-HtmlText $r.from)</b><span>$(ConvertTo-HtmlText $r.to)</span>" } else { '' }
    [void]$sb.Append("<tr><td class=`"time`">$timeHtml</td>")
    for ($c = 0; $c -lt 5; $c++) {
      $k = "$i,$c"
      if ($skip[$k]) { continue }
      $card = $cards[$k]
      $attr = " class=`"$($dayCls[$c])`""
      if ($card -and $card.span -gt 1) { $attr += " rowspan=`"$($card.span)`"" }
      if ($card -and $card.cs -gt 1) { $attr += " colspan=`"$($card.cs)`"" }
      [void]$sb.Append("<td$attr><div class=`"card`">")
      foreach ($sg in (Get-CardSegments $card)) {
        # a cross lesson gives two halves, one per lab, each in its own Excel color
        $cls = if ($sg.half) { 'seg half' } elseif ($sg.fill -eq '#FFFFFF') { 'seg plain' } else { 'seg' }
        if ($sg.band) { $cls += ' band' }
        $bg = if ($sg.half -or $sg.fill -ne '#FFFFFF') { " style=`"background:$($sg.fill)`"" } else { '' }
        [void]$sb.Append("<div class=`"$cls`"$bg>")
        foreach ($ln in $sg.lines) {
          $st = if ($ln.color) { " style=`"color:$($ln.color)`"" } else { '' }
          [void]$sb.Append("<div class=`"$($ln.cls)`"$st>$(ConvertTo-HtmlText $ln.text)</div>")
        }
        [void]$sb.Append('</div>')
      }
      [void]$sb.Append('</div></td>')
    }
    [void]$sb.Append("</tr>`n")
  }
  # shrink oversized words (e.g. "RAMAZAN BAYRAMI") until they fit their card
  [void]$sb.Append(@'
</tbody></table><script>
document.querySelectorAll('.big').forEach(function (el) {
  var seg = el.parentElement, size = 46;
  el.style.overflowWrap = 'normal';
  while (size > 12 && (el.scrollWidth > seg.clientWidth - 12 || seg.scrollHeight > seg.clientHeight + 1)) { size -= 2; el.style.fontSize = size + 'px'; }
});
// safety net: if a crowded week is taller than the page, shrink the table so the last row is not cut off
(function () {
  var b = document.body, t = document.querySelector('table');
  for (var z = 1, i = 0; i < 20 && b.scrollHeight > b.clientHeight + 1; i++) { z -= 0.02; t.style.zoom = z; }
})();
</script></body></html>
'@)
  $sb.ToString()
}
