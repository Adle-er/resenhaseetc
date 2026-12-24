@echo off
title Painel Editorial - Resenhas & Etc
cd /d "%~dp0"
echo Iniciando Painel Editorial em http://localhost:3333/admin ...
where node >nul 2>nul
if %errorlevel%==0 (
  node scripts/admin-server.js --open
) else (
  "C:\Program Files\nodejs\node.exe" scripts/admin-server.js --open
)
pause
