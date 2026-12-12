@echo off
chcp 65001 >nul
setlocal enabledelayedexpansion
cd /d "%~dp0"

echo ============================================================
echo   Pip ^& Pals - Classroom LAN Server (Windows Test Launcher)
echo ============================================================

if exist "classroom.env" (
  for /f "usebackq tokens=1,* delims==" %%A in ("classroom.env") do (
    set "line=%%A"
    if not "!line!"=="" if not "!line:~0,1!"=="#" (
      set "val=%%B"
      set "val=!val:"=!"
      set "%%A=!val!"
    )
  )
)

if "%HOST%"=="" set "HOST=0.0.0.0"
if "%PORT%"=="" set "PORT=4173"

where node >nul 2>&1
if errorlevel 1 (
  echo.
  echo Node.js 18+ not found. Please install from https://nodejs.org/
  pause
  exit /b 1
)

for /f %%V in ('node -v') do set "NODE_VER=%%V"
echo Node.js: %NODE_VER%
echo Teacher URL: http://127.0.0.1:%PORT%/#/teacher
echo Press Ctrl + C or close this window to stop the server.
echo.

start "" /b cmd /c "timeout /t 2 /nobreak >nul && start http://127.0.0.1:%PORT%/#/teacher"
node server.mjs
if errorlevel 1 (
  echo.
  echo Server exited with an error.
  pause
)
