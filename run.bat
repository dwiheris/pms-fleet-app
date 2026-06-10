@echo off
title BKS PMS Report Server
echo =====================================================
echo   BKS Fleet PMS Report Generator
echo   Menyiapkan server...
echo =====================================================

python --version >nul 2>&1
if errorlevel 1 (
    echo ERROR: Python tidak ditemukan. Install Python 3.9+ dari python.org
    pause
    exit /b 1
)

echo Menginstall dependencies...
pip install -r requirements.txt --quiet

echo.
echo =====================================================
echo   Server berjalan di: http://localhost:5050
echo   Tekan Ctrl+C untuk menghentikan server
echo =====================================================
echo.

python app.py

pause
