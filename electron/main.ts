import path from 'node:path';
import { app, BrowserWindow, ipcMain, Menu, screen } from 'electron';
import { loadStateSafe, saveStateAtomic } from './storage';
import { loadWindowState, MIN_HEIGHT, MIN_WIDTH, trackWindowState } from './windowState';

let mainWindow: BrowserWindow | null = null;
const isDev = !app.isPackaged;

function createWindow(): void {
  const userDataDir = app.getPath('userData');
  const workAreas = screen.getAllDisplays().map((d) => d.workArea);
  const savedState = loadWindowState(userDataDir, workAreas);

  mainWindow = new BrowserWindow({
    width: savedState.width,
    height: savedState.height,
    ...(savedState.x !== undefined && savedState.y !== undefined
      ? { x: savedState.x, y: savedState.y }
      : {}),
    minWidth: MIN_WIDTH,
    minHeight: MIN_HEIGHT,
    backgroundColor: '#0f5a27',
    title: 'Carta Blanca (por Coalbert)',
    icon: isDev ? path.join(__dirname, '../public/icon.png') : path.join(__dirname, '../dist/icon.png'),
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });

  if (savedState.isFullScreen) {
    mainWindow.setFullScreen(true);
  } else if (savedState.isMaximized) {
    mainWindow.maximize();
  }

  trackWindowState(mainWindow, userDataDir, savedState);

  if (process.platform === 'darwin') {
    const template: Electron.MenuItemConstructorOptions[] = [
      {
        label: 'Carta Blanca (por Coalbert)',
        submenu: [
          { role: 'about', label: 'Acerca de Carta Blanca' },
          { type: 'separator' },
          { role: 'hide', label: 'Ocultar' },
          { role: 'hideOthers', label: 'Ocultar otros' },
          { role: 'unhide', label: 'Mostrar todo' },
          { type: 'separator' },
          { role: 'quit', label: 'Salir' }
        ]
      },
      {
        label: 'Edición',
        submenu: [
          { role: 'copy', label: 'Copiar' },
          { role: 'paste', label: 'Pegar' },
          { role: 'selectAll', label: 'Seleccionar todo' }
        ]
      }
    ];
    Menu.setApplicationMenu(Menu.buildFromTemplate(template));
  } else {
    Menu.setApplicationMenu(null);
  }

  if (isDev) {
    void mainWindow.loadURL('http://localhost:5173');
  } else {
    void mainWindow.loadFile(path.join(__dirname, '../dist/index.html'));
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

const gotTheLock = app.requestSingleInstanceLock();

if (!gotTheLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) {
        mainWindow.restore();
      }
      mainWindow.focus();
    } else if (app.isReady()) {
      createWindow();
    }
  });

  app.whenReady().then(() => {
    ipcMain.handle('storage:load', () => loadStateSafe());
    ipcMain.handle('storage:save', (_event, data: unknown) => saveStateAtomic(data));
    ipcMain.handle('app:quit', () => {
      app.quit();
    });

    createWindow();

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        createWindow();
      }
    });
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
      app.quit();
    }
  });
}
