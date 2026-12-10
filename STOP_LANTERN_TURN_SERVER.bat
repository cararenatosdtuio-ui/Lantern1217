@echo off
setlocal
chcp 65001 >nul
title Stop LANTERN TURN Server
cd /d "%~dp0"
docker compose -f docker-compose.turn.yml down
pause
