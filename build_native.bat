@echo off
setlocal
cd /d "%~dp0"
if not exist build mkdir build

where g++ >nul 2>nul
if errorlevel 1 (
  echo Compilador g++ nao encontrado. Instale MinGW-w64 e adicione-o ao PATH.
  exit /b 127
)

g++ -std=c++20 -O3 -Wall -Wextra -shared native\vsys_core.cpp -o build\vsys_core.dll -lpsapi
if errorlevel 1 exit /b %errorlevel%
echo Biblioteca nativa criada: %CD%\build\vsys_core.dll
endlocal
