@echo off
setlocal
cd /d "%~dp0"
if not exist ".venv\Scripts\python.exe" (
  echo First run: creating the environment...
  py -3.11 -m venv .venv || python -m venv .venv || goto :fail
)
".venv\Scripts\python.exe" -c "import cv2, mediapipe, fastapi, uvicorn" 2>nul
if errorlevel 1 (
  echo Installing libraries, this takes a few minutes...
  ".venv\Scripts\python.exe" -m pip install -r requirements.txt || goto :fail
)
".venv\Scripts\python.exe" run.py %*
if errorlevel 1 goto :fail
exit /b 0
:fail
echo.
echo Handplay could not start. See the message above.
pause
exit /b 1
