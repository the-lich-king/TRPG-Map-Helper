import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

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

/**
 * Resolve fixed OS-standard user config directory:
 * - Windows: %APPDATA%\trpg-map-studio
 * - macOS:   ~/Library/Application Support/trpg-map-studio
 * - Linux:   $XDG_CONFIG_HOME/trpg-map-studio or ~/.config/trpg-map-studio
 */
export function getConfigDir() {
  if (process.platform === 'win32') {
    const base =
      process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming');
    return path.join(base, APP_FOLDER_NAME);
  }
  if (process.platform === 'darwin') {
    return path.join(
      os.homedir(),
      'Library',
      'Application Support',
      APP_FOLDER_NAME,
    );
  }
  const base =
    process.env.XDG_CONFIG_HOME || path.join(os.homedir(), '.config');
  return path.join(base, APP_FOLDER_NAME);
}

export function getConfigFilePath() {
  return path.join(getConfigDir(), STORE_FILENAME);
}

export function checkImageExists(filePath) {
  if (!filePath || typeof filePath !== 'string') return false;
  try {
    const stat = fs.statSync(filePath);
    return stat.isFile();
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

export function readStoreFromDisk() {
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

  // Attach live filesystem availability for each map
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

export function writeStoreToDisk(storePayload) {
  const dir = getConfigDir();
  fs.mkdirSync(dir, { recursive: true });
  const filePath = getConfigFilePath();
  const tmpPath = `${filePath}.tmp`;

  const normalized = normalizeStore(storePayload);
  // Strip runtime-only imageExists before persisting
  const cleanMaps = normalized.maps.map(({ imageExists: _ignore, ...rest }) => rest);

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

/**
 * Open a native OS file picker and return the real full local path.
 */
export function pickImageNative(initialDir) {
  return new Promise((resolve, reject) => {
    if (process.platform === 'win32') {
      const safeDir =
        initialDir && fs.existsSync(initialDir)
          ? initialDir.replace(/'/g, "''")
          : '';
      const psScript = `
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
Add-Type -AssemblyName System.Windows.Forms
$owner = New-Object System.Windows.Forms.Form
$owner.TopMost = $true
$owner.StartPosition = 'Manual'
$owner.Location = New-Object System.Drawing.Point(-32000, -32000)
$owner.ShowInTaskbar = $false
$dlg = New-Object System.Windows.Forms.OpenFileDialog
$dlg.Title = '选择地图底图图片'
$dlg.Filter = '图片文件 (*.png;*.jpg;*.jpeg;*.webp;*.bmp)|*.png;*.jpg;*.jpeg;*.webp;*.bmp|所有文件 (*.*)|*.*'
$dlg.CheckFileExists = $true
if ('${safeDir}' -ne '') { $dlg.InitialDirectory = '${safeDir}' }
$res = $dlg.ShowDialog($owner)
$owner.Dispose()
if ($res -eq [System.Windows.Forms.DialogResult]::OK) {
  Write-Output $dlg.FileName
}
`;
      const child = spawn(
        'powershell.exe',
        ['-NoProfile', '-STA', '-Command', psScript],
        { windowsHide: true },
      );
      let out = '';
      let err = '';
      child.stdout.on('data', (d) => (out += d.toString('utf-8')));
      child.stderr.on('data', (d) => (err += d.toString('utf-8')));
      child.on('error', reject);
      child.on('close', (code) => {
        const picked = out.trim();
        if (code !== 0 && !picked) {
          reject(new Error(err.trim() || `PowerShell exited with code ${code}`));
          return;
        }
        if (!picked) {
          resolve({ cancelled: true });
        } else {
          resolve({
            cancelled: false,
            path: picked,
            name: path.basename(picked),
          });
        }
      });
      return;
    }

    if (process.platform === 'darwin') {
      const child = spawn('osascript', [
        '-e',
        'POSIX path of (choose file with prompt "选择地图底图图片" of type {"public.image"})',
      ]);
      let out = '';
      child.stdout.on('data', (d) => (out += d.toString('utf-8')));
      child.on('error', reject);
      child.on('close', (code) => {
        const picked = out.trim();
        if (code !== 0 || !picked) {
          resolve({ cancelled: true });
        } else {
          resolve({
            cancelled: false,
            path: picked,
            name: path.basename(picked),
          });
        }
      });
      return;
    }

    // Linux: try zenity
    const child = spawn('zenity', [
      '--file-selection',
      '--title=选择地图底图图片',
      '--file-filter=图片文件 | *.png *.jpg *.jpeg *.webp *.bmp',
    ]);
    let out = '';
    child.stdout.on('data', (d) => (out += d.toString('utf-8')));
    child.on('error', reject);
    child.on('close', (code) => {
      const picked = out.trim();
      if (code !== 0 || !picked) {
        resolve({ cancelled: true });
      } else {
        resolve({
          cancelled: false,
          path: picked,
          name: path.basename(picked),
        });
      }
    });
  });
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      try {
        const str = Buffer.concat(chunks).toString('utf-8').trim();
        resolve(str ? JSON.parse(str) : {});
      } catch (err) {
        reject(err);
      }
    });
    req.on('error', reject);
  });
}

function sendJson(res, status, obj) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(obj));
}

