@echo off
setlocal
chcp 65001 >nul
cd /d "%~dp0"
where cloudflared >nul 2>nul
if errorlevel 1 goto no_cloudflared
echo ===============================================
echo   LANTERN : Roblox Live - HTTPS HLS Tunnel
echo ===============================================
echo Make sure MediaMTX is running first.
echo Copy the https://....trycloudflare.com URL shown below.
echo Set that exact URL as HLS_BASE_URL in Render Environment.
echo This temporary URL may change after restarting the tunnel.
echo.
cloudflared tunnel --url http://localhost:8888
pause
exit /b %ERRORLEVEL%
:no_cloudflared
echo ERROR: cloudflared was not found in PATH.
echo Download cloudflared for Windows from:
echo https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/downloads/
echo Place cloudflared.exe in this folder or add its folder to PATH, then run again.
pause
exit /b 1
