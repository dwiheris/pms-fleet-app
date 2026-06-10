@echo off
title BKS Fleet PMS Report Online
cd /d "%~dp0"

echo ============================================================
echo   BKS FLEET PMS REPORT - AKSES ONLINE GRATIS
echo ============================================================
echo.

powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0run_online.ps1"

echo.
echo Akses online telah dihentikan.
pause
