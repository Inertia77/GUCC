@echo off
setlocal EnableExtensions
powershell.exe -NoLogo -NoProfile -ExecutionPolicy Bypass -File "%~dp0nexus-launcher.ps1" %*
exit /b %ERRORLEVEL%
