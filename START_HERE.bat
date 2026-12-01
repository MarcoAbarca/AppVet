@echo off
echo ==========================================
echo   VetCore MVP - Arranque Completo
echo ==========================================
echo.
echo Iniciando Servidor Backend en puerto 4000...
start "VetCore - Servidor API" cmd /k "cd /d "%~dp0server" && node src/index.js"
timeout /t 2 /nobreak > NUL
echo Iniciando Frontend en puerto 5173...
start "VetCore - App Web" cmd /k "cd /d "%~dp0client" && npx vite --host"
echo.
echo ===========================================
echo  Ambos servicios iniciados!
echo  - Backend API:    http://localhost:4000
echo  - App Web (PC):   http://localhost:5173
echo ===========================================
echo.
echo Abre http://localhost:5173 en tu navegador
echo Para el celular, usa el boton "Conectar Celular" (QR)
echo.
pause
