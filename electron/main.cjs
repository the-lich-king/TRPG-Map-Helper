const { app, BrowserWindow, dialog, ipcMain, Menu, protocol } = require('electron');
const fs = require('node:fs');
const path = require('node:path');

const APP_FOLDER_NAME = 'trpg-map-studio';
const STORE_FILENAME = 'maps-store.json';
const DEFAULT_ATLAS_ID = 'atlas_default';

const IMAGE_MIME_TYPES = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.bmp': 'image/bmp',
};

// Register custom image protocol before app ready so Canvas export is never tainted
protocol.registerSchemesAsPrivileged([
  {
    scheme: 'trpg-img',
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true,
    },
  },
]);

function getConfigDir() {
  return path.join(app.getPath('appData'), APP_FOLDER_NAME);
}

function getConfigFilePath() {
  return path.join(getConfigDir(), STORE_FILENAME);
}

function checkImageExists(filePath) {
  if (!filePath || typeof filePath !== 'string') return false;
  try {
    return fs.statSync(filePath).isFile();
  } catch {
    return false;
  }
}

function normalizeStore(raw) {
  const atlases = Array.isArray(raw?.atlases)
    ? raw.atlases
        .filter(
          (a) =>
            a &&
            typeof a.id === 'string' &&
            a.id !== DEFAULT_ATLAS_ID &&
            typeof a.name === 'string',
        )
        .map((a) => ({ id: a.id, name: a.name }))
    : [];

  const validAtlasIds = new Set(atlases.map((a) => a.id));
  validAtlasIds.add(DEFAULT_ATLAS_ID);

  const maps = Array.isArray(raw?.maps)
    ? raw.maps.map((m) => ({
        ...m,
        atlasId:
          typeof m.atlasId === 'string' && validAtlasIds.has(m.atlasId)
            ? m.atlasId
            : DEFAULT_ATLAS_ID,
      }))
    : [];

  return {
    version: 3,
    activeMapId: raw?.activeMapId ?? null,
    atlases,
    maps,
  };
}

function readStoreFromDisk() {
  const filePath = getConfigFilePath();
  let rawStore = {
    version: 3,
    activeMapId: null,
    atlases: [],
    maps: [],
  };

  if (fs.existsSync(filePath)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(filePath, 'utf-8'));
      rawStore = normalizeStore(parsed);
    } catch (err) {
      console.warn('[trpg-map-studio] Failed to parse store file:', err);
    }
  }

  const mapsWithStatus = rawStore.maps.map((m) => ({
    ...m,
    imageExists: checkImageExists(m.imagePath),
  }));

  return {
    configPath: filePath,
    store: {
      version: 3,
      activeMapId: rawStore.activeMapId,
      atlases: rawStore.atlases,
      maps: mapsWithStatus,
    },
  };
}

function writeStoreToDisk(storePayload) {
  const dir = getConfigDir();
  fs.mkdirSync(dir, { recursive: true });
  const filePath = getConfigFilePath();
  const tmpPath = `${filePath}.tmp`;

  const normalized = normalizeStore(storePayload);
  const cleanMaps = normalized.maps.map(
    ({ imageExists: _ignore, ...rest }) => rest,
  );

  const toSave = {
    version: 3,
    activeMapId: normalized.activeMapId,
    atlases: normalized.atlases,
    maps: cleanMaps,
  };

  fs.writeFileSync(tmpPath, JSON.stringify(toSave, null, 2), 'utf-8');
  fs.renameSync(tmpPath, filePath);
  return filePath;
}

let mainWindow = null;

function createMainWindow() {
  const iconPath = path.join(__dirname, '../build/icon.png');

  mainWindow = new BrowserWindow({
    width: 1360,
    height: 860,
    minWidth: 960,
    minHeight: 620,
    title: 'TRPG 动态探索地图',
    backgroundColor: '#171412',
    show: false,
    autoHideMenuBar: true,
    icon: fs.existsSync(iconPath) ? iconPath : undefined,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  Menu.setApplicationMenu(null);

  mainWindow.once('ready-to-show', () => {
    mainWindow.show();
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  const devUrl = process.env.VITE_DEV_SERVER_URL;
  if (devUrl) {
    mainWindow.loadURL(devUrl);
  } else {
    mainWindow.loadFile(path.join(__dirname, '../dist/index.html'));
  }
}

// Single-instance lock
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady().then(() => {
    // Serve local map images cleanly with CORS headers
    protocol.handle('trpg-img', async (request) => {
      try {
        const u = new URL(request.url);
        const imgPath = u.searchParams.get('path') || '';
        if (!imgPath || !checkImageExists(imgPath)) {
          return new Response('Image not found', { status: 404 });
        }
        const ext = path.extname(imgPath).toLowerCase();
        const mime = IMAGE_MIME_TYPES[ext];
        if (!mime) {
          return new Response('Unsupported image type', { status: 400 });
        }
        const data = await fs.promises.readFile(imgPath);
        return new Response(data, {
          status: 200,
          headers: {
            'Content-Type': mime,
            'Cache-Control': 'no-store',
            'Access-Control-Allow-Origin': '*',
          },
        });
      } catch (err) {
        return new Response(String(err), { status: 500 });
      }
    });

    // IPC handlers matching StorageAdapter
    ipcMain.handle('trpg:load-store', () => readStoreFromDisk());

    ipcMain.handle('trpg:save-store', (_event, storePayload) => {
      const savedPath = writeStoreToDisk(storePayload);
      return { ok: true, configPath: savedPath };
    });

    ipcMain.handle('trpg:validate-paths', (_event, paths) => {
      const list = Array.isArray(paths) ? paths : [];
      const results = {};
      for (const p of list) {
        if (typeof p === 'string') {
          results[p] = checkImageExists(p);
        }
      }
      return results;
    });

    ipcMain.handle('trpg:pick-image', async (_event, initialDir) => {
      const opts = {
        title: '选择地图底图图片',
        properties: ['openFile'],
        filters: [
          {
            name: '图片文件',
            extensions: ['png', 'jpg', 'jpeg', 'webp', 'bmp'],
          },
          { name: '所有文件', extensions: ['*'] },
        ],
      };
      if (initialDir && typeof initialDir === 'string' && fs.existsSync(initialDir)) {
        opts.defaultPath = initialDir;
      }
      const res = mainWindow
        ? await dialog.showOpenDialog(mainWindow, opts)
        : await dialog.showOpenDialog(opts);

      if (res.canceled || !res.filePaths || res.filePaths.length === 0) {
        return { cancelled: true };
      }
      const picked = res.filePaths[0];
      return {
        cancelled: false,
        path: picked,
        name: path.basename(picked),
      };
    });

    createMainWindow();

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        createMainWindow();
      }
    });
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
      app.quit();
    }
  });
}
