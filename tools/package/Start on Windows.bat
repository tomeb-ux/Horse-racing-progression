@echo off
cd /d "%~dp0game"
set P=8095
py -3 -c "1" >nul 2>nul && goto py
python -c "1" >nul 2>nul && goto python
node -v >nul 2>nul && goto node
echo Python and Node.js were not found. Opening the single-file version instead.
start "" "..\Final-Furlong-Graphics-Update.html"
exit /b
:py
start "" http://localhost:%P%
py -3 -m http.server %P% --bind 127.0.0.1
exit /b
:python
start "" http://localhost:%P%
python -m http.server %P% --bind 127.0.0.1
exit /b
:node
start "" http://localhost:%P%
node ..\serve.js %P%
