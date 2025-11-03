@echo off
setlocal
set PYTHON_URL=https://www.python.org/ftp/python/3.12.2/python-3.12.2-amd64.exe
set PYTHON_INSTALLER=python_installer.exe

:: Show start message
powershell -Command "Add-Type -AssemblyName PresentationFramework; [System.Windows.MessageBox]::Show('Starting Tool Installation...','Installer')"

:: Check if python is installed
where python >nul 2>nul
if %errorlevel% NEQ 0 (
    echo Python not found. Downloading Python...
    powershell -Command "Add-Type -AssemblyName PresentationFramework; [System.Windows.MessageBox]::Show('Python not found. Downloading and installing it...','Installer')"

    :: Download Python installer
    powershell -Command "Invoke-WebRequest -Uri '%PYTHON_URL%' -OutFile '%PYTHON_INSTALLER%'"

    :: Install Python silently
    start /wait "" %PYTHON_INSTALLER% /quiet InstallAllUsers=1 PrependPath=1 Include_test=0

    :: Confirm install
    where python >nul 2>nul
    if %errorlevel% NEQ 0 (
        powershell -Command "Add-Type -AssemblyName PresentationFramework; [System.Windows.MessageBox]::Show('Python installation failed.','Error')"
        exit /b 1
    )
)

:: Upgrade pip
python -m ensurepip --upgrade
python -m pip install --upgrade pip

:: Install packages
powershell -Command "Add-Type -AssemblyName PresentationFramework; [System.Windows.MessageBox]::Show('Installing required Python packages...','Installer')"

python -m pip install flask flask_core google-generativeai

:: (Optional: if "flasks" is valid for you)
REM python -m pip install flasks

:: Success message
powershell -Command "Add-Type -AssemblyName PresentationFramework; [System.Windows.MessageBox]::Show('Installation completed successfully!','Done')"

:: Clean up
del %PYTHON_INSTALLER% >nul 2>nul

endlocal
exit /b 0