/**
 * Shared HTTP API handler used by both Vite dev middleware and standalone Node production server.
 */
export async function handleApiRequest(req, res) {
  const url = new URL(req.url || '/', 'http://127.0.0.1');
  const pathname = url.pathname;
  if (!pathname.startsWith('/api/')) return false;

  try {
    if (req.method === 'GET' && pathname === '/api/health') {
      sendJson(res, 200, {
        ok: true,
        platform: process.platform,
        configPath: getConfigFilePath(),
      });
      return true;
    }

    if (req.method === 'GET' && pathname === '/api/store') {
      const data = readStoreFromDisk();
      sendJson(res, 200, data);
      return true;
    }

    if (req.method === 'PUT' && pathname === '/api/store') {
      const body = await readJsonBody(req);
      const savedPath = writeStoreToDisk(body);
      sendJson(res, 200, { ok: true, configPath: savedPath });
      return true;
    }

    if (req.method === 'POST' && pathname === '/api/validate-paths') {
      const body = await readJsonBody(req);
      const list = Array.isArray(body?.paths) ? body.paths : [];
      const results = {};
      for (const p of list) {
        if (typeof p === 'string') {
          results[p] = checkImageExists(p);
        }
      }
      sendJson(res, 200, { results });
      return true;
    }

    if (req.method === 'POST' && pathname === '/api/pick-image') {
      const body = await readJsonBody(req);
      const initialDir =
        typeof body?.initialDir === 'string' ? body.initialDir : '';
      const picked = await pickImageNative(initialDir);
      sendJson(res, 200, picked);
      return true;
    }

    if (req.method === 'GET' && pathname === '/api/image') {
      const imgPath = url.searchParams.get('path') || '';
      if (!imgPath || !checkImageExists(imgPath)) {
        sendJson(res, 404, { error: 'Image not found on disk' });
        return true;
      }
      const ext = path.extname(imgPath).toLowerCase();
      const mime = IMAGE_MIME_TYPES[ext];
      if (!mime) {
        sendJson(res, 400, { error: 'Unsupported image extension' });
        return true;
      }
      res.statusCode = 200;
      res.setHeader('Content-Type', mime);
      res.setHeader('Cache-Control', 'no-store');
      fs.createReadStream(imgPath).pipe(res);
      return true;
    }

    sendJson(res, 404, { error: `Unknown API route: ${pathname}` });
    return true;
  } catch (err) {
    console.error('[trpg-map-studio] API error:', err);
    sendJson(res, 500, {
      error: err instanceof Error ? err.message : 'Internal server error',
    });
    return true;
  }
}
