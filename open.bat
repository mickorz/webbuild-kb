@echo off
rem Offline replay launcher (portless edition).
rem ASCII only + CRLF required: cmd.exe parses .bat as ANSI, LF endings break parsing.
rem Usage: open.bat [site|preview]   (site = folder under workspace, default: bishuxiezuo)
rem   site    : serves https://<site>.localhost via portless, then opens that URL
rem   preview : serves the cross-site preview page at http://127.0.0.1:8900
rem One-time setup: npm install -g portless

setlocal
set SITE=%~1
if "%SITE%"=="" set SITE=bishuxiezuo

rem ---- preview page: list every cloned site with its portless link ----
if /i "%SITE%"=="preview" (
    netstat -ano | findstr ":8900 " | findstr "LISTENING" >nul
    if errorlevel 1 (
        echo Starting preview page on http://127.0.0.1:8900 ...
        start "webbuild-preview" /min cmd /c "node "%~dp0preview\serve.mjs" > "%~dp0preview\serve.log" 2>&1"
        ping -n 3 127.0.0.1 >nul
    ) else (
        echo Preview already running.
    )
    start "" "http://127.0.0.1:8900/"
    echo Opened http://127.0.0.1:8900/
    endlocal
    exit /b 0
)

if not exist "%~dp0workspace\%SITE%\" (
    echo Site folder not found: workspace\%SITE%
    echo Usage: open.bat [site^|preview]
    exit /b 1
)

rem Find a folder with serve.mjs: check the site folder itself first, then its subfolders.
set ARCHIVE=
if exist "%~dp0workspace\%SITE%\serve.mjs" set ARCHIVE=%~dp0workspace\%SITE%
if "%ARCHIVE%"=="" for /d %%D in ("%~dp0workspace\%SITE%\*") do if exist "%%D\serve.mjs" set ARCHIVE=%%D
if "%ARCHIVE%"=="" (
    echo No serve.mjs found under workspace\%SITE% - nothing to serve.
    echo If the clone lives elsewhere, start it manually: portless %SITE% node serve.mjs
    exit /b 1
)

pushd "%ARCHIVE%"
portless list 2>nul | findstr /c:"%SITE%" >nul
if errorlevel 1 (
    echo Starting https://%SITE%.localhost via portless...
    start "portless-%SITE%" /min cmd /c "portless %SITE% node serve.mjs > ..\portless-serve.log 2>&1"
    ping -n 5 127.0.0.1 >nul
) else (
    echo Replay server already running.
)
popd

start "" "https://%SITE%.localhost/"
echo Opened https://%SITE%.localhost/
endlocal
