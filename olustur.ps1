<#
  Ders programı widget resimlerini üretir.
    site/gun/YYYY-MM-DD.png    o günün vurgulandığı hafta (5. tasarım)
    site/hafta/YYYY-MM-DD.png  pazartesi tarihli, vurgusuz hafta (2. tasarım)
    site/bugun.png, site/bu-hafta.png  Türkiye saatine göre bugünün kopyaları
    site/veri.json, site/index.html
  Kullanım:  pwsh ./olustur.ps1            (bu haftadan itibaren)
             pwsh ./olustur.ps1 -Tumu      (bütün yıl)
#>
param(
  [string]$Excel = '',
  [string]$Cikti = '',
  [switch]$Tumu,
  [int]$Paralel = 4,
  [string]$Tarih = ''   # test için "bugün"ü değiştirmek: 2026-12-09
)
$ErrorActionPreference = 'Stop'
$kok = $PSScriptRoot
. (Join-Path $kok 'araclar/excel.ps1')
. (Join-Path $kok 'araclar/cizim.ps1')

if (-not $Excel) {
  $Excel = Get-ChildItem -Path $kok -Filter '*.xlsx' | Sort-Object LastWriteTime -Descending | Select-Object -First 1 -ExpandProperty FullName
  if (-not $Excel) { throw 'Klasörde .xlsx dosyası bulunamadı.' }
}
if (-not $Cikti) { $Cikti = Join-Path $kok 'site' }
$bugun = if ($Tarih) { [datetime]::ParseExact($Tarih, 'yyyy-MM-dd', $null) } else { [datetime]::UtcNow.AddHours(3).Date }  # Türkiye UTC+3

function Find-Browser {
  $adaylar = @(
    "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe",
    "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe",
    "$env:ProgramFiles\Google\Chrome\Application\chrome.exe",
    "${env:LOCALAPPDATA}\Google\Chrome\Application\chrome.exe"
  )
  foreach ($a in $adaylar) { if ($a -and (Test-Path $a)) { return $a } }
  foreach ($n in @('google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser', 'microsoft-edge')) {
    $c = Get-Command $n -ErrorAction SilentlyContinue; if ($c) { return $c.Source }
  }
  throw 'Chrome/Edge bulunamadı.'
}

function Save-Text([string]$Path, [string]$Text) {
  $dir = Split-Path $Path -Parent; if (-not (Test-Path $dir)) { New-Item -ItemType Directory -Force -Path $dir | Out-Null }
  [IO.File]::WriteAllText($Path, $Text, (New-Object System.Text.UTF8Encoding($false)))
}

Write-Host "Excel: $Excel"
$wb = Read-Workbook $Excel
$weeks = @((Get-Weeks $wb) | Where-Object { $_ })
if ($weeks.Count -eq 0) { throw 'Excel içinde hafta bulunamadı.' }
Write-Host "$($weeks.Count) hafta bulundu ($($weeks[0].dates[0]) – $($weeks[-1].dates[4]))."

# what to draw: every week, or from last week on
$baslangic = if ($Tumu) { [datetime]::MinValue } else { $bugun.AddDays(-7) }
$isler = New-Object System.Collections.ArrayList
foreach ($w in $weeks) {
  if ([datetime]$w.dates[4] -lt $baslangic) { continue }
  # widget size (gun/, hafta/): ~1000x1050 px, the shape of a large phone widget (used by phones not yet on widget/iphone.js
  # and by small/medium widgets); big size (buyuk/): 2000x2500 px for the web page
  foreach ($v in @(@{ k = ''; w = 1150; h = 1208; s = '0.87'; c = $false }, @{ k = 'buyuk/'; w = 1000; h = 1250; s = '2'; c = $false })) {
    [void]$isler.Add([pscustomobject]@{ name = "$($v.k)hafta/$($w.dates[0])"; w = $v.w; h = $v.h; s = $v.s; html = (ConvertTo-WeekHtml $w -Width $v.w -Height $v.h -Compact:$v.c) })
    foreach ($d in $w.dates) { [void]$isler.Add([pscustomobject]@{ name = "$($v.k)gun/$d"; w = $v.w; h = $v.h; s = $v.s; html = (ConvertTo-WeekHtml $w -Today $d -Width $v.w -Height $v.h -Compact:$v.c) }) }
  }
}

