@echo off
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0Run-JSS-Workplace.ps1"
if errorlevel 1 pause

