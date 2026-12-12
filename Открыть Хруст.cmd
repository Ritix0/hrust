@echo off
chcp 65001 >nul
cd /d "%~dp0"
start "" /min "C:\nvm4w\nodejs\node.exe" "%~dp0server.mjs"
timeout /t 2 /nobreak >nul
start "" "msedge.exe" "http://127.0.0.1:3845/"
