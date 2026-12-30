import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { MapCanvas, type MapCanvasHandle } from './components/MapCanvas';
import { MissingImageModal } from './components/MissingImageModal';
import { Sidebar } from './components/Sidebar';
import { StylePanel } from './components/StylePanel';
import { TopBar } from './components/TopBar';
import { renderMapToCanvas } from './engine/renderer';
import { downloadBlob, getStorageAdapter } from './services/storageAdapter';
import {
  DEFAULT_ATLAS_ID,
  DEFAULT_ATLAS_NAME,
  DEFAULT_VIEW_OPTIONS,
  type MapAtlas,
  type MapMarker,
  type MapRecord,
  type MapStoreData,
  type MapViewOptions,
  type UiTheme,
} from './types/map';

const adapter = getStorageAdapter();
const UI_THEME_STORAGE_KEY = 'trpg_map_studio_ui_theme';
const STYLE_PANEL_STORAGE_KEY = 'trpg_map_studio_style_panel_open';

function loadStylePanelOpen(): boolean {
  try {
    const v = localStorage.getItem(STYLE_PANEL_STORAGE_KEY);
    if (v === '0') return false;
    if (v === '1') return true;
  } catch {
    // ignore
  }
  return true;
}

function loadSavedUiTheme(): UiTheme {
  try {
    const v = localStorage.getItem(UI_THEME_STORAGE_KEY);
    if (v === 'textured' || v === 'clear' || v === 'night') return v;
  } catch {
    // ignore
  }
  return 'textured';
}

function loadImageFromUrl(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(err);
    img.src = url;
  });
}

function getParentDir(filePath: string): string {
  const idx = Math.max(filePath.lastIndexOf('\\'), filePath.lastIndexOf('/'));
  return idx > 0 ? filePath.slice(0, idx) : '';
}

function stripExt(filename: string): string {
  return filename.replace(/\.[^.]+$/, '') || '未命名地图';
}

function resolveExportFormat(filename: string): {
  ext: string;
  mime: string;
  quality: number;
  label: string;
} {
  const ext = (filename.split('.').pop() || '').toLowerCase();
  if (ext === 'jpg' || ext === 'jpeg') {
    return { ext: 'jpg', mime: 'image/jpeg', quality: 0.94, label: 'JPG' };
  }
  if (ext === 'webp') {
    return { ext: 'webp', mime: 'image/webp', quality: 0.94, label: 'WebP' };
  }
  return { ext: 'png', mime: 'image/png', quality: 1.0, label: 'PNG' };
}

