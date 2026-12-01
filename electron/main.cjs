const { app, BrowserWindow, shell, ipcMain } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { spawn } = require('child_process');

const activeAgyProcesses = new Map();

function resolveAgyBinary() {
  const candidates = [
    path.join(os.homedir(), '.local', 'bin', 'agy'),
    '/usr/local/bin/agy',
    '/usr/bin/agy',
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) return candidate;
  }
  return 'agy';
}

app.setName('Folio');

function createWindow() {
  const mainWindow = new BrowserWindow({
    title: 'Folio',
    icon: path.join(__dirname, '..', 'folio-reader.png'),
    width: 1400,
    height: 900,
    minWidth: 940,
    minHeight: 620,
    backgroundColor: '#F5F5F7',
    frame: false,
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      nodeIntegration: false,
      contextIsolation: true,
    },
  });

  mainWindow.setMenuBarVisibility(false);

  const distIndex = path.join(__dirname, '..', 'dist', 'index.html');
  mainWindow.loadFile(distIndex);

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: 'deny' };
  });
}

ipcMain.on('window:minimize', (event) => {
  const win = BrowserWindow.fromWebContents(event.sender);
  if (win) win.minimize();
});

ipcMain.on('window:toggle-maximize', (event) => {
  const win = BrowserWindow.fromWebContents(event.sender);
  if (win) {
    if (win.isMaximized()) {
      win.unmaximize();
    } else {
      win.maximize();
    }
  }
});

ipcMain.on('window:close', (event) => {
  const win = BrowserWindow.fromWebContents(event.sender);
  if (win) win.close();
});

ipcMain.handle('window:capture-rect', async (event, rect) => {
  const win = BrowserWindow.fromWebContents(event.sender);
  if (!win) return null;
  const safeRect = {
    x: Math.max(0, Math.round(rect.x)),
    y: Math.max(0, Math.round(rect.y)),
    width: Math.max(1, Math.round(rect.width)),
    height: Math.max(1, Math.round(rect.height)),
  };
  const image = await win.webContents.capturePage(safeRect);
  return image.toDataURL();
});

ipcMain.handle('file:read', async (event, filePath) => {
  try {
    if (fs.existsSync(filePath)) {
      const buffer = await fs.promises.readFile(filePath);
      return buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength);
    }
  } catch (err) {
    console.error('Failed to read file:', filePath, err);
  }
  return null;
});

ipcMain.on('ai:cancel', (_event, requestId) => {
  const proc = activeAgyProcesses.get(requestId);
  if (proc) {
    try {
      proc.kill('SIGTERM');
    } catch {
      // Ignore kill errors
    }
    activeAgyProcesses.delete(requestId);
  }
});

ipcMain.handle('ai:ask', async (event, payload) => {
  const { requestId, prompt, model } = payload || {};
  const agyBin = resolveAgyBinary();
  const chosenModel = model || 'gemini-4-hydrogen-low';

  return new Promise((resolve) => {
    let fullText = '';
    let stderrText = '';
    let lineBuffer = '';

    const child = spawn(
      agyBin,
      [
        '--disable-slash-commands',
        '--output-format',
        'stream-json',
        '--model',
        chosenModel,
        '-p',
        prompt,
      ],
      {
        cwd: os.tmpdir(),
        env: { ...process.env, NO_COLOR: '1' },
      }
    );

    if (requestId) {
      activeAgyProcesses.set(requestId, child);
    }

    const processLine = (line) => {
      const trimmed = line.trim();
      if (!trimmed.startsWith('{')) return;
      try {
        const parsed = JSON.parse(trimmed);
        if (
          parsed.event === 'step_update' &&
          parsed.step_update?.step_type === 'agent_response' &&
          typeof parsed.step_update?.text_delta === 'string'
        ) {
          const delta = parsed.step_update.text_delta;
          fullText += delta;
          if (!event.sender.isDestroyed()) {
            event.sender.send('ai:stream', { requestId, delta });
          }
        } else if (parsed.event === 'result' && typeof parsed.result?.response === 'string') {
          if (!fullText) {
            fullText = parsed.result.response;
          }
        }
      } catch {
        // Ignore non-JSON lines
      }
    };

    child.stdout.on('data', (chunk) => {
      lineBuffer += chunk.toString('utf8');
      const lines = lineBuffer.split('\n');
      lineBuffer = lines.pop() || '';
      for (const line of lines) {
        processLine(line);
      }
    });

    child.stderr.on('data', (chunk) => {
      stderrText += chunk.toString('utf8');
    });

    child.on('error', (err) => {
      if (requestId) activeAgyProcesses.delete(requestId);
      resolve({ ok: false, error: err.message || 'Failed to launch agy CLI' });
    });

    child.on('close', (code) => {
      if (lineBuffer.trim()) {
        processLine(lineBuffer);
      }
      if (requestId) activeAgyProcesses.delete(requestId);
      if (!event.sender.isDestroyed()) {
        event.sender.send('ai:stream', { requestId, done: true });
      }
      if (code === 0 || fullText.trim().length > 0) {
        resolve({ ok: true, response: fullText.trim() });
      } else {
        resolve({
          ok: false,
          error: stderrText.trim() || `agy exited with code ${code}`,
        });
      }
    });
  });
});

app.whenReady().then(() => {
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
