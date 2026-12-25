@echo off
cd /d "%~dp0"
if not exist ".venv\Scripts\python.exe" (
  echo Run packet-log\setup_replay.bat first.
  pause
  exit /b 1
)
".venv\Scripts\python.exe" packet-log\gruntz_toolbox.py
pause
