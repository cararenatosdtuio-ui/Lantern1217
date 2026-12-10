@echo off
setlocal
chcp 65001 >nul
cd /d "%~dp0"
echo ============================================================
echo   LANTERN : Roblox Live - OBS RTMP Media Server
echo ============================================================
where docker >nul 2>nul
if errorlevel 1 goto no_docker
docker compose version >nul 2>nul
if errorlevel 1 goto no_compose

set "LAN_IP="
for /f "usebackq delims=" %%I in (`powershell -NoProfile -Command "(Get-NetIPConfiguration -ErrorAction SilentlyContinue ^| Where-Object {$_.IPv4DefaultGateway} ^| Select-Object -First 1).IPv4Address.IPAddress"`) do set "LAN_IP=%%I"
set "PUBLIC_IP="
for /f "usebackq delims=" %%I in (`powershell -NoProfile -Command "try {(Invoke-RestMethod -Uri 'https://api.ipify.org' -TimeoutSec 6).ToString()} catch {''}"`) do set "PUBLIC_IP=%%I"

echo.
echo Starting MediaMTX (OBS RTMP ingest + HLS playback)...
docker compose -f docker-compose.media-server.yml up -d
if errorlevel 1 goto start_failed

echo.
echo [LOCAL MEDIA SERVER]
echo OBS local address : rtmp://localhost:1935
echo HLS local address : http://localhost:8888
if not "%LAN_IP%"=="" echo This PC local IPv4  : %LAN_IP%
if not "%PUBLIC_IP%"=="" echo Detected public IP  : %PUBLIC_IP%
if not "%PUBLIC_IP%"=="" echo Suggested RTMP URL : rtmp://%PUBLIC_IP%:1935

echo.
echo [IMPORTANT - REQUIRED FOR PUBLIC OBS STREAMING]
echo 1. In your router, forward TCP port 1935 to this PC.
if not "%LAN_IP%"=="" echo    Destination PC IP: %LAN_IP%
echo 2. Reserve this PC's LAN IP in your router (DHCP reservation).
echo 3. If your public IP changes, use a DDNS hostname and update RTMP_SERVER_URL.
echo 4. Run START_HLS_TUNNEL.bat in another window for HTTPS HLS playback.
echo 5. In Render Environment set RTMP_SERVER_URL and HLS_BASE_URL,
echo    then save and redeploy the LANTERN web service.
echo.
echo NOTE: Cloudflare Quick Tunnel exposes the HLS HTTP endpoint only.
echo       It does NOT tunnel OBS RTMP TCP port 1935.
echo       CGNAT may prevent inbound port forwarding; use a public VPS then.
echo.
netsh advfirewall firewall add rule name="LANTERN MediaMTX RTMP 1935" dir=in action=allow protocol=TCP localport=1935 >nul 2>nul
if errorlevel 1 echo Windows Firewall rule not added automatically. Run this BAT as Administrator or allow Docker Desktop through Windows Firewall.
echo Keep this PC, Docker Desktop, and the HLS tunnel running during broadcasts.
pause
exit /b 0
:no_docker
echo ERROR: Docker Desktop was not found. Install and start Docker Desktop first.
pause
exit /b 1
:no_compose
echo ERROR: Docker Compose is unavailable. Update Docker Desktop.
pause
exit /b 1
:start_failed
echo ERROR: MediaMTX failed to start. Check Docker Desktop and the compose logs.
docker compose -f docker-compose.media-server.yml logs --tail=80
pause
exit /b 1
