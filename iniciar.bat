@echo off
cd /d "%~dp0"
set PHP=C:\xampp\php\php.exe
if not exist "%PHP%" set PHP=php
start "" http://localhost:8321/
echo Meu Hit rodando em http://localhost:8321
echo Deixe esta janela aberta enquanto usa. Feche para encerrar.
"%PHP%" -d extension=curl -d extension=mbstring -S localhost:8321
pause
