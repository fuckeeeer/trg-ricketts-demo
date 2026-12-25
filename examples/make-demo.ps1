# Generates a schematic demo image (NOT a real X-ray) and a matching demo markup JSON.
# mm coordinates are relative to N (0,0), x forward (to the right), y upward.
Add-Type -AssemblyName System.Drawing
$ErrorActionPreference = 'Stop'

$W = 1600; $H = 1200
$S = 5.5
$OX = 700; $OY = 300   # pixel position of N

$bmp = New-Object System.Drawing.Bitmap($W, $H)
$g = [System.Drawing.Graphics]::FromImage($bmp)
$g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
$g.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::AntiAliasGridFit

function C([int]$r, [int]$gg, [int]$b) { return [System.Drawing.Color]::FromArgb($r, $gg, $b) }

# Background
$bg = New-Object System.Drawing.Drawing2D.LinearGradientBrush((New-Object System.Drawing.Point(0, 0)), (New-Object System.Drawing.Point(0, $H)), (C 8 14 27), (C 18 31 52))
$g.FillRectangle($bg, 0, 0, $W, $H)

# soft glow behind the skull
$glowPath = New-Object System.Drawing.Drawing2D.GraphicsPath
$glowPath.AddEllipse(180, 90, 760, 900)
$glowBrush = New-Object System.Drawing.Drawing2D.PathGradientBrush($glowPath)
$glowBrush.CenterColor = [System.Drawing.Color]::FromArgb(46, 70, 105, 150)
$glowBrush.SurroundColors = @([System.Drawing.Color]::FromArgb(0, 70, 105, 150))
$g.FillPath($glowBrush, $glowPath)

# Skull silhouette
$path = New-Object System.Drawing.Drawing2D.GraphicsPath
$path.StartFigure()
$path.AddBezier(430, 80, 560, 70, 690, 120, 742, 215)
$path.AddBezier(742, 215, 762, 255, 740, 285, 700, 300)
$path.AddBezier(700, 300, 770, 390, 830, 470, 848, 555)
$path.AddBezier(848, 555, 850, 585, 790, 600, 735, 602)
$path.AddBezier(735, 602, 760, 640, 765, 675, 738, 700)
$path.AddBezier(738, 700, 720, 712, 712, 730, 732, 748)
$path.AddBezier(732, 748, 752, 765, 730, 795, 705, 805)
$path.AddBezier(705, 805, 690, 840, 672, 865, 660, 882)
$path.AddBezier(660, 882, 650, 905, 645, 930, 640, 950)
$path.AddBezier(640, 950, 580, 935, 520, 900, 470, 852)
$path.AddBezier(470, 852, 440, 800, 430, 720, 415, 650)
$path.AddBezier(415, 650, 400, 600, 390, 560, 390, 520)
$path.AddBezier(390, 520, 380, 480, 350, 450, 300, 450)
$path.AddBezier(300, 450, 220, 460, 170, 520, 165, 610)
$path.AddBezier(165, 610, 120, 470, 150, 250, 260, 140)
$path.AddBezier(260, 140, 310, 95, 370, 82, 430, 80)
$path.CloseFigure()

$boneFill = New-Object System.Drawing.Drawing2D.LinearGradientBrush((New-Object System.Drawing.Point(100, 60)), (New-Object System.Drawing.Point(820, 980)), (C 42 63 90), (C 24 39 60))
$bonePen = New-Object System.Drawing.Pen((C 92 130 176), 4)
$g.FillPath($boneFill, $path)
$g.DrawPath($bonePen, $path)

# Orbit (stylised)
$orbitPen = New-Object System.Drawing.Pen((C 78 112 152), 3)
$orbitBrush = New-Object System.Drawing.SolidBrush((C 15 25 42))
$g.FillEllipse($orbitBrush, 742, 432, 88, 74)
$g.DrawEllipse($orbitPen, 742, 432, 88, 74)

# Cranial base / sella sketch
$g.FillEllipse($orbitBrush, 408, 352, 92, 60)
$g.DrawEllipse($orbitPen, 408, 352, 92, 60)

