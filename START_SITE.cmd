@echo off
rem Starts a small local web server for the site and opens the site in your browser as soon as the server answers.
rem Close this window (or press Ctrl+C) to stop the server. Needs Python 3.
rem (Double-clicking index.html also works, without a server.)
setlocal
cd /d "%~dp0"

rem --- find Python 3: the "python" command, else the "py" launcher
set "PY="
python -c "import sys; sys.exit(sys.version_info[0] != 3)" >nul 2>nul && set "PY=python"
if not defined PY py -3 -c "import sys" >nul 2>nul && set "PY=py -3"
if not defined PY (
  echo Python 3 was not found, so the local server cannot start.
  echo Install it from https://www.python.org/downloads/ , or simply double-click index.html instead.
  pause
  exit /b 1
)

rem --- port 8000, or the next free one if another program already uses it
set /a PORT=8000
:findport
%PY% -c "import socket, sys; sys.exit(socket.socket().connect_ex(('127.0.0.1', %PORT%)) == 0)" >nul 2>nul
if errorlevel 1 (
  if %PORT% geq 8010 (
    echo Ports 8000 to 8010 are all in use, so the local server cannot start.
    pause
    exit /b 1
  )
  set /a PORT+=1
  goto findport
)
set "URL=http://127.0.0.1:%PORT%/"

rem --- open the browser only after the server has answered (asked again and again, for up to 30 s)
start "" /b powershell -NoProfile -ExecutionPolicy Bypass -Command "$ProgressPreference='SilentlyContinue'; $end = (Get-Date).AddSeconds(30); while ((Get-Date) -lt $end) { try { $null = Invoke-WebRequest -UseBasicParsing -TimeoutSec 2 '%URL%'; Start-Process '%URL%'; exit } catch { Start-Sleep -Milliseconds 200 } }"

echo Serving the site at %URL%
echo Your browser opens it as soon as the server is ready. Close this window to stop the server.
%PY% -m http.server %PORT% --bind 127.0.0.1
pause