export default function App() {
  const [store, setStore] = useState<MapStoreData>({
    version: 3,
    activeMapId: null,
    atlases: [],
    maps: [],
  });
  const [loadedFromDisk, setLoadedFromDisk] = useState(false);
  const [configPath, setConfigPath] = useState('');
  const [uiTheme, setUiTheme] = useState<UiTheme>(loadSavedUiTheme);
  const [isStylePanelOpen, setIsStylePanelOpen] = useState<boolean>(loadStylePanelOpen);
  const [baseImage, setBaseImage] = useState<HTMLImageElement | null>(null);
  const [isAddingMarker, setIsAddingMarker] = useState(false);
  const [isPickingImage, setIsPickingImage] = useState(false);
  const [selectedMarkerId, setSelectedMarkerId] = useState<string | null>(null);
  const [focusInputId, setFocusInputId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const [missingQueue, setMissingQueue] = useState<string[]>([]);
  const [missingQueueInitialCount, setMissingQueueInitialCount] = useState(0);

  const canvasHandleRef = useRef<MapCanvasHandle>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2800);
  }, []);

  const activeMap = useMemo(() => {
    if (!store.activeMapId) return null;
    const found = store.maps.find((m) => m.id === store.activeMapId) ?? null;
    if (!found || found.imageExists === false) return null;
    return found;
  }, [store]);

  const currentMissingMap = useMemo(() => {
    if (missingQueue.length === 0) return null;
    return store.maps.find((m) => m.id === missingQueue[0]) ?? null;
  }, [missingQueue, store.maps]);

  // Apply and persist website UI theme
  useEffect(() => {
    document.documentElement.setAttribute('data-ui-theme', uiTheme);
    try {
      localStorage.setItem(UI_THEME_STORAGE_KEY, uiTheme);
    } catch {
      // ignore
    }
  }, [uiTheme]);

  // Persist right style panel open/closed state
  useEffect(() => {
    try {
      localStorage.setItem(STYLE_PANEL_STORAGE_KEY, isStylePanelOpen ? '1' : '0');
    } catch {
      // ignore
    }
  }, [isStylePanelOpen]);

  // 1. Load ALL atlases & maps from fixed local OS config cache on startup
  useEffect(() => {
    let alive = true;
    adapter
      .loadStore()
      .then(({ configPath: cfgPath, store: loaded }) => {
        if (!alive) return;
        setConfigPath(cfgPath);

        const loadedAtlases = Array.isArray(loaded.atlases)
          ? loaded.atlases.filter((a) => a.id !== DEFAULT_ATLAS_ID)
          : [];
        const validAtlasIds = new Set([
          DEFAULT_ATLAS_ID,
          ...loadedAtlases.map((a) => a.id),
        ]);

        const normalizedMaps = loaded.maps.map((m) => ({
          ...m,
          atlasId:
            m.atlasId && validAtlasIds.has(m.atlasId)
              ? m.atlasId
              : DEFAULT_ATLAS_ID,
          options: { ...DEFAULT_VIEW_OPTIONS, ...(m.options || {}) },
        }));

        const missingIds = normalizedMaps
          .filter((m) => m.imageExists === false)
          .map((m) => m.id);

        let nextActiveId = loaded.activeMapId;
        const activeRec = normalizedMaps.find((m) => m.id === nextActiveId);
        if (!activeRec || activeRec.imageExists === false) {
          const firstValid = normalizedMaps.find((m) => m.imageExists !== false);
          nextActiveId = firstValid ? firstValid.id : null;
        }

        setStore({
          version: 3,
          activeMapId: nextActiveId,
          atlases: loadedAtlases,
          maps: normalizedMaps,
        });
        setLoadedFromDisk(true);

        if (missingIds.length > 0) {
          setMissingQueue(missingIds);
          setMissingQueueInitialCount(missingIds.length);
        }
      })
      .catch((err) => {
        console.error(err);
        if (alive) {
          setLoadedFromDisk(true);
          showToast('读取本地缓存失败，请确认使用 npm run dev 或 npm start 启动');
        }
      });
    return () => {
      alive = false;
    };
  }, [showToast]);

  // 2. Auto-persist store to fixed local OS config cache whenever store changes
  useEffect(() => {
    if (!loadedFromDisk) return;
    const timer = window.setTimeout(() => {
      adapter.saveStore(store).catch((err) => {
        console.warn('Auto-save failed:', err);
      });
    }, 180);
    return () => window.clearTimeout(timer);
  }, [store, loadedFromDisk]);

  // 3. Load base image whenever activeMap changes
  const activeMapId = activeMap?.id ?? null;
  const activeImagePath = activeMap?.imagePath ?? '';

  useEffect(() => {
    if (!activeMapId || !activeImagePath) {
      setBaseImage(null);
      return;
    }
    let alive = true;
    loadImageFromUrl(adapter.getImageUrl(activeImagePath))
      .then((img) => {
        if (!alive) return;
        setBaseImage(img);
        setStore((prev) => ({
          ...prev,
          maps: prev.maps.map((m) =>
            m.id === activeMapId &&
            (m.width !== img.naturalWidth || m.height !== img.naturalHeight)
              ? { ...m, width: img.naturalWidth, height: img.naturalHeight }
              : m,
          ),
        }));
      })
      .catch(() => {
        if (!alive) return;
        setBaseImage(null);
        setStore((prev) => ({
          ...prev,
          activeMapId: null,
          maps: prev.maps.map((m) =>
            m.id === activeMapId ? { ...m, imageExists: false } : m,
          ),
        }));
        setMissingQueue([activeMapId]);
        setMissingQueueInitialCount(1);
      });
    return () => {
      alive = false;
    };
  }, [activeMapId, activeImagePath]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isAddingMarker) {
        setIsAddingMarker(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isAddingMarker]);

  const updateActiveMap = useCallback(
    (updater: (map: MapRecord) => MapRecord) => {
      setStore((prev) => {
        if (!prev.activeMapId) return prev;
        return {
          ...prev,
          maps: prev.maps.map((m) =>
            m.id === prev.activeMapId ? updater(m) : m,
          ),
        };
      });
    },
    [],
  );

  // Atlas CRUD
  const handleCreateAtlas = useCallback(
    (name: string): string => {
      const id = `atlas_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const newAtlas: MapAtlas = { id, name };
      setStore((prev) => ({
        ...prev,
        atlases: [...prev.atlases, newAtlas],
      }));
      showToast(`已新建地图册「${name}」`);
      return id;
    },
    [showToast],
  );

  const handleRenameAtlas = useCallback((id: string, name: string) => {
    if (id === DEFAULT_ATLAS_ID) return;
    setStore((prev) => ({
      ...prev,
      atlases: prev.atlases.map((a) => (a.id === id ? { ...a, name } : a)),
    }));
  }, []);

  const handleDeleteAtlas = useCallback(
    (id: string) => {
      if (id === DEFAULT_ATLAS_ID) return;
      setStore((prev) => {
        const target = prev.atlases.find((a) => a.id === id);
        const movedCount = prev.maps.filter((m) => m.atlasId === id).length;
        if (target) {
          showToast(
            movedCount > 0
              ? `已删除地图册「${target.name}」，${movedCount} 张地图已移入${DEFAULT_ATLAS_NAME}`
              : `已删除地图册「${target.name}」`,
          );
        }
        return {
          ...prev,
          atlases: prev.atlases.filter((a) => a.id !== id),
          maps: prev.maps.map((m) =>
            m.atlasId === id ? { ...m, atlasId: DEFAULT_ATLAS_ID } : m,
          ),
        };
      });
    },
    [showToast],
  );

  const handleMoveMapToAtlas = useCallback(
    (mapId: string, targetAtlasId: string) => {
      setStore((prev) => {
        const valid =
          targetAtlasId === DEFAULT_ATLAS_ID ||
          prev.atlases.some((a) => a.id === targetAtlasId);
        const nextAtlasId = valid ? targetAtlasId : DEFAULT_ATLAS_ID;
        const mapRec = prev.maps.find((m) => m.id === mapId);
        if (!mapRec || mapRec.atlasId === nextAtlasId) return prev;
        const atlasName =
          nextAtlasId === DEFAULT_ATLAS_ID
            ? DEFAULT_ATLAS_NAME
            : prev.atlases.find((a) => a.id === nextAtlasId)?.name ||
              DEFAULT_ATLAS_NAME;
        showToast(`已将「${mapRec.name}」移至「${atlasName}」`);
        return {
          ...prev,
          maps: prev.maps.map((m) =>
            m.id === mapId ? { ...m, atlasId: nextAtlasId } : m,
          ),
        };
      });
    },
    [showToast],
  );

  // Create a new map inside specified atlas (defaults to current map's atlas or 默认地图册)
  const handleCreateNewMap = useCallback(
    async (targetAtlasId?: string) => {
      if (isPickingImage) return;
      setIsPickingImage(true);
      try {
        const initialDir = activeMap ? getParentDir(activeMap.imagePath) : '';
        const picked = await adapter.pickImageFile(initialDir);
        if (picked.cancelled) return;

        const atlasId = targetAtlasId || activeMap?.atlasId || DEFAULT_ATLAS_ID;
        const id = `map_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
        const newMap: MapRecord = {
          id,
          atlasId,
          name: stripExt(picked.name),
          imagePath: picked.path,
          imageName: picked.name,
          width: 0,
          height: 0,
          markers: [],
          options: { ...DEFAULT_VIEW_OPTIONS },
          imageExists: true,
        };
        setStore((prev) => ({
          ...prev,
          activeMapId: id,
          maps: [...prev.maps, newMap],
        }));
        setSelectedMarkerId(null);
        setIsAddingMarker(false);
        showToast(`已新建地图「${newMap.name}」`);
      } catch (err) {
        showToast(err instanceof Error ? err.message : '选择图片失败');
      } finally {
        setIsPickingImage(false);
      }
    },
    [activeMap, isPickingImage, showToast],
  );

  const handleReplaceBaseImage = useCallback(async () => {
    if (!activeMap || isPickingImage) return;
    setIsPickingImage(true);
    try {
      const picked = await adapter.pickImageFile(getParentDir(activeMap.imagePath));
      if (picked.cancelled) return;
      updateActiveMap((m) => ({
        ...m,
        imagePath: picked.path,
        imageName: picked.name,
        imageExists: true,
      }));
      showToast(`已更新底图路径：${picked.name}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : '更换底图失败');
    } finally {
      setIsPickingImage(false);
    }
  }, [activeMap, isPickingImage, showToast, updateActiveMap]);

  const handleSelectMap = useCallback((map: MapRecord) => {
    if (map.imageExists === false) {
      setMissingQueue([map.id]);
      setMissingQueueInitialCount(1);
      return;
    }
    setStore((prev) => ({ ...prev, activeMapId: map.id }));
    setSelectedMarkerId(null);
    setIsAddingMarker(false);
  }, []);

  const handleRenameMap = useCallback((id: string, name: string) => {
    setStore((prev) => ({
      ...prev,
      maps: prev.maps.map((m) => (m.id === id ? { ...m, name } : m)),
    }));
  }, []);

  const handleDeleteMap = useCallback((id: string) => {
    setStore((prev) => {
      const remaining = prev.maps.filter((m) => m.id !== id);
      let nextActiveId = prev.activeMapId;
      if (nextActiveId === id) {
        const firstValid = remaining.find((m) => m.imageExists !== false);
        nextActiveId = firstValid ? firstValid.id : null;
      }
      return { ...prev, activeMapId: nextActiveId, maps: remaining };
    });
    setMissingQueue((q) => q.filter((mid) => mid !== id));
    setSelectedMarkerId(null);
  }, []);

  const handleSkipMissing = useCallback(() => {
    setMissingQueue((prev) => prev.slice(1));
  }, []);

  const handleRelinkMissing = useCallback(async () => {
    if (!currentMissingMap || isPickingImage) return;
    setIsPickingImage(true);
    try {
      const picked = await adapter.pickImageFile(
        getParentDir(currentMissingMap.imagePath),
      );
      if (picked.cancelled) return;

      const targetId = currentMissingMap.id;
      setStore((prev) => ({
        ...prev,
        activeMapId: targetId,
        maps: prev.maps.map((m) =>
          m.id === targetId
            ? {
                ...m,
                imagePath: picked.path,
                imageName: picked.name,
                imageExists: true,
              }
            : m,
        ),
      }));
      setMissingQueue((prev) => prev.slice(1));
      showToast(`已重新关联底图「${picked.name}」`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : '选择图片失败');
    } finally {
      setIsPickingImage(false);
    }
  }, [currentMissingMap, isPickingImage, showToast]);

  // Marker CRUD
  const handleAddMarkerAt = useCallback(
    (x: number, y: number) => {
      const id = `m_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      updateActiveMap((m) => {
        const nextIndex =
          m.markers.reduce((max, mk) => Math.max(max, mk.index), 0) + 1;
        const newMarker: MapMarker = {
          id,
          index: nextIndex,
          name: `地点 ${nextIndex}`,
          x,
          y,
          visible: true,
        };
        return { ...m, markers: [...m.markers, newMarker] };
      });
      setSelectedMarkerId(id);
      setFocusInputId(id);
    },
    [updateActiveMap],
  );

  const handleToggleVisible = useCallback(
    (id: string) => {
      updateActiveMap((m) => ({
        ...m,
        markers: m.markers.map((mk) =>
          mk.id === id ? { ...mk, visible: !mk.visible } : mk,
        ),
      }));
    },
    [updateActiveMap],
  );

  const handleSetAllVisible = useCallback(
    (visible: boolean) => {
      updateActiveMap((m) => ({
        ...m,
        markers: m.markers.map((mk) => ({ ...mk, visible })),
      }));
    },
    [updateActiveMap],
  );

  const handleRenameMarker = useCallback(
    (id: string, name: string) => {
      updateActiveMap((m) => ({
        ...m,
        markers: m.markers.map((mk) => (mk.id === id ? { ...mk, name } : mk)),
      }));
    },
    [updateActiveMap],
  );

  const handleMoveMarker = useCallback(
    (id: string, x: number, y: number) => {
      updateActiveMap((m) => ({
        ...m,
        markers: m.markers.map((mk) => (mk.id === id ? { ...mk, x, y } : mk)),
      }));
    },
    [updateActiveMap],
  );

  const handleDeleteMarker = useCallback(
    (id: string) => {
      updateActiveMap((m) => ({
        ...m,
        markers: m.markers.filter((mk) => mk.id !== id),
      }));
      if (selectedMarkerId === id) setSelectedMarkerId(null);
    },
    [selectedMarkerId, updateActiveMap],
  );

  const handleFocusMarker = useCallback((marker: MapMarker) => {
    setSelectedMarkerId(marker.id);
    canvasHandleRef.current?.focusPoint(marker.x, marker.y);
  }, []);

  const handleUpdateOptions = useCallback(
    (patch: Partial<MapViewOptions>) => {
      updateActiveMap((m) => ({
        ...m,
        options: { ...m.options, ...patch },
      }));
    },
    [updateActiveMap],
  );

  // Export image at native resolution, automatically matching the source image format (JPG / WebP / PNG)
  const handleExportMap = useCallback(() => {
    if (!baseImage || !activeMap) return;
    const outW = baseImage.naturalWidth || baseImage.width;
    const outH = baseImage.naturalHeight || baseImage.height;
    const fmt = resolveExportFormat(activeMap.imageName || activeMap.imagePath);

    showToast(`正在生成原图（${fmt.label}）…`);
    window.setTimeout(() => {
      const canvas = document.createElement('canvas');
      canvas.width = outW;
      canvas.height = outH;
      renderMapToCanvas(
        canvas,
        baseImage,
        activeMap.markers,
        activeMap.options,
        { isPreview: false },
      );

      canvas.toBlob(
        (blob) => {
          if (!blob) {
            showToast('导出失败，请重试');
            return;
          }
          const visibleCount = activeMap.markers.filter((m) => m.visible).length;
          const filename = `${activeMap.name || '地图'}_${visibleCount}处已开放.${fmt.ext}`;
          downloadBlob(blob, filename);
          const mb = (blob.size / (1024 * 1024)).toFixed(2);
          showToast(`导出成功：${outW} × ${outH} ${fmt.label}（${mb} MB）`);
        },
        fmt.mime,
        fmt.quality,
      );
    }, 20);
  }, [activeMap, baseImage, showToast]);

  // Export JSON (includes atlases + maps)
  const handleExportJson = useCallback(() => {
    const cleanPayload: MapStoreData = {
      version: 3,
      activeMapId: store.activeMapId,
      atlases: store.atlases,
      maps: store.maps.map(({ imageExists: _ignore, ...rest }) => rest),
    };
    const blob = new Blob([JSON.stringify(cleanPayload, null, 2)], {
      type: 'application/json',
    });
    downloadBlob(blob, 'trpg_maps_config.json');
    showToast(
      `已导出配置（${store.atlases.length} 个地图册，${store.maps.length} 张地图）`,
    );
  }, [store, showToast]);

  // Import JSON (merges atlases + maps, unassigned maps -> 默认地图册, checks missing images)
  const handleImportJson = useCallback(
    (file: File) => {
      const reader = new FileReader();
      reader.onload = async () => {
        try {
          const parsed = JSON.parse(String(reader.result)) as Partial<MapStoreData>;
          if (!Array.isArray(parsed.maps)) {
            throw new Error('配置文件缺少 maps 列表');
          }

          const importedAtlases: MapAtlas[] = Array.isArray(parsed.atlases)
            ? parsed.atlases.filter(
                (a): a is MapAtlas =>
                  Boolean(
                    a &&
                      typeof a.id === 'string' &&
                      a.id !== DEFAULT_ATLAS_ID &&
                      typeof a.name === 'string',
                  ),
              )
            : [];

          const paths = parsed.maps
            .map((m) => m.imagePath)
            .filter((p): p is string => typeof p === 'string' && p.length > 0);
          const existMap = await adapter.validatePaths(paths);

          // Build combined valid atlas set (existing + imported)
          const knownAtlasIds = new Set<string>([
            DEFAULT_ATLAS_ID,
            ...store.atlases.map((a) => a.id),
            ...importedAtlases.map((a) => a.id),
          ]);

          const importedMaps: MapRecord[] = parsed.maps.map((m, idx) => {
            const exists = Boolean(m.imagePath && existMap[m.imagePath]);
            const atlasId =
              typeof m.atlasId === 'string' && knownAtlasIds.has(m.atlasId)
                ? m.atlasId
                : DEFAULT_ATLAS_ID;
            return {
              id: m.id || `map_imp_${Date.now()}_${idx}`,
              atlasId,
              name: m.name || stripExt(m.imageName || `导入地图 ${idx + 1}`),
              imagePath: m.imagePath || '',
              imageName: m.imageName || m.name || '未知图片',
              width: m.width || 0,
              height: m.height || 0,
              markers: Array.isArray(m.markers) ? m.markers : [],
              options: { ...DEFAULT_VIEW_OPTIONS, ...(m.options || {}) },
              imageExists: exists,
            };
          });

          const missingIds = importedMaps
            .filter((m) => m.imageExists === false)
            .map((m) => m.id);

          setStore((prev) => {
            const atlasById = new Map(prev.atlases.map((a) => [a.id, a]));
            for (const ia of importedAtlases) {
              atlasById.set(ia.id, ia);
            }
            const mapById = new Map(prev.maps.map((m) => [m.id, m]));
            for (const im of importedMaps) {
              mapById.set(im.id, im);
            }
            const mergedMaps = Array.from(mapById.values());
            const firstValidImported = importedMaps.find(
              (m) => m.imageExists !== false,
            );
            const nextActiveId =
              firstValidImported?.id ??
              prev.activeMapId ??
              mergedMaps.find((m) => m.imageExists !== false)?.id ??
              null;

            return {
              version: 3,
              activeMapId: nextActiveId,
              atlases: Array.from(atlasById.values()),
              maps: mergedMaps,
            };
          });

          if (missingIds.length > 0) {
            setMissingQueue(missingIds);
            setMissingQueueInitialCount(missingIds.length);
          } else {
            showToast(`已成功导入 ${importedMaps.length} 张地图`);
          }
        } catch (err) {
          showToast(
            `导入失败：${err instanceof Error ? err.message : 'JSON 格式有误'}`,
          );
        }
      };
      reader.readAsText(file);
    },
    [showToast, store.atlases],
  );

  return (
    <div className="app-shell">
      <TopBar
        hasActiveMap={!!activeMap}
        exportFormatLabel={
          activeMap
            ? resolveExportFormat(activeMap.imageName || activeMap.imagePath)
                .label
            : 'PNG'
        }
        uiTheme={uiTheme}
        isAddingMarker={isAddingMarker}
        isPickingImage={isPickingImage}
        isStylePanelOpen={isStylePanelOpen}
        onToggleStylePanel={() => setIsStylePanelOpen((v) => !v)}
        onChangeUiTheme={setUiTheme}
        onCreateNewMap={() => handleCreateNewMap()}
        onReplaceBaseImage={handleReplaceBaseImage}
        onToggleAddMode={() => setIsAddingMarker((v) => !v)}
        onExportMap={handleExportMap}
        onExportJson={handleExportJson}
        onImportJson={handleImportJson}
      />

      <main className="workspace">
        <Sidebar
          atlases={store.atlases}
          maps={store.maps}
          activeMap={activeMap}
          selectedMarkerId={selectedMarkerId}
          focusInputId={focusInputId}
          configPath={configPath}
          onSelectMap={handleSelectMap}
          onCreateNewMap={handleCreateNewMap}
          onRenameMap={handleRenameMap}
          onDeleteMap={handleDeleteMap}
          onMoveMapToAtlas={handleMoveMapToAtlas}
          onCreateAtlas={handleCreateAtlas}
          onRenameAtlas={handleRenameAtlas}
          onDeleteAtlas={handleDeleteAtlas}
          onToggleVisible={handleToggleVisible}
          onSetAllVisible={handleSetAllVisible}
          onRenameMarker={handleRenameMarker}
          onDeleteMarker={handleDeleteMarker}
          onFocusMarker={handleFocusMarker}
          onClearFocusInput={() => setFocusInputId(null)}
        />

        <MapCanvas
          ref={canvasHandleRef}
          baseImage={baseImage}
          activeMap={activeMap}
          isAddingMarker={isAddingMarker}
          selectedId={selectedMarkerId}
          onCancelAddMode={() => setIsAddingMarker(false)}
          onCreateNewMap={() => handleCreateNewMap()}
          onAddMarkerAt={handleAddMarkerAt}
          onToggleMarker={handleToggleVisible}
          onMoveMarker={handleMoveMarker}
          onSelectMarker={setSelectedMarkerId}
        />

        {isStylePanelOpen && (
          <StylePanel
            options={activeMap?.options ?? null}
            onUpdateOptions={handleUpdateOptions}
            onClose={() => setIsStylePanelOpen(false)}
          />
        )}
      </main>

      {currentMissingMap && (
        <MissingImageModal
          map={currentMissingMap}
          queueIndex={Math.max(0, missingQueueInitialCount - missingQueue.length)}
          queueTotal={missingQueueInitialCount}
          isPicking={isPickingImage}
          onSkip={handleSkipMissing}
          onSelect={handleRelinkMissing}
        />
      )}

      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}
