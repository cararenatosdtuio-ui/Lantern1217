@echo off
setlocal
chcp 65001 >nul
cd /d "%~dp0"

echo ===============================================
echo       LANTERN : Roblox Live - Windows Starter
echo ===============================================

if exist ".env" goto env_ready
if not exist ".env.example" goto missing_env_example
copy /y ".env.example" ".env" >nul
if errorlevel 1 goto copy_env_error
echo Created .env from .env.example.

:env_ready
where docker >nul 2>nul
if errorlevel 1 goto use_node
docker compose version >nul 2>nul
if errorlevel 1 goto use_node
echo Starting the LANTERN website and browser-live API with Docker Compose...
docker compose up --build
set "EXIT_CODE=%ERRORLEVEL%"
echo Docker Compose has stopped. Exit code: %EXIT_CODE%
pause
exit /b %EXIT_CODE%

:use_node
where node >nul 2>nul
if errorlevel 1 goto no_node
node -e "require('node:sqlite')" >nul 2>nul
if errorlevel 1 goto old_node
echo Docker was not found. Starting the website and API only.
echo Browser screen sharing uses WebRTC. A TURN relay may be needed on restricted networks.
if exist "node_modules" goto node_modules_ready
echo Installing required packages...
call npm install
if errorlevel 1 goto install_error

:node_modules_ready
echo Starting LANTERN : Roblox Live...
call npm start
set "EXIT_CODE=%ERRORLEVEL%"
pause
exit /b %EXIT_CODE%

:no_node
echo ERROR: Node.js 22.5 or newer is required.
echo Install it from https://nodejs.org/ and run this file again.
pause
exit /b 1

:old_node
echo ERROR: Your Node.js version is too old. Install Node.js 22.5 or newer.
pause
exit /b 1

:install_error
echo ERROR: npm install failed. Check your internet connection and Node.js installation.
pause
exit /b 1

:missing_env_example
echo ERROR: .env.example is missing. Extract the full ZIP package again.
pause
exit /b 1

:copy_env_error
echo ERROR: Could not create .env. Check folder permissions.
pause
exit /b 1
