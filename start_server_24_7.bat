@echo off
chcp 65001 >nul
title 6-Л «Майбутні зірочки» — Сервер 24/7

echo ==========================================================
echo   ⭐ 6-Л «МАЙБУТНІ ЗІРОЧКИ» — СЕРВЕР КАЛЕНДАРЯ 24/7 ⭐
echo ==========================================================
echo.
echo Сервер працює у безперервному режимі (авто-перезапуск при збоях).
echo Вебсайт доступний за адресою:
echo   -> http://localhost:8080
echo.

where node >nul 2>nul
if %ERRORLEVEL% neq 0 (
    echo [ПОМИЛКА] Node.js не знайдено в системі!
    echo Встановіть Node.js з https://nodejs.org
    pause
    exit /b 1
)

:loop
echo [%date% %time%] Запуск сервера...
node server.js
echo.
echo [УВАГА] Сервер завершив роботу або був перезавантажений.
echo Перезапуск через 3 секунди...
timeout /t 3 >nul
goto loop
