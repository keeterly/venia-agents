@echo off
setlocal EnableExtensions DisableDelayedExpansion
pushd "%~dp0" || exit /b 1
set "CLO_PROJECT=unxfaeqjskzzmhyrekqx"
set "CLO_CLI=npx.cmd --yes supabase@3.6.0"
if /I "%~1"=="/quiet" goto apply
echo Enable private CLO test uploads in VENIA.
echo Test uploads will be stored separately from Product styles.
choice /C YN /N /M "Apply the test upload update? [Y/N] "
if errorlevel 2 (
  popd
  exit /b 1
)

:apply
call %CLO_CLI% db query --remote=%CLO_PROJECT% --yes --file "enable-test-uploads.sql"
if errorlevel 1 (
  echo Update stopped. Keep the message above so the failure can be diagnosed.
  popd
  if /I not "%~1"=="/quiet" pause
  exit /b 1
)
echo Test uploads enabled. Refresh the CLO Connect preview.
popd
if /I not "%~1"=="/quiet" pause
exit /b 0
