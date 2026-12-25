@echo off
cd /d "%~dp0"
if not exist ".venv\Scripts\python.exe" (
  python -m venv .venv || goto fail
)
".venv\Scripts\python.exe" -c "import fastapi,uvicorn,httpx,python_multipart" 2>nul || (
  ".venv\Scripts\python.exe" -m pip install -r requirements.txt || goto fail
)
".venv\Scripts\python.exe" launcher.py
if errorlevel 1 goto fail
exit /b
:fail
echo Please install Python 3.11 or newer and check the output above.
pause
