@echo off
setlocal
chcp 65001 >nul
title Check LANTERN TURN Server
cd /d "%~dp0"
echo === Container status ===
docker compose -f docker-compose.turn.yml ps
echo.
echo === Recent Coturn logs ===
docker compose -f docker-compose.turn.yml logs --tail 60 lantern-turn
echo.
pause
