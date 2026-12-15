@echo off
setlocal EnableExtensions DisableDelayedExpansion
pushd "%~dp0" || exit /b 1
set "CLO_PROJECT=unxfaeqjskzzmhyrekqx"
set "CLO_CLI=npx.cmd --yes supabase@3.6.0"
set "CLO_STATUS=%TEMP%\venia-clo-status-%RANDOM%-%RANDOM%.txt"
where.exe /q npx.cmd
if errorlevel 1 (
  echo Node.js 22 or later is required to run the official Supabase CLI.
  echo Install it from https://nodejs.org/ and run this file again.
  goto failed
)
echo This setup adds CLO Connect to the existing VENIA Supabase project.
echo It applies the CLO migration if needed and deploys only the clo-connect function.
echo.
choice /C YN /N /M "Continue with Supabase sign-in? [Y/N] "
if errorlevel 2 goto stopped

call %CLO_CLI% login
if errorlevel 1 goto failed
call %CLO_CLI% db query --remote=%CLO_PROJECT% --read-only --file "check-clo-connect.sql" --output json > "%CLO_STATUS%"
if errorlevel 1 goto failed
findstr /C:"clo_active" "%CLO_STATUS%" >nul
if not errorlevel 1 goto deploy
findstr /C:"clo_absent" "%CLO_STATUS%" >nul
if errorlevel 1 (
  echo CLO Connect storage, functions, or entitlement need review in this project.
  goto failed
)
call %CLO_CLI% db query --remote=%CLO_PROJECT% --yes --file "install-clo-connect.sql"
if errorlevel 1 goto failed
call %CLO_CLI% db query --remote=%CLO_PROJECT% --read-only --file "check-clo-connect.sql" --output json > "%CLO_STATUS%"
if errorlevel 1 goto failed
findstr /C:"clo_active" "%CLO_STATUS%" >nul
if errorlevel 1 goto failed

:deploy
call "%~dp0Enable CLO test uploads.cmd" /quiet
if errorlevel 1 goto failed
call %CLO_CLI% functions deploy clo-connect --project-ref %CLO_PROJECT% --use-api --no-verify-jwt --yes
if errorlevel 1 goto failed
echo.
echo Setup succeeded. In CLO run coreos_clo_connect.py from this folder.
echo Approve the private test upload in the VENIA OS Deploy Preview.
del /q "%CLO_STATUS%" >nul 2>nul
popd
pause
exit /b 0

:failed
echo.
echo Setup stopped. Keep the message above so the failure can be diagnosed.
del /q "%CLO_STATUS%" >nul 2>nul
popd
pause
exit /b 1

:stopped
popd
exit /b 0
