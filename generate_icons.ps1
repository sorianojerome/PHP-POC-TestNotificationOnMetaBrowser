Add-Type -AssemblyName System.Drawing
if (-not (Test-Path "icons")) {
    New-Item -ItemType Directory -Path "icons" | Out-Null
}

$sizes = @(192, 512)
foreach ($size in $sizes) {
    $bmp = New-Object System.Drawing.Bitmap([int]$size, [int]$size)
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
    $g.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::AntiAliasGridFit
    
    # Background gradient
    $rect = New-Object System.Drawing.Rectangle(0, 0, [int]$size, [int]$size)
    $color1 = [System.Drawing.Color]::FromArgb(255, 99, 102, 241) # Indigo
    $color2 = [System.Drawing.Color]::FromArgb(255, 147, 51, 234) # Purple
    $brush = New-Object System.Drawing.Drawing2D.LinearGradientBrush($rect, $color1, $color2, [float]45.0)
    $g.FillEllipse($brush, [int]($size * 0.05), [int]($size * 0.05), [int]($size * 0.9), [int]($size * 0.9))
    
    # Text
    $font = New-Object System.Drawing.Font("Arial", [float]($size * 0.28), [System.Drawing.FontStyle]::Bold)
    $whiteBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::White)
    $format = New-Object System.Drawing.StringFormat
    $format.Alignment = [System.Drawing.StringAlignment]::Center
    $format.LineAlignment = [System.Drawing.StringAlignment]::Center
    
    $rectF = New-Object System.Drawing.RectangleF([float]0.0, [float]0.0, [float]$size, [float]$size)
    $g.DrawString("FCM", $font, $whiteBrush, $rectF, $format)
    
    $filePath = "icons/icon-$size.png"
    $bmp.Save($filePath, [System.Drawing.Imaging.ImageFormat]::Png)
    
    $g.Dispose()
    $bmp.Dispose()
    Write-Host "Created $filePath successfully"
}
