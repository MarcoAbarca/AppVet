@echo off
echo ==========================================
echo   VetCore - Iniciando Servidor Local
echo ==========================================
cd /d "%~dp0server"
node src/index.js
pause
