@echo off
rem Starts SmartQueue: the backend and the website, each in its own window.
cd /d "%~dp0"
if not exist "backend\application-local.properties" (
  echo Copy backend\application-local.properties.example to backend\application-local.properties
  echo and put your PostgreSQL password in it. Then run this again.
  pause
  exit /b 1
)
start "SmartQueue backend" /d "%~dp0backend" cmd /k mvnw.cmd -Doutdir=target-run spring-boot:run
start "SmartQueue website" /d "%~dp0frontend" cmd /k "npm install && npm run dev -- --open"
