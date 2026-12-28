@echo off
title A.P. Enterprises Local LAN Camera ^& Wi-Fi Scanner
echo ================================================================
echo   A.P. Enterprises - Local LAN Scanner Bridge
echo   Supports: Hikvision SADP + CP Plus/Dahua + ONVIF + Wi-Fi ARP
echo ================================================================
where node >nul 2>nul
if %errorlevel% neq 0 (
  echo [!] Node.js is not installed. Please install Node.js LTS from https://nodejs.org
  pause
  exit /b 1
)
node "%~dp0ap-lan-scanner.js"
pause
