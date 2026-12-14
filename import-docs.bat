@echo off
chcp 65001 >nul
cd /d "%~dp0"
python "tools\import_docs.py"
echo.
pause
