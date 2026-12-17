@echo off
title AgroNavis Local Launcher
echo Starting AgroNavis FastAPI Backend (port 8000)...
start "AgroNavis Backend (FastAPI)" cmd /k "cd /d c:\Users\Mala\agronavis\backend && .venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000"

echo Starting AgroNavis Next.js Frontend (port 3000)...
start "AgroNavis Frontend (Next.js)" cmd /k "cd /d c:\Users\Mala\agronavis\frontend && npm.cmd run start -- -p 3000"

echo Waiting for servers to initialize...
timeout /t 4 /nobreak >nul
echo Opening http://localhost:3000 ...
start "" http://localhost:3000
echo.
echo Both servers are running in separate windows. Close those windows to stop them.
