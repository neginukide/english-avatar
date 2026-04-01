@echo off
echo ================================
echo   Kai-sensei English Conversation
echo ================================
echo.

cd /d "%~dp0"

:: Create venv if not exists
if not exist venv (
    echo Creating virtual environment...
    python -m venv venv
)

:: Activate and install
call venv\Scripts\activate.bat
pip install -r requirements.txt -q

:: Generate icons if needed
if not exist static\icon-192.png (
    echo Generating icons...
    python make_icons.py
)

echo.
echo Starting Kai-sensei on http://localhost:5000
echo Press Ctrl+C to stop
echo.
python app.py
