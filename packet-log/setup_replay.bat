@echo off
cd /d "%~dp0\.."
py -3 packet-log\setup_replay.py
if errorlevel 1 pause
