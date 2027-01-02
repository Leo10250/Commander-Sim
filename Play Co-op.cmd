@echo off
setlocal
cd /d "%~dp0"
rem Prefer the project version if it is installed through NVM for Windows.
set /p NODE_VERSION=<.nvmrc
set "NODE_DIR=%USERPROFILE%\AppData\Local\Author Software\nvm\installs\v%NODE_VERSION%"
if exist "%NODE_DIR%\node.exe" set "PATH=%NODE_DIR%;%PATH%"
if not exist "node_modules\vite" (
  echo Run npm ci in this folder once before hosting.
  pause
  exit /b 1
)
node scripts/lan.mjs
if errorlevel 1 pause
