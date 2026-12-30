import { PanelRightClose, SlidersHorizontal } from 'lucide-react';
import { MAP_COLOR_THEME_LIST } from '../engine/renderer';
import type {
  LegendFontSize,
  LegendPosition,
  MapViewOptions,
} from '../types/map';

const LEGEND_POSITION_CELLS: Array<
  { id: LegendPosition; symbol: string; label: string } | null
> = [
  { id: 'top-left', symbol: '↖', label: '左上' },
  { id: 'top-center', symbol: '↑', label: '正上' },
  { id: 'top-right', symbol: '↗', label: '右上' },
  { id: 'middle-left', symbol: '←', label: '正左' },
  null,
  { id: 'middle-right', symbol: '→', label: '正右' },
  { id: 'bottom-left', symbol: '↙', label: '左下' },
  { id: 'bottom-center', symbol: '↓', label: '正下' },
  { id: 'bottom-right', symbol: '↘', label: '右下' },
];

const LEGEND_POSITION_LABELS: Record<LegendPosition, string> = {
  'top-left': '左上',
  'top-center': '正上',
  'top-right': '右上',
  'middle-left': '正左',
  'middle-right': '正右',
  'bottom-left': '左下',
  'bottom-center': '正下',
  'bottom-right': '右下',
};

interface StylePanelProps {
  options: MapViewOptions | null;
  onUpdateOptions: (patch: Partial<MapViewOptions>) => void;
  onClose: () => void;
}

export function StylePanel({
  options,
  onUpdateOptions,
  onClose,
}: StylePanelProps) {
  return (
    <aside className="style-panel">
      <div className="sidebar-header">
        <div className="sidebar-title">
          <SlidersHorizontal size={14} />
          <span>样式与图例</span>
        </div>
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          onClick={onClose}
          title="收起样式设置栏"
        >
          <PanelRightClose size={15} />
        </button>
      </div>

      {!options ? (
        <div className="empty-list">请先选择或新建一张地图以调整样式。</div>
      ) : (
        <div className="style-panel-body">
          {/* Card 1: Legend settings */}
          <div className="style-card">
            <div className="style-card-title">图例设置</div>

            <label className="option-row">
              <span>显示图例框</span>
              <input
                type="checkbox"
                checked={options.showLegend}
                onChange={(e) =>
                  onUpdateOptions({ showLegend: e.target.checked })
                }
              />
            </label>

            <div
              className={`option-row option-row-static ${
                !options.showLegend ? 'disabled' : ''
              }`}
            >
              <span>
                图例位置
                <span className="option-sub-label">
                  （{LEGEND_POSITION_LABELS[options.legendPosition ?? 'top-left']}）
                </span>
              </span>
              <div className="pos-pad" role="group" aria-label="图例位置">
                {LEGEND_POSITION_CELLS.map((cell, idx) =>
                  cell === null ? (
                    <span key={`center-${idx}`} className="pos-center-dot" />
                  ) : (
                    <button
                      key={cell.id}
                      type="button"
                      disabled={!options.showLegend}
                      className={`pos-btn ${
                        (options.legendPosition ?? 'top-left') === cell.id
                          ? 'active'
                          : ''
                      }`}
                      title={`置于地图${cell.label}`}
                      onClick={() =>
                        onUpdateOptions({ legendPosition: cell.id })
                      }
                    >
                      {cell.symbol}
                    </button>
                  ),
                )}
              </div>
            </div>

            <div
              className={`option-row option-row-static ${
                !options.showLegend ? 'disabled' : ''
              }`}
            >
              <span>图例字号</span>
              <div className="seg-group" role="group" aria-label="图例字号">
                {(
                  [
                    ['small', '小'],
                    ['medium', '中'],
                    ['large', '大'],
                  ] as Array<[LegendFontSize, string]>
                ).map(([val, label]) => (
                  <button
                    key={val}
                    type="button"
                    disabled={!options.showLegend}
                    className={`seg-btn ${
                      (options.legendFontSize ?? 'small') === val ? 'active' : ''
                    }`}
                    onClick={() => onUpdateOptions({ legendFontSize: val })}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div
              className={`option-row option-row-static ${
                !options.showLegend ? 'disabled' : ''
              }`}
            >
              <span>图例不透明度</span>
              <div className="opacity-control">
                <input
                  type="range"
                  className="opacity-slider"
                  min={25}
                  max={100}
                  step={5}
                  disabled={!options.showLegend}
                  value={options.legendOpacity ?? 90}
                  onChange={(e) =>
                    onUpdateOptions({ legendOpacity: Number(e.target.value) })
                  }
                />
                <span className="opacity-val">
                  {options.legendOpacity ?? 90}%
                </span>
              </div>
            </div>
          </div>

          {/* Card 2: Marker & preview settings */}
          <div className="style-card">
            <div className="style-card-title">标点与预览</div>

            <div className="style-field-block">
              <span className="style-field-label">配色风格</span>
              <div className="theme-grid-2col" role="group" aria-label="配色风格">
                {MAP_COLOR_THEME_LIST.map((t) => {
                  const isActive = (options.colorTheme ?? 'parchment') === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      className={`theme-chip theme-chip-wide ${
                        isActive ? 'active' : ''
                      }`}
                      title={t.label}
                      onClick={() => onUpdateOptions({ colorTheme: t.id })}
                    >
                      <span
                        className="theme-dot"
                        style={{
                          background: t.swatchPrimary,
                          borderColor: t.swatchSecondary,
                        }}
                      />
                      <span>{t.label.split('（')[0]}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <label className="option-row">
              <span>连续顺排编号（隐藏空号）</span>
              <input
                type="checkbox"
                checked={options.sequentialNumbers}
                onChange={(e) =>
                  onUpdateOptions({ sequentialNumbers: e.target.checked })
                }
              />
            </label>

            <label className="option-row">
              <span>编辑区显示未公开暗点</span>
              <input
                type="checkbox"
                checked={options.showHiddenInEditor}
                onChange={(e) =>
                  onUpdateOptions({ showHiddenInEditor: e.target.checked })
                }
              />
            </label>
          </div>
        </div>
      )}
    </aside>
  );
}
