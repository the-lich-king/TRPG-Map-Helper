import type {
  LegendFontSize,
  LegendPosition,
  MapColorTheme,
  MapMarker,
  MapViewOptions,
} from '../types/map';

const LEGEND_SIZE_MULTIPLIER: Record<LegendFontSize, number> = {
  small: 1.0,
  medium: 1.3,
  large: 1.65,
};

export interface ThemePalette {
  id: MapColorTheme;
  label: string;
  shortLabel: string;
  swatchPrimary: string;
  swatchSecondary: string;
  markerFill: string;
  markerStroke: string;
  markerText: string;
  hoverRing: string;
  legendBgRgb: string;
  legendOuterBorder: string;
  legendInnerBorder: string;
  legendRule: string;
  legendTitle: string;
  legendText: string;
  legendTextHalo: string;
}

export const MAP_COLOR_THEMES: Record<MapColorTheme, ThemePalette> = {
  parchment: {
    id: 'parchment',
    label: '复古羊皮（暖纸黑墨）',
    shortLabel: '羊皮',
    swatchPrimary: '#E8DCC8',
    swatchSecondary: '#2C231C',
    markerFill: '#FCF9F2',
    markerStroke: '#221C17',
    markerText: '#1B1612',
    hoverRing: '#E5B254',
    legendBgRgb: '235, 226, 211',
    legendOuterBorder: 'rgba(56, 44, 34, 0.88)',
    legendInnerBorder: 'rgba(84, 67, 52, 0.40)',
    legendRule: 'rgba(68, 53, 40, 0.45)',
    legendTitle: '#261D16',
    legendText: '#221A14',
    legendTextHalo: 'rgba(248, 242, 232, 0.72)',
  },
  crimson: {
    id: 'crimson',
    label: '朱红印记（高对比醒目）',
    shortLabel: '朱红',
    swatchPrimary: '#9B2B2C',
    swatchSecondary: '#FAF3E8',
    markerFill: '#9B2B2C',
    markerStroke: '#FDF6EC',
    markerText: '#FFFBF4',
    hoverRing: '#F0B45A',
    legendBgRgb: '250, 244, 235',
    legendOuterBorder: 'rgba(138, 36, 38, 0.90)',
    legendInnerBorder: 'rgba(138, 36, 38, 0.34)',
    legendRule: 'rgba(138, 36, 38, 0.42)',
    legendTitle: '#7D1E22',
    legendText: '#2A1D1B',
    legendTextHalo: 'rgba(255, 250, 242, 0.78)',
  },
  slate: {
    id: 'slate',
    label: '蓝图青墨（冷色建筑/现代）',
    shortLabel: '青墨',
    swatchPrimary: '#234B6E',
    swatchSecondary: '#EAF2F9',
    markerFill: '#F2F7FB',
    markerStroke: '#1E4363',
    markerText: '#173652',
    hoverRing: '#4DA6E8',
    legendBgRgb: '234, 242, 249',
    legendOuterBorder: 'rgba(30, 67, 99, 0.88)',
    legendInnerBorder: 'rgba(30, 67, 99, 0.34)',
    legendRule: 'rgba(30, 67, 99, 0.42)',
    legendTitle: '#16344F',
    legendText: '#1A2B3C',
    legendTextHalo: 'rgba(245, 250, 255, 0.75)',
  },
  midnight: {
    id: 'midnight',
    label: '暗夜金墨（黑底鎏金/地牢）',
    shortLabel: '暗夜',
    swatchPrimary: '#221E1B',
    swatchSecondary: '#DFB668',
    markerFill: '#1F1B18',
    markerStroke: '#DFB668',
    markerText: '#F7E8C8',
    hoverRing: '#F2C97D',
    legendBgRgb: '26, 22, 19',
    legendOuterBorder: 'rgba(214, 170, 92, 0.86)',
    legendInnerBorder: 'rgba(214, 170, 92, 0.35)',
    legendRule: 'rgba(214, 170, 92, 0.42)',
    legendTitle: '#EAC57E',
    legendText: '#F2E8D5',
    legendTextHalo: 'rgba(16, 13, 10, 0.65)',
  },
};

