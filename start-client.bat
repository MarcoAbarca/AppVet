@echo off
echo ==========================================
echo   VetCore - Iniciando App Web (Frontend)
echo ==========================================
cd /d "%~dp0client"
npx vite --host
pause
