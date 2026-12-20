import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
  type MouseEvent,
} from 'react';
import { ImagePlus, Maximize2, Minus, Plus } from 'lucide-react';
import { getMarkerRadiusPx, renderMapToCanvas } from '../engine/renderer';
import type { MapMarker, MapRecord } from '../types/map';

export interface MapCanvasHandle {
  fitToViewport: () => void;
  focusPoint: (mapX: number, mapY: number) => void;
}

interface MapCanvasProps {
  baseImage: HTMLImageElement | null;
  activeMap: MapRecord | null;
  isAddingMarker: boolean;
  selectedId: string | null;
  onCancelAddMode: () => void;
  onCreateNewMap: () => void;
  onAddMarkerAt: (x: number, y: number) => void;
  onToggleMarker: (id: string) => void;
  onMoveMarker: (id: string, x: number, y: number) => void;
  onSelectMarker: (id: string | null) => void;
}

interface HoverState {
  marker: MapMarker;
  sx: number;
  sy: number;
}

export const MapCanvas = forwardRef<MapCanvasHandle, MapCanvasProps>(
  function MapCanvas(
    {
      baseImage,
      activeMap,
      isAddingMarker,
      selectedId,
      onCancelAddMode,
      onCreateNewMap,
      onAddMarkerAt,
      onToggleMarker,
      onMoveMarker,
      onSelectMarker,
    },
    ref,
  ) {
    const stageRef = useRef<HTMLDivElement>(null);
    const canvasRef = useRef<HTMLCanvasElement>(null);

    const [view, setView] = useState({ scale: 1, x: 0, y: 0 });
    const [isPanning, setIsPanning] = useState(false);
    const [hover, setHover] = useState<HoverState | null>(null);

    const markers = activeMap?.markers ?? [];
    const options = activeMap?.options;

    const interactionRef = useRef<{
      mode: 'none' | 'pan' | 'drag-marker';
      moved: boolean;
      startClientX: number;
      startClientY: number;
      startViewX: number;
      startViewY: number;
      dragMarkerId: string | null;
    }>({
      mode: 'none',
      moved: false,
      startClientX: 0,
      startClientY: 0,
      startViewX: 0,
      startViewY: 0,
      dragMarkerId: null,
    });

    const getPreviewDims = useCallback(() => {
      if (!baseImage) return { pw: 0, ph: 0, mw: 0, mh: 0 };
      const mw = baseImage.naturalWidth || baseImage.width;
      const mh = baseImage.naturalHeight || baseImage.height;
      const maxEdge = 2200;
      const ratio = Math.min(1, maxEdge / Math.max(mw, mh));
      return {
        pw: Math.max(1, Math.round(mw * ratio)),
        ph: Math.max(1, Math.round(mh * ratio)),
        mw,
        mh,
      };
    }, [baseImage]);

    const fitToViewport = useCallback(() => {
      const stage = stageRef.current;
      if (!stage || !baseImage) return;
      const rect = stage.getBoundingClientRect();
      const { pw, ph } = getPreviewDims();
      if (rect.width <= 0 || rect.height <= 0 || pw <= 0) return;

      const pad = 28;
      const s = Math.min(
        (rect.width - pad * 2) / pw,
        (rect.height - pad * 2) / ph,
      );
      setView({
        scale: s,
        x: (rect.width - pw * s) / 2,
        y: (rect.height - ph * s) / 2,
      });
    }, [baseImage, getPreviewDims]);

    const focusPoint = useCallback(
      (mapX: number, mapY: number) => {
        const stage = stageRef.current;
        if (!stage || !baseImage) return;
        const rect = stage.getBoundingClientRect();
        const { pw, ph, mw, mh } = getPreviewDims();
        const px = mapX * (pw / mw);
        const py = mapY * (ph / mh);
        setView((prev) => {
          const nextScale = Math.max(prev.scale, 1.0);
          return {
            scale: nextScale,
            x: rect.width / 2 - px * nextScale,
            y: rect.height / 2 - py * nextScale,
          };
        });
      },
      [baseImage, getPreviewDims],
    );

    useImperativeHandle(ref, () => ({ fitToViewport, focusPoint }), [
      fitToViewport,
      focusPoint,
    ]);

    useEffect(() => {
      if (baseImage) {
        fitToViewport();
      }
    }, [baseImage, fitToViewport]);

    useEffect(() => {
      const canvas = canvasRef.current;
      if (!canvas || !baseImage || !options) return;
      const { pw, ph } = getPreviewDims();
      if (canvas.width !== pw || canvas.height !== ph) {
        canvas.width = pw;
        canvas.height = ph;
      }
      renderMapToCanvas(canvas, baseImage, markers, options, {
        isPreview: true,
        hoveredId: hover?.marker.id ?? null,
        selectedId,
      });
    }, [baseImage, markers, options, hover?.marker.id, selectedId, getPreviewDims]);

    useEffect(() => {
      const stage = stageRef.current;
      if (!stage) return;
      const handleWheel = (e: WheelEvent) => {
        if (!baseImage) return;
        e.preventDefault();
        const rect = stage.getBoundingClientRect();
        const mx = e.clientX - rect.left;
        const my = e.clientY - rect.top;
        const factor = e.deltaY < 0 ? 1.15 : 1 / 1.15;
        setView((prev) => {
          const nextScale = Math.max(0.12, Math.min(4.5, prev.scale * factor));
          return {
            scale: nextScale,
            x: mx - (mx - prev.x) * (nextScale / prev.scale),
            y: my - (my - prev.y) * (nextScale / prev.scale),
          };
        });
      };
      stage.addEventListener('wheel', handleWheel, { passive: false });
      return () => stage.removeEventListener('wheel', handleWheel);
    }, [baseImage]);

    const clientToMap = (clientX: number, clientY: number) => {
      const stage = stageRef.current;
      if (!stage || !baseImage) return null;
      const rect = stage.getBoundingClientRect();
      const { pw, ph, mw, mh } = getPreviewDims();
      const sx = clientX - rect.left;
      const sy = clientY - rect.top;
      const px = (sx - view.x) / view.scale;
      const py = (sy - view.y) / view.scale;
      return {
        x: px * (mw / pw),
        y: py * (mh / ph),
        sx,
        sy,
        mw,
        mh,
      };
    };

    const hitTestMarker = (
      mapX: number,
      mapY: number,
      mw: number,
      mh: number,
    ) => {
      if (!options) return null;
      const hitR = getMarkerRadiusPx(mw, mh) * 1.3;
      const hitR2 = hitR * hitR;
      let best: MapMarker | null = null;
      let bestD2 = hitR2;
      for (const m of markers) {
        if (!m.visible && !options.showHiddenInEditor) continue;
        const d2 = (m.x - mapX) ** 2 + (m.y - mapY) ** 2;
        if (d2 < bestD2) {
          bestD2 = d2;
          best = m;
        }
      }
      return best;
    };

    const handleMouseDown = (e: MouseEvent<HTMLDivElement>) => {
      if (e.button !== 0 || !baseImage) return;
      const pt = clientToMap(e.clientX, e.clientY);
      if (!pt) return;

      if (!isAddingMarker) {
        const hit = hitTestMarker(pt.x, pt.y, pt.mw, pt.mh);
        if (hit) {
          interactionRef.current = {
            mode: 'drag-marker',
            moved: false,
            startClientX: e.clientX,
            startClientY: e.clientY,
            startViewX: view.x,
            startViewY: view.y,
            dragMarkerId: hit.id,
          };
          onSelectMarker(hit.id);
          return;
        }
      }

      interactionRef.current = {
        mode: 'pan',
        moved: false,
        startClientX: e.clientX,
        startClientY: e.clientY,
        startViewX: view.x,
        startViewY: view.y,
        dragMarkerId: null,
      };
      if (!isAddingMarker) setIsPanning(true);
    };

    const handleMouseMove = (e: MouseEvent<HTMLDivElement>) => {
      if (!baseImage) return;
      const inter = interactionRef.current;

      if (inter.mode === 'pan') {
        const dx = e.clientX - inter.startClientX;
        const dy = e.clientY - inter.startClientY;
        if (Math.abs(dx) > 4 || Math.abs(dy) > 4) inter.moved = true;
        if (inter.moved && !isAddingMarker) {
          setView((prev) => ({
            ...prev,
            x: inter.startViewX + dx,
            y: inter.startViewY + dy,
          }));
          setHover(null);
        }
        return;
      }

      if (inter.mode === 'drag-marker' && inter.dragMarkerId) {
        const dx = e.clientX - inter.startClientX;
        const dy = e.clientY - inter.startClientY;
        if (Math.abs(dx) > 4 || Math.abs(dy) > 4) inter.moved = true;
        if (inter.moved) {
          const pt = clientToMap(e.clientX, e.clientY);
          if (pt) {
            const clampedX = Math.max(0, Math.min(pt.mw, Math.round(pt.x)));
            const clampedY = Math.max(0, Math.min(pt.mh, Math.round(pt.y)));
            onMoveMarker(inter.dragMarkerId, clampedX, clampedY);
          }
          setHover(null);
        }
        return;
      }

      if (isAddingMarker) {
        setHover(null);
        return;
      }
      const pt = clientToMap(e.clientX, e.clientY);
      if (!pt) return;
      const hit = hitTestMarker(pt.x, pt.y, pt.mw, pt.mh);
      if (hit) {
        setHover({ marker: hit, sx: pt.sx, sy: pt.sy });
      } else if (hover) {
        setHover(null);
      }
    };

    const handleMouseUp = (e: MouseEvent<HTMLDivElement>) => {
      const inter = interactionRef.current;
      if (inter.mode === 'none') return;

      const wasMoved = inter.moved;
      const wasMode = inter.mode;
      const markerId = inter.dragMarkerId;

      interactionRef.current.mode = 'none';
      interactionRef.current.dragMarkerId = null;
      setIsPanning(false);

      if (!wasMoved && baseImage) {
        const pt = clientToMap(e.clientX, e.clientY);
        if (!pt) return;
        if (isAddingMarker) {
          if (pt.x >= 0 && pt.x <= pt.mw && pt.y >= 0 && pt.y <= pt.mh) {
            onAddMarkerAt(Math.round(pt.x), Math.round(pt.y));
          }
        } else if (wasMode === 'drag-marker' && markerId) {
          onToggleMarker(markerId);
        } else {
          onSelectMarker(null);
        }
      }
    };

    const zoomCenter = (factor: number) => {
      const stage = stageRef.current;
      if (!stage) return;
      const rect = stage.getBoundingClientRect();
      const cx = rect.width / 2;
      const cy = rect.height / 2;
      setView((prev) => {
        const nextScale = Math.max(0.12, Math.min(4.5, prev.scale * factor));
        return {
          scale: nextScale,
          x: cx - (cx - prev.x) * (nextScale / prev.scale),
          y: cy - (cy - prev.y) * (nextScale / prev.scale),
        };
      });
    };

    const { pw, mw, mh } = getPreviewDims();
    const effectiveZoomPct =
      mw > 0 ? Math.round(view.scale * (pw / mw) * 100) : 100;

    return (
      <section className="viewport">
        {isAddingMarker && baseImage && (
          <div className="mode-banner">
            <span>点击地图任意位置添加地点标记（可连续添加）</span>
            <button
              type="button"
              className="btn btn-sm mode-banner-btn"
              onClick={onCancelAddMode}
            >
              完成 (Esc)
            </button>
          </div>
        )}

        <div
          ref={stageRef}
          className={`stage ${isPanning ? 'panning' : ''} ${
            isAddingMarker ? 'adding' : ''
          }`}
          style={{
            cursor: !baseImage
              ? 'default'
              : isAddingMarker
              ? 'crosshair'
              : hover
              ? 'pointer'
              : undefined,
          }}
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          onMouseLeave={() => {
            setHover(null);
            if (interactionRef.current.mode !== 'none') {
              interactionRef.current.mode = 'none';
              setIsPanning(false);
            }
          }}
        >
          {baseImage && activeMap ? (
            <canvas
              ref={canvasRef}
              className="preview-canvas"
              style={{
                transform: `translate(${view.x}px, ${view.y}px) scale(${view.scale})`,
              }}
            />
          ) : (
            <div className="empty-dropzone">
              <div className="drop-card" onClick={onCreateNewMap}>
                <div className="drop-icon">
                  <ImagePlus size={28} />
                </div>
                <h2>选择本地图片新建一张地图</h2>
                <p>
                  支持 PNG / JPG / WebP，存档将直接记录图片本地路径（不拷贝原图）。
                  <br />
                  若日后图片移动或改名，工具会自动提示重新指定位置。
                </p>
                <button type="button" className="btn btn-primary">
                  选择本地底图
                </button>
              </div>
            </div>
          )}

          {hover && (
            <div
              className="hover-tip"
              style={{
                left: hover.sx + 16,
                top: Math.max(10, hover.sy - 14),
              }}
            >
              <strong>
                #{hover.marker.index} {hover.marker.name || '未命名地点'}
              </strong>
              <span className="hover-tip-sub">
                {hover.marker.visible ? '点击隐藏' : '点击向玩家公开'} · 拖拽可微调位置
              </span>
            </div>
          )}
        </div>

        {baseImage && activeMap && (
          <>
            <div className="status-pill" title={activeMap.imagePath}>
              <span>{activeMap.imageName}</span>
              <span>·</span>
              <span>
                {mw} × {mh}
              </span>
              <span>·</span>
              <span>滚轮缩放 · 拖拽平移 · 拖动圆点调位置</span>
            </div>

            <div className="zoom-bar">
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => zoomCenter(1 / 1.25)}
                title="缩小"
              >
                <Minus size={14} />
              </button>
              <span className="zoom-text">{effectiveZoomPct}%</span>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => zoomCenter(1.25)}
                title="放大"
              >
                <Plus size={14} />
              </button>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={fitToViewport}
                title="适应窗口"
              >
                <Maximize2 size={13} />
              </button>
            </div>
          </>
        )}
      </section>
    );
  },
);
