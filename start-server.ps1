Write-Host "========================================================" -ForegroundColor Cyan
Write-Host "  Meta Browser FCM Push Notification PWA Server" -ForegroundColor Cyan
Write-Host "========================================================" -ForegroundColor Cyan
Write-Host ""

$phpPath = Get-Command php -ErrorAction SilentlyContinue
if (-not $phpPath) {
    Write-Host "[ERROR] PHP is not found in your environment PATH." -ForegroundColor Red
    Write-Host "Please ensure PHP or WAMP is installed." -ForegroundColor Red
    exit 1
}

$port = 8000
Write-Host "[OK] PHP found at: $($phpPath.Source)" -ForegroundColor Green
Write-Host ""
Write-Host "Starting HTTP server on port $port..." -ForegroundColor Yellow
Write-Host " - Local URL: http://localhost:$port/index.php" -ForegroundColor White
Write-Host ""
Write-Host "For Meta Quest Browser testing, open another terminal and run:" -ForegroundColor Yellow
Write-Host "   ngrok http $port" -ForegroundColor Green
Write-Host ""
Write-Host "========================================================" -ForegroundColor Cyan
Write-Host "Press Ctrl+C to stop the server." -ForegroundColor Gray
Write-Host ""

php -S 0.0.0.0:$port
