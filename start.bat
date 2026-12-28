@echo off
cd /d "%~dp0"
if not exist .env (
 echo Copy .env.example to .env and configure PostgreSQL before starting.
 pause
 exit /b 1
)
if not exist node_modules (
 call npm install
 if errorlevel 1 exit /b 1
)
call npm run db:deploy
if errorlevel 1 exit /b 1
start "" "http://127.0.0.1:3000"
call npm run dev
