@echo off
title Shadow Solutions - CCTV Management System
set PATH=C:\Program Files\nodejs;%PATH%
echo Starting Shadow Solutions Server on http://localhost:3001 ...
start "" http://localhost:3001
node server/index.js
pause
