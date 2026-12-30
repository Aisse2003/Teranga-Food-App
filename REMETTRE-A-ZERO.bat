@echo off
cd /d "%~dp0server"
echo Cette action efface les commandes et les comptes crees pendant vos essais.
echo Fermez d abord la fenetre Teranga Food.
pause
if exist donnees-v3 rmdir /s /q donnees-v3
echo Demonstration remise a zero. Double-cliquez sur DEMARRER.
pause