export const MAP_COLOR_THEME_LIST: ThemePalette[] = [
  MAP_COLOR_THEMES.parchment,
  MAP_COLOR_THEMES.crimson,
  MAP_COLOR_THEMES.slate,
  MAP_COLOR_THEMES.midnight,
];

export interface RenderContextOptions {
  isPreview: boolean;
  hoveredId?: string | null;
  selectedId?: string | null;
}

/**
 * Compute display numbers for all visible markers.
 * In sequential mode, visible markers are numbered 1..N to hide unrevealed gaps.
 */
export function buildDisplayNumberMap(
  markers: MapMarker[],
  sequential: boolean,
): Record<string, number> {
  const map: Record<string, number> = {};
  let seq = 1;
  for (const m of markers) {
    if (sequential) {
      if (m.visible) {
        map[m.id] = seq++;
      } else {
        map[m.id] = m.index;
      }
    } else {
      map[m.id] = m.index;
    }
  }
  return map;
}

/**
 * Compute responsive base unit scaled to any map's resolution.
 * Normalized against a 3000px reference shorter-edge so both small and 4K maps look balanced.
 */
export function getScaleUnit(mapWidth: number, mapHeight: number): number {
  const refEdge = Math.min(mapWidth, mapHeight);
  return Math.max(0.25, refEdge / 3000);
}

/**
 * Hit-test radius in native map pixel coordinates.
 */
export function getMarkerRadiusPx(mapWidth: number, mapHeight: number): number {
  return 34 * getScaleUnit(mapWidth, mapHeight);
}

/**
 * Pure Canvas 2D map renderer shared by both live preview and full-resolution export.
 */
export function renderMapToCanvas(
  canvas: HTMLCanvasElement,
  baseImg: HTMLImageElement,
  markers: MapMarker[],
  options: MapViewOptions,
  ctxOpts: RenderContextOptions,
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const mapW = baseImg.naturalWidth || baseImg.width;
  const mapH = baseImg.naturalHeight || baseImg.height;
  const targetW = canvas.width;
  const targetH = canvas.height;
  const scaleX = targetW / mapW;
  const scaleY = targetH / mapH;
  const u = getScaleUnit(mapW, mapH) * scaleX;

  ctx.save();
  ctx.clearRect(0, 0, targetW, targetH);

  // 1. Base map image
  ctx.drawImage(baseImg, 0, 0, targetW, targetH);

  const numMap = buildDisplayNumberMap(markers, options.sequentialNumbers);
  const radius = 34 * u;
  const theme = MAP_COLOR_THEMES[options.colorTheme] ?? MAP_COLOR_THEMES.parchment;

  // 2. Editor-only faint ghost markers for hidden locations (never exported)
  if (ctxOpts.isPreview && options.showHiddenInEditor) {
    for (const m of markers) {
      if (m.visible) continue;
      const cx = m.x * scaleX;
      const cy = m.y * scaleY;
      const isActive = ctxOpts.hoveredId === m.id || ctxOpts.selectedId === m.id;

      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, radius * 0.92, 0, Math.PI * 2);
      ctx.fillStyle = isActive ? 'rgba(255, 248, 232, 0.78)' : 'rgba(28, 22, 18, 0.30)';
      ctx.fill();

      ctx.setLineDash([6 * u, 4 * u]);
      ctx.lineWidth = (isActive ? 4 : 2.5) * u;
      ctx.strokeStyle = isActive ? '#e2ae52' : 'rgba(255, 246, 230, 0.85)';
      ctx.stroke();
      ctx.setLineDash([]);

      const label = String(m.index);
      const fontPx = Math.max(10, Math.round((label.length > 1 ? 28 : 31) * u));
      ctx.font = `700 ${fontPx}px "Georgia", "Microsoft YaHei", sans-serif`;
      ctx.fillStyle = isActive ? '#1c1612' : 'rgba(255, 248, 236, 0.90)';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, cx, cy + 1 * u);
      ctx.restore();
    }
  }

  // 3. Revealed markers
  const visibleMarkers = markers.filter((m) => m.visible);
  for (const m of visibleMarkers) {
    const cx = m.x * scaleX;
    const cy = m.y * scaleY;
    const numStr = String(numMap[m.id]);
    const isActive = ctxOpts.isPreview && (ctxOpts.hoveredId === m.id || ctxOpts.selectedId === m.id);

    ctx.save();
    if (isActive) {
      ctx.beginPath();
      ctx.arc(cx, cy, radius + 9 * u, 0, Math.PI * 2);
      ctx.strokeStyle = theme.hoverRing;
      ctx.lineWidth = 4.5 * u;
      ctx.stroke();
    }

    ctx.shadowColor = 'rgba(18, 12, 6, 0.45)';
    ctx.shadowBlur = 10 * u;
    ctx.shadowOffsetY = 2.5 * u;

    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.fillStyle = theme.markerFill;
    ctx.fill();

    ctx.shadowColor = 'transparent';
    ctx.lineWidth = 4.2 * u;
    ctx.strokeStyle = theme.markerStroke;
    ctx.stroke();

    const fontPx = Math.max(10, Math.round((numStr.length > 1 ? 32 : 36) * u));
    ctx.font = `700 ${fontPx}px "Georgia", "Times New Roman", "Microsoft YaHei", serif`;
    ctx.fillStyle = theme.markerText;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(numStr, cx, cy + 1.5 * u);
    ctx.restore();
  }

  // 4. Optional auto-sized legend box (8 compass positions)
  if (options.showLegend && visibleMarkers.length > 0) {
    drawLegendBox(
      ctx,
      visibleMarkers,
      numMap,
      u,
      options.legendFontSize ?? 'small',
      options.legendOpacity ?? 90,
      options.legendPosition ?? 'top-left',
      theme,
      targetW,
      targetH,
    );
  }

  ctx.restore();
}

