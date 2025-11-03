const { app, BrowserWindow, Menu, dialog, shell } = require('electron');
const path = require('path');
const { spawn } = require('child_process');
const fs = require('fs');

let pythonBackend;
let mainWindow;
let flaskReady = false;
let pythonStartupAttemptedThisSession = false; // Tracks if we've shown a startup error dialog this app session

// --- Get Python Script/Executable Path ---
const getPythonExecutableAndScript = () => {
  let scriptPathToRun;
  let pythonExecutableToUse;
  let spawnArgs = [];

 if (app.isPackaged) {
  const PY_MODULE_NAME = 'app'; // Should match --name in PyInstaller
  const baseResourcePath = path.join(process.resourcesPath, 'py_dist', PY_MODULE_NAME);
  // process.resourcesPath points to the 'resources' folder in the packaged app
  // 'py_dist/app' is where we told electron-builder to copy the PyInstaller output
  pythonExecutableToUse = path.join(baseResourcePath, PY_MODULE_NAME + (process.platform === 'win32' ? '.exe' : ''));
  console.log(`PACKAGED APP: Python executable path: ${pythonExecutableToUse}`);
  // spawnArgs remains empty as we run the executable directly
  } else {
    scriptPathToRun = path.join(__dirname, 'app.py');
    pythonExecutableToUse = process.platform === 'win32'
      ? path.join(__dirname, 'venv', 'Scripts', 'python.exe')
      : path.join(__dirname, 'venv', 'bin', 'python');
    spawnArgs = [scriptPathToRun];
    console.log(`DEVELOPMENT: Python executable: ${pythonExecutableToUse}`);
    console.log(`DEVELOPMENT: Python script to run: ${scriptPathToRun}`);

    if (!fs.existsSync(pythonExecutableToUse)) {
      console.error(`Python executable not found at: ${pythonExecutableToUse}`);
      if (!pythonStartupAttemptedThisSession) {
        dialog.showErrorBox('Python Setup Error', `Python executable not found: ${pythonExecutableToUse}\nEnsure 'venv' is correctly set up.`);
      }
      return null;
    }
    if (!fs.existsSync(scriptPathToRun)) {
      console.error(`Python script (app.py) not found at: ${scriptPathToRun}`);
      if (!pythonStartupAttemptedThisSession) {
        dialog.showErrorBox('Python Script Error', `app.py not found: ${scriptPathToRun}`);
      }
      return null;
    }
  }
  return { executable: pythonExecutableToUse, args: spawnArgs };
};

// --- Create Main Window ---
function createWindow() {
  if (mainWindow) {
    mainWindow.focus();
    return;
  }
  console.log("Creating main window...");
  mainWindow = new BrowserWindow({
    width: 1100,
    height: 750,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
    },
    icon: path.join(__dirname, 'build', 'icon.ico')
  });

  mainWindow.webContents.on('did-fail-load', (event, errorCode, errorDescription, validatedURL) => {
    console.error(`EVENT: did-fail-load - URL: ${validatedURL}, Code: ${errorCode}, Desc: ${errorDescription}`);
    if (errorCode === -3 || errorCode === -2) return;
    if (validatedURL.startsWith('http://127.0.0.1:5000')) {
      dialog.showErrorBox('Flask Connection Error',
        `Could not load page from Flask server: ${validatedURL}.\n\nDetails: ${errorDescription} (Code: ${errorCode})\n\nCheck terminal for Python errors.`);
    }
  });

  if (flaskReady) {
    console.log(" createWindow: Flask IS ready, loading URL: http://127.0.0.1:5000");
    mainWindow.loadURL('http://127.0.0.1:5000');
  } else {
    console.log(" createWindow: Flask NOT ready. Window will wait for signal or load blank/loading page.");
    // mainWindow.loadFile(path.join(__dirname, 'loading.html')); // Optional
  }

  // --- MODIFICATION: Only open DevTools if not packaged ---
  if (!app.isPackaged) {
    console.log("Development mode: Opening DevTools.");
    mainWindow.webContents.openDevTools();
  }
  // --- END MODIFICATION ---

  mainWindow.on('closed', () => {
    console.log("Main window closed.");
    mainWindow = null;
  });
}

