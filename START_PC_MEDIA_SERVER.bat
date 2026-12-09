@echo off
setlocal
chcp 65001 >nul
cd /d "%~dp0"
echo ===============================================
echo   LANTERN : Roblox Live - PC Media Server
echo ===============================================
where docker >nul 2>nul
if errorlevel 1 goto no_docker
docker compose version >nul 2>nul
if errorlevel 1 goto no_compose
echo Starting MediaMTX (OBS RTMP + HLS)...
docker compose -f docker-compose.media-server.yml up -d
if errorlevel 1 goto start_failed
echo.
echo MediaMTX is running.
echo OBS server: rtmp://localhost:1935
 echo HLS local: http://localhost:8888
 echo.
echo To allow remote viewers, start the HTTPS tunnel using START_HLS_TUNNEL.bat.
echo Keep this PC, Docker Desktop, and the tunnel running during broadcasts.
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
