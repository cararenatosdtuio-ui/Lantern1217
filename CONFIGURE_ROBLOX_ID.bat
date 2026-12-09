@echo off
setlocal
cd /d "%~dp0"
chcp 65001 >nul

echo ================================================
echo   LANTERN : Roblox Live - Roblox OAuth Setup
echo ================================================
echo.
echo This configures the Roblox OAuth Client ID only.
echo The site uses PKCE; a Client Secret is optional.
echo.
if not exist ".env" (
  copy ".env.example" ".env" >nul
  if errorlevel 1 (
    echo Could not create .env from .env.example.
    pause
    exit /b 1
  )
)
set "LANTERN_CLIENT_ID="
set /p "LANTERN_CLIENT_ID=Paste the Roblox OAuth Client ID: "
if not defined LANTERN_CLIENT_ID (
  echo.
  echo No Client ID entered. Nothing was changed.
  pause
  exit /b 1
)
powershell -NoProfile -ExecutionPolicy Bypass -Command "$p='.env'; $t=[IO.File]::ReadAllText($p); $v=$env:LANTERN_CLIENT_ID.Trim(); if ([string]::IsNullOrWhiteSpace($v)) { throw 'Client ID is empty' }; if ($t -match '(?m)^ROBLOX_CLIENT_ID=.*$') { $t=[regex]::Replace($t,'(?m)^ROBLOX_CLIENT_ID=.*$',('ROBLOX_CLIENT_ID='+$v)) } else { $t += [Environment]::NewLine+'ROBLOX_CLIENT_ID='+$v+[Environment]::NewLine }; [IO.File]::WriteAllText($p,$t,[Text.UTF8Encoding]::new($false))"
if errorlevel 1 (
  echo.
  echo Failed to update .env. Check PowerShell and try again.
  pause
  exit /b 1
)
echo.
echo Roblox Client ID saved to .env.
echo Restart the server by closing its window and running START_WINDOWS.bat again.
echo.
pause