# render only pages whose HTML changed since the last run (site/.html keeps the previous HTML)
$browser = Find-Browser
$linux = $IsLinux -eq $true
$bekleyen = @()
foreach ($is in $isler) {
  $htmlYol = Join-Path $Cikti ".html/$($is.name).html"; $pngYol = Join-Path $Cikti "$($is.name).png"
  $eski = if (Test-Path $htmlYol) { [IO.File]::ReadAllText($htmlYol) } else { '' }
  if ($eski -eq $is.html -and (Test-Path $pngYol)) { continue }
  Save-Text $htmlYol $is.html
  $pngDir = Split-Path $pngYol -Parent; if (-not (Test-Path $pngDir)) { New-Item -ItemType Directory -Force -Path $pngDir | Out-Null }
  if (Test-Path $pngYol) { Remove-Item $pngYol -Force }
  $bekleyen += [pscustomobject]@{ html = (Resolve-Path $htmlYol).Path; png = [IO.Path]::GetFullPath($pngYol); w = $is.w; h = $is.h; s = $is.s }
}
Write-Host "$($bekleyen.Count) resim çizilecek ($($isler.Count - $bekleyen.Count) tanesi değişmedi)."

function Start-Shot($b, [int]$Slot) {
  # every parallel browser gets its own profile folder (a shared one makes Chrome/Edge quit early)
  $profil = Join-Path ([IO.Path]::GetTempPath()) "dpw_profil_$Slot"
  $flags = @('--headless=new', '--disable-gpu', '--hide-scrollbars', '--no-first-run', '--no-default-browser-check',
    "--force-device-scale-factor=$($b.s)", "--window-size=$($b.w),$($b.h)")
  if ($b.PSObject.Properties['seffaf']) { $flags += '--default-background-color=00000000' }
  if ($linux) {
    # on Linux hand each argument over as-is (no quoting rules involved)
    $si = New-Object System.Diagnostics.ProcessStartInfo $browser
    $si.UseShellExecute = $false
    foreach ($a in (@('--no-sandbox', '--disable-dev-shm-usage') + $flags + @("--user-data-dir=$profil", "--screenshot=$($b.png)", ('file://' + $b.html)))) { $si.ArgumentList.Add($a) }
    return [System.Diagnostics.Process]::Start($si)
  }
  $argv = $flags + @("--user-data-dir=`"$profil`"", "--screenshot=`"$($b.png)`"", ([Uri]$b.html).AbsoluteUri)
  Start-Process -FilePath $browser -ArgumentList $argv -PassThru -WindowStyle Hidden
}
function Invoke-Shots($Liste, [int]$N) {
  $yuva = New-Object object[] $N
  foreach ($b in $Liste) {
    $bos = -1
    while ($bos -lt 0) {
      for ($i = 0; $i -lt $N; $i++) { if ($null -eq $yuva[$i] -or $yuva[$i].HasExited) { $bos = $i; break } }
      if ($bos -lt 0) { Start-Sleep -Milliseconds 100 }
    }
    $yuva[$bos] = Start-Shot $b $bos
  }
  foreach ($p in $yuva) { if ($p) { $p.WaitForExit() } }
}
Invoke-Shots $bekleyen $Paralel
$eksik = @($bekleyen | Where-Object { -not (Test-Path $_.png) })
if ($eksik.Count) { Write-Host "$($eksik.Count) resim yeniden deneniyor..."; Invoke-Shots $eksik 1 }
$eksik = @($bekleyen | Where-Object { -not (Test-Path $_.png) })
if ($eksik.Count) { throw "Çizilemeyen resimler: $(($eksik | ForEach-Object { Split-Path $_.png -Leaf }) -join ', ')" }

# today's copies (same rule the phone uses: weekday -> gun/<date>, weekend -> next Monday's week)
function Get-Monday([datetime]$d) {
  $dow = [int]$d.DayOfWeek
  if ($dow -eq 0) { $d.AddDays(1) } elseif ($dow -eq 6) { $d.AddDays(2) } else { $d.AddDays(1 - $dow) }
}
function Get-WeekImage([datetime]$mon) {
  $h = Join-Path $Cikti "hafta/$($mon.ToString('yyyy-MM-dd')).png"; if (Test-Path $h) { return $h }
  $tum = @(Get-ChildItem (Join-Path $Cikti 'hafta') -Filter '*.png' | Sort-Object Name)
  $sonraki = $tum | Where-Object { $_.BaseName -ge $mon.ToString('yyyy-MM-dd') } | Select-Object -First 1
  if ($sonraki) { return $sonraki.FullName }; $tum[-1].FullName
}
function Get-ImageFor([datetime]$d) {
  $dow = [int]$d.DayOfWeek
  if ($dow -ge 1 -and $dow -le 5) { $g = Join-Path $Cikti "gun/$($d.ToString('yyyy-MM-dd')).png"; if (Test-Path $g) { return $g } }
  Get-WeekImage (Get-Monday $d)
}
Copy-Item (Get-ImageFor $bugun) (Join-Path $Cikti 'bugun.png') -Force
Copy-Item (Get-WeekImage (Get-Monday $bugun)) (Join-Path $Cikti 'bu-hafta.png') -Force

$veri = [ordered]@{
  guncelleme = [datetime]::UtcNow.AddHours(3).ToString('yyyy-MM-dd HH:mm')
  haftalar   = @($weeks | ForEach-Object { [ordered]@{ pazartesi = $_.dates[0]; hafta = $_.week; komite = $_.committee } })
}
Save-Text (Join-Path $Cikti 'veri.json') ($veri | ConvertTo-Json -Depth 4)
# every week as data (veri/<monday>.json) for the iPhone widget that draws itself, and its drawing code
foreach ($w in $weeks) { Save-Text (Join-Path $Cikti "veri/$($w.dates[0]).json") ((ConvertTo-WeekData $w) | ConvertTo-Json -Depth 10 -Compress) }
New-Item -ItemType Directory -Force -Path (Join-Path $Cikti 'widget') | Out-Null
foreach ($f in @('cizim.js', 'iphone.js')) { Copy-Item (Join-Path $kok "widget/$f") (Join-Path $Cikti "widget/$f") -Force }
Copy-Item (Join-Path $kok 'araclar/index.html') (Join-Path $Cikti 'index.html') -Force

# Android widget images: drawn by the same widget/cizim.js as the iPhone (through araclar/sahte-scriptable.js), one per
# date from yesterday to the end of the schedule, 3x sharp (1092x1146 px), transparent outside the rounded corners.
# The phone picks android/<its date>.png, so the highlighted day changes at midnight even if this run is late.
$androidDir = Join-Path $Cikti 'android'
New-Item -ItemType Directory -Force -Path $androidDir | Out-Null
Get-ChildItem $androidDir -Filter '*.png' | Where-Object { $_.BaseName -match '^\d{4}-\d{2}-\d{2}$' -and $_.BaseName -lt $bugun.AddDays(-2).ToString('yyyy-MM-dd') } | Remove-Item -Force
$sahte = [IO.File]::ReadAllText((Join-Path $kok 'araclar/sahte-scriptable.js'))
$cizimJs = [IO.File]::ReadAllText((Join-Path $kok 'widget/cizim.js'))
$androidIs = @()
# every date up to the end of the schedule, so the phones keep working even if these nightly runs stop
# (GitHub pauses them after 60 days without changes to the repository); a page that did not change is not drawn again
$sonGun = ([datetime]$weeks[-1].dates[4]).AddDays(2)
$androidHepsi = 0
for ($d = $bugun.AddDays(-1); $d -le $sonGun; $d = $d.AddDays(1)) {
  $iso = $d.ToString('yyyy-MM-dd')
  $vYol = Join-Path $Cikti "veri/$((Get-Monday $d).ToString('yyyy-MM-dd')).json"
  if (-not (Test-Path $vYol)) { continue }
  $html = @"
<!DOCTYPE html><html><head><meta charset="utf-8"><style>html,body{margin:0;background:transparent}#widget{border-radius:22px;overflow:hidden;width:364px;height:382px}</style></head><body>
<script>window.EKRAN=[430,932];var DAMGA_YOK=true;</script>
<script>$sahte</script>
<script>$cizimJs</script>
<script>
try { var m = module.exports; m.olcuAyarla(JSON.parse(m.olcJs(m.olcuIstegi(0.364, FAM, 0)))); document.body.appendChild(m.ciz($([IO.File]::ReadAllText($vYol)), '$iso', { w: 364, h: 382 }).el); sigdir(); }
catch (e) { document.body.textContent = 'HATA: ' + e.message; }
</script></body></html>
"@
  $androidHepsi++
  $hYol = Join-Path $Cikti ".html/android/$iso.html"
  $png = Join-Path $androidDir "$iso.png"
  $eski = if (Test-Path $hYol) { [IO.File]::ReadAllText($hYol) } else { '' }
  if ($eski -eq $html -and (Test-Path $png)) { continue }
  Save-Text $hYol $html
  if (Test-Path $png) { Remove-Item $png -Force }
  $androidIs += [pscustomobject]@{ html = (Resolve-Path $hYol).Path; png = [IO.Path]::GetFullPath($png); w = 364; h = 382; s = '3'; seffaf = $true }
}
Invoke-Shots $androidIs $Paralel
$eksik = @($androidIs | Where-Object { -not (Test-Path $_.png) }); if ($eksik.Count) { Invoke-Shots $eksik 1 }
$bugunPng = Join-Path $androidDir "$($bugun.ToString('yyyy-MM-dd')).png"
if (Test-Path $bugunPng) { Copy-Item $bugunPng (Join-Path $androidDir 'bugun.png') -Force }
Write-Host "Android: $($androidIs.Count) resim çizildi ($($androidHepsi - $androidIs.Count) tanesi değişmedi), toplam $(@(Get-ChildItem $androidDir -Filter '*.png').Count)."
if (-not (Test-Path (Join-Path $Cikti '.nojekyll'))) { Save-Text (Join-Path $Cikti '.nojekyll') '' }
Write-Host "Bitti. Bugün ($($bugun.ToString('yyyy-MM-dd'))) için: $(Split-Path (Get-ImageFor $bugun) -Leaf)"
