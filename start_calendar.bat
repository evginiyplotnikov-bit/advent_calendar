@echo off
chcp 65001 >nul
title Новорічний Адвент-Календар 2026

echo ====================================================
echo   🎄 НОВОРІЧНИЙ 3D АДВЕНТ-КАЛЕНДАР ДЛЯ КЛАСУ 2026 🎄
echo ====================================================
echo.
echo Запуск локального веб-сервера...
echo.

where python >nul 2>nul
if %ERRORLEVEL% equ 0 (
    echo [OK] Знайдено Python. Запускаємо сервер на http://localhost:8080...
    start http://localhost:8080
    python -m http.server 8080
) else (
    echo [Увага] Python не знайдено, відкриваємо файл напряму в браузері...
    start index.html
)

pause
