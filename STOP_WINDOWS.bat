@echo off
setlocal
chcp 65001 >nul
cd /d "%~dp0"
where docker >nul 2>nul
if errorlevel 1 goto no_docker
docker compose down
pause
exit /b %ERRORLEVEL%
:no_docker
echo Docker Desktop is not installed or is not available in PATH.
pause
exit /b 1
