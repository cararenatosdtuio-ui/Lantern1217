@echo off
chcp 65001 >nul
setlocal
cd /d "%~dp0"
title LANTERN : Roblox Live - GitHub Publisher

echo ================================================
echo   LANTERN : Roblox Live - GitHub Publisher
echo ================================================
echo.
echo This script uploads the project source to:
echo https://github.com/cararenatosdtuio-ui/Lantern1217

echo.
echo Safety check: .env, .data and node_modules are excluded by .gitignore.
echo Never add Roblox Client Secrets, passwords, or session cookies.
echo.

where git >nul 2>&1
if errorlevel 1 (
  echo [ERROR] Git for Windows was not found.
  echo Install Git for Windows from https://git-scm.com/download/win
  echo Then run this file again.
  start "" "https://git-scm.com/download/win"
  pause
  exit /b 1
)

if not exist .git (
  echo [1/5] Initializing Git repository...
  git init
  if errorlevel 1 goto :failed
) else (
  echo [1/5] Existing Git repository found.
)

echo [2/5] Setting main branch...
git branch -M main
if errorlevel 1 goto :failed

echo [3/5] Setting GitHub destination...
git remote get-url origin >nul 2>&1
if errorlevel 1 (
  git remote add origin https://github.com/cararenatosdtuio-ui/Lantern1217.git
) else (
  git remote set-url origin https://github.com/cararenatosdtuio-ui/Lantern1217.git
)
if errorlevel 1 goto :failed

echo [4/5] Preparing project files...
git add -A
if errorlevel 1 goto :failed

git diff --cached --quiet
if errorlevel 1 (
  git config user.name "LANTERN Project Publisher"
  git config user.email "lantern-project-publisher@users.noreply.github.com"
  git commit -m "Publish LANTERN Roblox Live source"
  if errorlevel 1 goto :failed
) else (
  echo No new file changes to commit.
)

echo [5/5] Uploading to GitHub...
echo A browser sign-in may appear. Sign in to GitHub and approve Git Credential Manager.
echo Do not paste passwords or tokens into this command window or ChatGPT.
git push -u origin main
if errorlevel 1 goto :failed

echo.
echo ================================================
echo   SUCCESS: Project files uploaded to GitHub.
echo ================================================
echo Repository: https://github.com/cararenatosdtuio-ui/Lantern1217
echo Next: tell ChatGPT "GitHub 업로드 완료" to continue Render deployment.
start "" "https://github.com/cararenatosdtuio-ui/Lantern1217"
pause
exit /b 0

:failed
echo.
echo [FAILED] GitHub upload did not complete.
echo Check the error above. If GitHub asks you to sign in, finish the browser sign-in and run this file again.
pause
exit /b 1
