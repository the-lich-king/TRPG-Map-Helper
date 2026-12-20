import type { MapStoreData } from '../types/map';

export type PickImageResult =
  | { cancelled: true }
  | { cancelled: false; path: string; name: string };

/**
 * Platform storage abstraction layer.
 * - Inside Electron desktop app: uses native IPC + custom trpg-img:// protocol.
 * - Inside browser (npm run dev / npm start): uses local Node HTTP API (/api/*).
 */
export interface StorageAdapter {
  loadStore(): Promise<{ configPath: string; store: MapStoreData }>;
  saveStore(store: MapStoreData): Promise<void>;
  validatePaths(paths: string[]): Promise<Record<string, boolean>>;
  pickImageFile(initialDir?: string): Promise<PickImageResult>;
  getImageUrl(imagePath: string): string;
}

declare global {
  interface Window {
    trpgDesktop?: StorageAdapter;
  }
}

export const localNodeAdapter: StorageAdapter = {
  async loadStore() {
    const res = await fetch('/api/store', { cache: 'no-store' });
    if (!res.ok) {
      throw new Error(`无法读取本地存档（HTTP ${res.status}）`);
    }
    return (await res.json()) as { configPath: string; store: MapStoreData };
  },

  async saveStore(store: MapStoreData) {
    const res = await fetch('/api/store', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(store),
    });
    if (!res.ok) {
      throw new Error(`无法保存本地存档（HTTP ${res.status}）`);
    }
  },

  async validatePaths(paths: string[]) {
    const res = await fetch('/api/validate-paths', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ paths }),
    });
    if (!res.ok) {
      throw new Error(`路径校验失败（HTTP ${res.status}）`);
    }
    const data = (await res.json()) as { results: Record<string, boolean> };
    return data.results;
  },

  async pickImageFile(initialDir?: string) {
    const res = await fetch('/api/pick-image', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ initialDir: initialDir || '' }),
    });
    if (!res.ok) {
      throw new Error(`无法打开系统文件选择框（HTTP ${res.status}）`);
    }
    return (await res.json()) as PickImageResult;
  },

  getImageUrl(imagePath: string) {
    return `/api/image?path=${encodeURIComponent(imagePath)}&t=${Date.now()}`;
  },
};

export function getStorageAdapter(): StorageAdapter {
  if (typeof window !== 'undefined' && window.trpgDesktop) {
    return window.trpgDesktop;
  }
  return localNodeAdapter;
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
