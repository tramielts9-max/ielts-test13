@echo off
chcp 65001 >nul
cd /d "%~dp0"

:MENU
cls
echo ==========================================
echo      CHON REPO DE DAY CODE LEN GITHUB
echo ==========================================
echo   [1] Day len ielts-test13
echo   [2] Day len ielts-test14
echo   [0] Thoat
echo ==========================================
choice /c 120 /n /m "Bam phim chon (1, 2 hoac 0): "

if errorlevel 3 goto EXIT
if errorlevel 2 set "REPO=ielts-test14" & goto DEPLOY
if errorlevel 1 set "REPO=ielts-test13" & goto DEPLOY

:DEPLOY
echo.
echo ------------------------------------------
echo Dang dong bo code len GitHub %REPO%...
echo ------------------------------------------
git remote set-url origin https://github.com/tramielts9-max/%REPO%.git
git add .
git commit -m "Auto update to %REPO% (%date% %time%)"
git push -u origin main --force

echo.
echo ==========================================
echo HOAN TAT! Da cap nhat len %REPO%.
echo ==========================================
pause >nul
goto EXIT

:EXIT
exit