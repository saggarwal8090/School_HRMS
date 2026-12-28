@echo off
cd /d "%~dp0"
if not exist .env copy .env.example .env
echo Edit .env with your database connection strings, then run start.bat.
call npm install
pause
