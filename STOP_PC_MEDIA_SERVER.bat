@echo off
setlocal
chcp 65001 >nul
cd /d "%~dp0"
where docker >nul 2>nul
if errorlevel 1 (
  echo Docker Desktop is not available.
  pause
  exit /b 1
)
docker compose -f docker-compose.media-server.yml down
pause
