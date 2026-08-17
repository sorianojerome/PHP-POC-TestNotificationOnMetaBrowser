@echo off
title FCM Push PWA Server (Port 8000)
color 0A

echo ========================================================
echo   Meta Browser FCM Push Notification PWA Server
echo ========================================================
echo.
echo [1] Checking PHP installation...
php -v >nul 2>&1
if %errorlevel% neq 0 (
    color 0C
    echo [ERROR] PHP is not found in your Windows PATH.
    echo Please make sure PHP or WAMP is installed and added to PATH.
    pause
    exit /b 1
)

echo [OK] PHP is available.
echo.
echo [2] Starting local HTTP server on port 8000...
echo.
echo  - Local URL:  http://localhost:8000/index.php
echo.
echo  - For Meta Quest Browser testing, open another terminal and run:
echo    ngrok http 8000
echo.
echo ========================================================
echo Press Ctrl+C at any time to stop the server.
echo ========================================================
echo.

php -S 0.0.0.0:8000
pause