// --- Set Application Menu ---
function setAppMenu() {
    // ... (menu template remains the same as the previous good version)
    const template = [
        { label: 'File', submenu: [{ role: 'quit' }] },
        { label: 'Edit', submenu: [
            { role: 'undo' }, { role: 'redo' }, { type: 'separator' },
            { role: 'cut' }, { role: 'copy' }, { role: 'paste' },
            { role: 'selectAll' }
        ]},
        { label: 'View', submenu: [
            { role: 'reload' }, { role: 'forceReload' },
            ...(!app.isPackaged ? [{ role: 'toggleDevTools' }] : []), // Conditional DevTools
            { type: 'separator' },
            { role: 'resetZoom' }, { role: 'zoomIn' }, { role: 'zoomOut' },
            { type: 'separator' }, { role: 'togglefullscreen' }
        ]},
        { role: 'window', submenu: [{ role: 'minimize' }, { role: 'close' }] },
        { role: 'help', submenu: [{
            label: 'Learn More (Electron)',
            click: async () => { await shell.openExternal('https://electronjs.org'); }
        }]}
      ];
      if (process.platform === 'darwin') {
        template.unshift({ label: app.name, submenu: [
            { role: 'about' }, { type: 'separator' }, { role: 'services' },
            { type: 'separator' }, { role: 'hide' }, { role: 'hideOthers' },
            { role: 'unhide' }, { type: 'separator' }, { role: 'quit' }
        ]});
        template[3].submenu = [ 
            { role: 'close' }, { role: 'minimize' }, { role: 'zoom' },
            { type: 'separator' }, { role: 'front' }
        ];
      }
      Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

// --- Start Python Backend ---
function startPythonBackend() {
  if (pythonBackend && !pythonBackend.killed) {
    console.log("Python backend process already exists or is starting.");
    return;
  }
  console.log("Attempting to start Python backend...");
  pythonStartupAttemptedThisSession = false; // Reset for this attempt
  flaskReady = false; // Ensure flaskReady is false before starting

  const pythonInfo = getPythonExecutableAndScript();
  if (!pythonInfo) {
    console.error("Python executable/script info invalid. Backend not started.");
    pythonStartupAttemptedThisSession = true; // Mark that a failed attempt was made
    return;
  }

  try {
    pythonBackend = spawn(pythonInfo.executable, pythonInfo.args, {
        cwd: __dirname,
        windowsHide: true
    });
    console.log(`Python process spawned with PID: ${pythonBackend.pid}`);
  } catch (spawnError) {
      console.error('CRITICAL ERROR trying to spawn Python:', spawnError);
      if (!pythonStartupAttemptedThisSession) {
        dialog.showErrorBox('Backend Spawn Error', `Failed to spawn Python: ${spawnError.message}\nExe: ${pythonInfo.executable}`);
      }
      pythonStartupAttemptedThisSession = true;
      pythonBackend = null;
      return;
  }

  pythonBackend.stdout.on('data', (data) => {
    const output = data.toString().trim();
    if (!output) return;
    console.log(`PYTHON STDOUT: ${output}`);
    if (!flaskReady && (output.includes('Running on http://127.0.0.1:5000') ||
        (output.includes('Debugger is active!') && output.includes('Debugger PIN')))) {
      console.log('Flask backend ready signal via STDOUT. Setting flaskReady = true.');
      flaskReady = true;
      pythonStartupAttemptedThisSession = true; // Successful startup attempt
      if (mainWindow && !mainWindow.isDestroyed()) {
        console.log('Loading Flask URL into main window (triggered by stdout).');
        mainWindow.loadURL('http://127.0.0.1:5000');
      } else if (!mainWindow) {
        console.log('Flask ready (stdout), main window not found, creating it.');
        createWindow();
      }
    }
  });

  pythonBackend.stderr.on('data', (data) => {
    const errorOutput = data.toString().trim();
    if (!errorOutput) return;
    console.error(`PYTHON STDERR: ${errorOutput}`);

    const isNormalFlaskDevMessage =
        errorOutput.includes("WARNING: This is a development server") ||
        errorOutput.includes("* Restarting with stat") ||
        errorOutput.includes("* Debugger is active!") ||
        errorOutput.includes("* Debugger PIN:") ||
        errorOutput.includes("* Running on http://127.0.0.1:5000");

    if (!flaskReady && isNormalFlaskDevMessage && errorOutput.includes("Running on http://127.0.0.1:5000")) {
        console.log('Flask backend ready signal via STDERR ("Running on..."). Setting flaskReady = true.');
        flaskReady = true;
        pythonStartupAttemptedThisSession = true; // Successful startup attempt
        if (mainWindow && !mainWindow.isDestroyed()) {
            console.log('Loading Flask URL into main window (triggered by stderr).');
            mainWindow.loadURL('http://127.0.0.1:5000');
        } else if (!mainWindow) {
            console.log('Flask ready (stderr), main window not found, creating it.');
            createWindow();
        }
        return;
    }

    // Show dialog only if it's not a known benign message AND flask isn't ready yet
    // AND we haven't already shown a startup error dialog this session.
    if (!flaskReady && !isNormalFlaskDevMessage && !pythonStartupAttemptedThisSession) {
      dialog.showErrorBox('Python Backend Startup Issue',
        'The Python backend reported an issue during startup. Check the terminal/console for details.',
        errorOutput.substring(0, 600) + (errorOutput.length > 600 ? '...' : '')
      );
      pythonStartupAttemptedThisSession = true; // Mark that we've shown the dialog
    } else if (flaskReady && !isNormalFlaskDevMessage) {
        // If Flask was ready and then sends a real error, log it. Could show a non-modal notification.
        console.warn("Python backend sent to stderr after being ready (runtime issue):", errorOutput);
    }
  });

  pythonBackend.on('error', (err) => {
    console.error('EVENT: pythonBackend "error" (spawn or immediate crash):', err);
    if (!pythonStartupAttemptedThisSession) {
        dialog.showErrorBox('Backend Process Error', `Python backend critical error: ${err.message}\nExe: ${pythonInfo.executable}`);
    }
    pythonStartupAttemptedThisSession = true;
    pythonBackend = null;
    flaskReady = false;
  });

  pythonBackend.on('close', (code, signal) => {
    console.log(`EVENT: pythonBackend "close" - Code: ${code}, Signal: ${signal}`);
    const wasFlaskReady = flaskReady;
    flaskReady = false;

    if (code !== 0 && code !== null && signal !== 'SIGTERM' && signal !== 'SIGINT') {
      if (!pythonStartupAttemptedThisSession || (pythonStartupAttemptedThisSession && wasFlaskReady) ) {
        // Show error if we haven't shown a startup error OR if it was ready and then crashed
        const title = wasFlaskReady ? 'Python Backend Crashed' : 'Python Backend Failed to Start';
        dialog.showErrorBox(title, `Python backend exited unexpectedly.\nCode: ${code}, Signal: ${signal}\nCheck terminal for errors.`);
      }
    }
    pythonStartupAttemptedThisSession = true; // After close, counts as an attempt
    pythonBackend = null;
  });
}

// --- Electron App Lifecycle Events ---
app.whenReady().then(() => {
  console.log('Electron App "ready" event.');
  setAppMenu();
  startPythonBackend();
  createWindow(); // Create window immediately; it will load once Flask is ready

  app.on('activate', () => {
    console.log('Electron App "activate" event.');
    if (BrowserWindow.getAllWindows().length === 0) {
      console.log('Activate: No windows open.');
      if (!pythonBackend || pythonBackend.killed) {
          console.log('Backend not running. Restarting backend & creating window.');
          startPythonBackend();
      }
      createWindow();
    } else if (mainWindow) {
        if (mainWindow.isMinimized()) mainWindow.restore();
        mainWindow.focus();
    }
  });
});

app.on('window-all-closed', () => {
  console.log('Electron App "window-all-closed" event.');
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('will-quit', async (event) => {
  console.log('Electron App "will-quit" event.');
  if (pythonBackend && !pythonBackend.killed) {
    console.log('Preventing immediate quit to terminate Python backend...');
    event.preventDefault();

    const killPromise = new Promise((resolve) => {
        const pid = pythonBackend.pid;
        pythonBackend.on('exit', (code, signal) => {
            console.log(`Python backend (PID: ${pid}) confirmed exit. Code: ${code}, Signal: ${signal}`);
            clearTimeout(killTimeout); // Clear the force kill timeout
            resolve();
        });

        console.log(`Attempting graceful kill (SIGINT) for Python backend (PID: ${pid})...`);
        const killedGracefully = pythonBackend.kill('SIGINT');
        if (!killedGracefully) { // If kill returns false, process might already be gone
            console.log(`SIGINT to PID ${pid} returned false (process likely already exited or unkillable).`);
            resolve(); // Resolve immediately
            return;
        }

        const killTimeout = setTimeout(() => {
            if (pythonBackend && !pythonBackend.killed) {
                console.log(`Graceful shutdown (SIGINT) for PID ${pid} timed out. Forcing SIGKILL.`);
                pythonBackend.kill('SIGKILL');
            }
            resolve();
        }, 3000); // 3 seconds for graceful shutdown
    });

    await killPromise;
    console.log("Python backend termination process complete.");
    pythonBackend = null;
    app.quit(); // Now actually quit
  } else {
    console.log("Python backend not running or already killed. Quitting directly.");
  }
});

process.on('unhandledRejection', (reason, promise) => {
  console.error('Unhandled Rejection at:', promise, 'reason:', reason);
  dialog.showErrorBox('Unhandled Promise Rejection', `An unhandled promise rejection occurred: ${reason}`);
});

process.on('uncaughtException', (error) => {
  console.error('Uncaught Exception:', error);
  dialog.showErrorBox('Uncaught Application Exception', `A critical error occurred: ${error.message}\nThe application may need to close.`);
  // Consider logging error to file before exiting
  // process.exit(1); // Could be too abrupt, app.quit() might be better if backend is still running
});