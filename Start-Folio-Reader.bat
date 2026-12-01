@echo off
title Folio — Ebook, STEM/Finance & Sheet Music Reader
cd /d "%~dp0"
echo Starting Folio Reader...
start "" "http://localhost:5173"
npm.cmd run dev
