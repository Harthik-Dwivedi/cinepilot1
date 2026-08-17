@echo off
cd /d "%~dp0"
title CinePilot - leave this window open
echo ==========================================
echo   Starting CinePilot
echo ==========================================
echo.

where node >nul 2>nul
if errorlevel 1 (
  echo [X] Node.js is not installed, or not on your PATH.
  echo     Download it from https://nodejs.org and install, then run this again.
  echo.
  pause
  exit /b 1
)

if not exist "node_modules\express\package.json" (
  echo Installing dependencies, this may take a minute...
  call npm install
  echo.
)

echo Starting the server...
echo.
echo   When you see "Server running", open your browser at:
echo      http://localhost:3000
echo.
echo   Leave this window OPEN while you use the site.
echo   Press Ctrl+C here to stop it.
echo.
echo ------------------------------------------
call npm start

echo.
echo ------------------------------------------
echo The server has stopped. Any error is shown above.
echo.
pause
