@echo off
setlocal
cd /d "%~dp0"

REM Ensure Electron always starts as a GUI app (not headless Node mode)
set "ELECTRON_RUN_AS_NODE="

if exist "C:\Program Files\nodejs" (
  set "PATH=C:\Program Files\nodejs;%PATH%"
)

if not exist "dist\index.html" (
  echo Building .BROWSER renderer...
  call npm run build:renderer
  if errorlevel 1 (
    echo Renderer build failed.
    pause
    exit /b 1
  )
)

if not exist "dist-electron\electron\main.js" (
  echo Building .BROWSER main process...
  call npm run build:main
  if errorlevel 1 (
    echo Main process build failed.
    pause
    exit /b 1
  )
)

if exist "node_modules\electron\dist\electron.exe" (
  echo Launching .BROWSER...
  start "" /d "%~dp0" "%~dp0node_modules\electron\dist\electron.exe" .
  exit /b 0
)

if exist "release\win-unpacked\.BROWSER.exe" (
  echo Launching .BROWSER...
  start "" /d "%~dp0release\win-unpacked" "%~dp0release\win-unpacked\.BROWSER.exe"
  exit /b 0
)

echo Electron binary not found. Run npm install first.
pause
exit /b 1
