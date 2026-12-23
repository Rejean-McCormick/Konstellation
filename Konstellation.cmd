@echo off
setlocal
title Konstellation - Federation actuelle
pwsh.exe -NoProfile -File "%~dp0scripts\DEMARRER-LECTURE-LOCALE.ps1" -FullOnly
if errorlevel 1 pause