# Teeth (stylised, ghostly)
$toothFill = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(205, 52, 82, 116))
$toothPen = New-Object System.Drawing.Pen([System.Drawing.Color]::FromArgb(210, 112, 150, 194), 2.5)
function RR([single]$x, [single]$y, [single]$w, [single]$h, [single]$r) {
  $p = New-Object System.Drawing.Drawing2D.GraphicsPath
  $p.AddArc($x, $y, 2 * $r, 2 * $r, 180, 90)
  $p.AddArc($x + $w - 2 * $r, $y, 2 * $r, 2 * $r, 270, 90)
  $p.AddArc($x + $w - 2 * $r, $y + $h - 2 * $r, 2 * $r, 2 * $r, 0, 90)
  $p.AddArc($x, $y + $h - 2 * $r, 2 * $r, 2 * $r, 90, 90)
  $p.CloseFigure()
  return $p
}
$teeth = @(
  @(512, 590, 18, 52, 8), @(540, 588, 18, 54, 8), @(506, 632, 60, 56, 12),
  @(512, 736, 18, 48, 8), @(540, 736, 18, 48, 8), @(506, 692, 60, 50, 12),
  @(592, 646, 30, 58, 10), @(592, 700, 30, 44, 10),
  @(650, 668, 46, 70, 14), @(640, 744, 44, 52, 12)
)
foreach ($t in $teeth) {
  $tp = RR $t[0] $t[1] $t[2] $t[3] $t[4]
  $g.FillPath($toothFill, $tp)
  $g.DrawPath($toothPen, $tp)
}

# Calibration ruler: 100 mm = 550 px at 5.5 px/mm
$rulerPen = New-Object System.Drawing.Pen((C 143 183 234), 4)
$g.DrawLine($rulerPen, 100, 1115, 650, 1115)
for ($i = 0; $i -le 10; $i++) {
  $x = 100 + $i * 55
  $len = if ($i % 5 -eq 0) { 30 } else { 16 }
  $g.DrawLine($rulerPen, $x, (1115 - $len), $x, (1115 + $len))
}
$font = New-Object System.Drawing.Font('Segoe UI', 22, [System.Drawing.FontStyle]::Bold)
$fontSmall = New-Object System.Drawing.Font('Segoe UI', 19, [System.Drawing.FontStyle]::Bold)
$txtBrush = New-Object System.Drawing.SolidBrush((C 175 205 240))
$txtSoft = New-Object System.Drawing.SolidBrush((C 128 158 196))
$g.DrawString('СХЕМА-ПРИМЕР · не реальный снимок ТРГ · 5,5 px/мм', $font, $txtSoft, 36, 26)
$g.DrawString('0', $fontSmall, $txtBrush, 88, 1148)
$g.DrawString('100 мм', $fontSmall, $txtBrush, 590, 1148)
$g.DrawString('линия для калибровки масштаба', (New-Object System.Drawing.Font('Segoe UI', 16, [System.Drawing.FontStyle]::Regular)), $txtSoft, 180, 1150)

$outDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$pngPath = Join-Path $outDir 'demo-schema.png'
$bmp.Save($pngPath, [System.Drawing.Imaging.ImageFormat]::Png)
$g.Dispose(); $bmp.Dispose()

# Demo markup in mm
$mm = [ordered]@{
  N = @(0, 0); Ba = @(-60, -18); Pt = @(-33, -38); Po = @(-46, -30); Or = @(20, -33);
  A = @(-2.4, -64); ANS = @(-2, -51); U6 = @(-30.5, -64);
  Pog = @(-7.2, -105); Gn = @(-9, -112); Me = @(-11, -118); Go = @(-42, -100);
  Xi = @(-66, -55); Pm = @(-11, -97); DC = @(-78, -33);
  L1 = @(-4.2, -88); L1a = @(-14.8, -107.3)
}
$points = [ordered]@{}
foreach ($k in $mm.Keys) {
  $points[$k] = [ordered]@{
    x = [math]::Round($OX + $S * $mm[$k][0], 1)
    y = [math]::Round($OY - $S * $mm[$k][1], 1)
  }
}

$bytes = [System.IO.File]::ReadAllBytes($pngPath)
$dataUrl = 'data:image/png;base64,' + [Convert]::ToBase64String($bytes)
$project = [ordered]@{
  app = 'trg-ricketts-demo'; version = 1
  note = 'Демо-разметка для схематичного изображения demo-schema.png (не реальный снимок)'
  savedAt = (Get-Date).ToString('o')
  image = [ordered]@{ name = 'demo-schema.png'; width = $W; height = $H; dataUrl = $dataUrl }
  pxPerMm = $S
  points = $points
}
$jsonPath = Join-Path $outDir 'demo-project.json'
[System.IO.File]::WriteAllText($jsonPath, ($project | ConvertTo-Json -Depth 8 -Compress), (New-Object System.Text.UTF8Encoding($false)))
Write-Output "saved $pngPath ($([math]::Round($bytes.Length / 1KB)) KB), $jsonPath"
$points | ConvertTo-Json -Depth 4
