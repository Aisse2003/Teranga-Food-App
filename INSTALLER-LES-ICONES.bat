@echo off
title Teranga Food
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0server\icones.ps1"
if errorlevel 1 (
  echo Les icones n ont pas pu etre creees. Envoyez une capture de cette fenetre.
) else (
  echo Les quatre icones Teranga Food sont sur votre Bureau et dans le menu Demarrer.
  echo Ne deplacez pas ce dossier. Si vous le deplacez, relancez ce fichier.
)
pause