function drawLegendBox(
  ctx: CanvasRenderingContext2D,
  visibleMarkers: MapMarker[],
  numMap: Record<string, number>,
  u: number,
  legendFontSize: LegendFontSize,
  legendOpacity: number,
  legendPosition: LegendPosition,
  theme: ThemePalette,
  targetW: number,
  targetH: number,
): void {
  const sizeMul = LEGEND_SIZE_MULTIPLIER[legendFontSize] ?? 1.0;

  const useTwoCols = visibleMarkers.length > 10;
  const col1Count = useTwoCols
    ? Math.ceil(visibleMarkers.length / 2)
    : visibleMarkers.length;
  const col1 = visibleMarkers.slice(0, col1Count);
  const col2 = useTwoCols ? visibleMarkers.slice(col1Count) : [];

  const formatEntry = (m: MapMarker) =>
    `${numMap[m.id]}. ${m.name || '未命名地点'}`;
  const title = '重要地点';

  const measureAt = (lu: number) => {
    const fontSize = Math.max(11, Math.round(33 * lu));
    const titleSize = Math.max(13, Math.round(40 * lu));
    const lineH = Math.round(54 * lu);
    const padX = Math.round(34 * lu);
    const padTop = Math.round(28 * lu);
    const padBot = Math.round(26 * lu);
    const colGap = Math.round(40 * lu);

    ctx.font = `600 ${fontSize}px "Microsoft YaHei", "PingFang SC", "Noto Sans SC", sans-serif`;
    let maxW1 = 0;
    for (const m of col1) maxW1 = Math.max(maxW1, ctx.measureText(formatEntry(m)).width);
    let maxW2 = 0;
    for (const m of col2) maxW2 = Math.max(maxW2, ctx.measureText(formatEntry(m)).width);

    ctx.font = `700 ${titleSize}px "Microsoft YaHei", "PingFang SC", "Noto Sans SC", sans-serif`;
    const titleW = ctx.measureText(title).width;

    const contentW = useTwoCols
      ? maxW1 + colGap + maxW2
      : Math.max(maxW1, titleW + 40 * lu);
    const boxW = Math.max(contentW, titleW) + padX * 2;
    const headerH = Math.round(titleSize + 28 * lu);
    const boxH = padTop + headerH + col1Count * lineH + padBot;
    return {
      lu,
      fontSize,
      titleSize,
      lineH,
      padX,
      padTop,
      colGap,
      maxW1,
      headerH,
      boxW,
      boxH,
    };
  };

  ctx.save();
  // Measure with requested size; smoothly clamp only if box would exceed map frame
  let m = measureAt(u * sizeMul);
  const maxAvailW = targetW - 88 * u;
  const maxAvailH = targetH - 88 * u;
  if (m.boxW > maxAvailW || m.boxH > maxAvailH) {
    const fitRatio = Math.min(maxAvailW / m.boxW, maxAvailH / m.boxH, 1);
    m = measureAt(u * sizeMul * fitRatio);
  }

  const { lu, fontSize, titleSize, lineH, padX, padTop, colGap, maxW1, headerH, boxW, boxH } = m;
  const edgePad = 64 * u;
  const minPad = 16 * u;

  let rawX = edgePad;
  if (legendPosition.endsWith('-center')) {
    rawX = (targetW - boxW) / 2;
  } else if (legendPosition.endsWith('-right')) {
    rawX = targetW - boxW - edgePad;
  }

  let rawY = edgePad;
  if (legendPosition.startsWith('middle-')) {
    rawY = (targetH - boxH) / 2;
  } else if (legendPosition.startsWith('bottom-')) {
    rawY = targetH - boxH - edgePad;
  }

  const bx = Math.round(
    Math.max(minPad, Math.min(targetW - boxW - minPad, rawX)),
  );
  const by = Math.round(
    Math.max(minPad, Math.min(targetH - boxH - minPad, rawY)),
  );

  const bgAlpha = Math.max(0.2, Math.min(1, legendOpacity / 100));

  // Shadow & background
  ctx.shadowColor = `rgba(14, 10, 6, ${(0.38 * bgAlpha).toFixed(2)})`;
  ctx.shadowBlur = 22 * u;
  ctx.shadowOffsetY = 6 * u;
  ctx.fillStyle = `rgba(${theme.legendBgRgb}, ${bgAlpha.toFixed(2)})`;
  ctx.fillRect(bx, by, boxW, boxH);
  ctx.shadowColor = 'transparent';

  // Double border
  ctx.strokeStyle = theme.legendOuterBorder;
  ctx.lineWidth = Math.max(1.5, 4 * u);
  ctx.strokeRect(bx, by, boxW, boxH);

  ctx.strokeStyle = theme.legendInnerBorder;
  ctx.lineWidth = Math.max(1, 1.8 * u);
  ctx.strokeRect(bx + 9 * u, by + 9 * u, boxW - 18 * u, boxH - 18 * u);

  // Header & rule
  const titleY = by + padTop;
  ctx.font = `700 ${titleSize}px "Microsoft YaHei", "PingFang SC", "Noto Sans SC", sans-serif`;
  ctx.fillStyle = theme.legendTitle;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(title, bx + padX, titleY);

  const ruleY = titleY + titleSize + 13 * lu;
  ctx.beginPath();
  ctx.moveTo(bx + padX, ruleY);
  ctx.lineTo(bx + boxW - padX, ruleY);
  ctx.strokeStyle = theme.legendRule;
  ctx.lineWidth = Math.max(1, 2.2 * u);
  ctx.stroke();

  // Entries
  const listTop = by + padTop + headerH;
  ctx.font = `600 ${fontSize}px "Microsoft YaHei", "PingFang SC", "Noto Sans SC", sans-serif`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';

  const drawCol = (items: MapMarker[], colX: number) => {
    items.forEach((item, i) => {
      const y = listTop + i * lineH + lineH * 0.48;
      const txt = formatEntry(item);
      ctx.lineWidth = Math.max(1, 3 * lu);
      ctx.strokeStyle = theme.legendTextHalo;
      ctx.strokeText(txt, colX, y);
      ctx.fillStyle = theme.legendText;
      ctx.fillText(txt, colX, y);
    });
  };

  drawCol(col1, bx + padX);
  if (useTwoCols) {
    drawCol(col2, bx + padX + maxW1 + colGap);
  }

  ctx.restore();
}
