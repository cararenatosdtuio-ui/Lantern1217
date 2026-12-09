@echo off
setlocal
chcp 65001 >nul
title LANTERN : Roblox Live - GitHub Publisher (Path Fix)

powershell.exe -NoLogo -NoProfile -ExecutionPolicy Bypass -File "%~dp0PUBLISH_TO_GITHUB.ps1"
set "RESULT=%ERRORLEVEL%"
if not "%RESULT%"=="0" (
  echo.
  echo [FAILED] GitHub publishing did not complete. See the PowerShell message above.
)
echo.
pause
exit /b %RESULT%
