@echo off
title OSAINT
cd /d "%~dp0"
node osaint.js %*
if errorlevel 1 pause
