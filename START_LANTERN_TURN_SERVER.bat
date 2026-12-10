@echo off
setlocal
chcp 65001 >nul
title LANTERN Self-Hosted TURN Server
powershell.exe -NoLogo -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\Start-LanternTurn.ps1"
