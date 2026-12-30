@echo off
title Teranga Food
cd /d "%~dp0server"
where node >nul 2>nul || (echo Installez Node.js depuis https://nodejs.org puis relancez ce fichier. & pause & exit /b 1)
powershell -NoProfile -Command "try { $c = New-Object Net.Sockets.TcpClient('127.0.0.1', 4000); $c.Close(); exit 1 } catch { exit 0 }"
if errorlevel 1 (
  echo Teranga Food tourne deja dans une autre fenetre noire.
  echo Fermez cette autre fenetre, puis relancez DEMARRER.
  pause
  exit /b 1
)
if not exist node_modules\@fastify\static (
  echo Premiere installation. Gardez Internet et patientez une a deux minutes...
  call npm install
)
if not exist node_modules\@fastify\static (
  echo L installation a echoue. Verifiez Internet, puis relancez DEMARRER.
  pause
  exit /b 1
)
if not "%~1"=="serveur" start "" /min powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0server\ouvrir.ps1"
echo.
if not "%~1"=="serveur" echo Les quatre applications s ouvriront toutes seules, chacune dans sa fenetre.
echo Gardez cette fenetre ouverte pendant que vous utilisez Teranga Food. Vous pouvez la reduire.
echo.
call npm run dev
pause
