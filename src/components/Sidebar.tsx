import { useEffect, useRef, useState, type DragEvent } from 'react';
import {
  AlertCircle,
  BookOpen,
  ChevronDown,
  ChevronRight,
  FolderInput,
  FolderPlus,
  Map as MapIcon,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react';
import { buildDisplayNumberMap, MAP_COLOR_THEME_LIST } from '../engine/renderer';
import {
  DEFAULT_ATLAS_ID,
  DEFAULT_ATLAS_NAME,
  type LegendFontSize,
  type LegendPosition,
  type MapAtlas,
  type MapMarker,
  type MapRecord,
  type MapViewOptions,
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

interface SidebarProps {
  atlases: MapAtlas[];
  maps: MapRecord[];
  activeMap: MapRecord | null;
  selectedMarkerId: string | null;
  focusInputId: string | null;
  configPath: string;
  onSelectMap: (map: MapRecord) => void;
  onCreateNewMap: (atlasId?: string) => void;
  onRenameMap: (id: string, name: string) => void;
  onDeleteMap: (id: string) => void;
  onMoveMapToAtlas: (mapId: string, atlasId: string) => void;
  onCreateAtlas: (name: string) => string;
  onRenameAtlas: (id: string, name: string) => void;
  onDeleteAtlas: (id: string) => void;
  onToggleVisible: (id: string) => void;
  onSetAllVisible: (visible: boolean) => void;
  onRenameMarker: (id: string, name: string) => void;
  onDeleteMarker: (id: string) => void;
  onFocusMarker: (marker: MapMarker) => void;
  onUpdateOptions: (patch: Partial<MapViewOptions>) => void;
  onClearFocusInput: () => void;
}

export function Sidebar({
  atlases,
  maps,
  activeMap,
  selectedMarkerId,
  focusInputId,
  configPath,
  onSelectMap,
  onCreateNewMap,
  onRenameMap,
  onDeleteMap,
  onMoveMapToAtlas,
  onCreateAtlas,
  onRenameAtlas,
  onDeleteAtlas,
  onToggleVisible,
  onSetAllVisible,
  onRenameMarker,
  onDeleteMarker,
  onFocusMarker,
  onUpdateOptions,
  onClearFocusInput,
}: SidebarProps) {
  const inputRefs = useRef<Record<string, HTMLInputElement | null>>({});

  // Collapsible "我的地图" panel + per-atlas collapse state
  const [mapsCollapsed, setMapsCollapsed] = useState(false);
  const [collapsedAtlases, setCollapsedAtlases] = useState<Record<string, boolean>>({});

  // Inline create atlas / rename atlas / move map UI states
  const [isCreatingAtlas, setIsCreatingAtlas] = useState(false);
  const [newAtlasName, setNewAtlasName] = useState('');
  const [editingAtlasId, setEditingAtlasId] = useState<string | null>(null);
  const [editingAtlasName, setEditingAtlasName] = useState('');
  const [movingMapId, setMovingMapId] = useState<string | null>(null);
  const [dragOverAtlasId, setDragOverAtlasId] = useState<string | null>(null);

  useEffect(() => {
    if (focusInputId && inputRefs.current[focusInputId]) {
      const el = inputRefs.current[focusInputId]!;
      el.focus();
      el.select();
      onClearFocusInput();
    }
  }, [focusInputId, onClearFocusInput]);

  // Build ordered list of all atlas groups: custom atlases first, built-in 默认地图册 last
  const allAtlases: Array<MapAtlas & { isDefault: boolean }> = [
    ...atlases.map((a) => ({ ...a, isDefault: false })),
    { id: DEFAULT_ATLAS_ID, name: DEFAULT_ATLAS_NAME, isDefault: true },
  ];

  const validAtlasIds = new Set(allAtlases.map((a) => a.id));
  const mapsByAtlas = new Map<string, MapRecord[]>();
  for (const a of allAtlases) {
    mapsByAtlas.set(a.id, []);
  }
  for (const m of maps) {
    const aid = validAtlasIds.has(m.atlasId) ? m.atlasId : DEFAULT_ATLAS_ID;
    mapsByAtlas.get(aid)!.push(m);
  }

  const toggleAtlasCollapse = (atlasId: string) => {
    setCollapsedAtlases((prev) => ({ ...prev, [atlasId]: !prev[atlasId] }));
  };

  const commitCreateAtlas = () => {
    const trimmed = newAtlasName.trim();
    if (trimmed) {
      const newId = onCreateAtlas(trimmed);
      setCollapsedAtlases((prev) => ({ ...prev, [newId]: false }));
      setMapsCollapsed(false);
    }
    setNewAtlasName('');
    setIsCreatingAtlas(false);
  };

  const commitRenameAtlas = () => {
    if (editingAtlasId && editingAtlasName.trim()) {
      onRenameAtlas(editingAtlasId, editingAtlasName.trim());
    }
    setEditingAtlasId(null);
    setEditingAtlasName('');
  };

  const handleMapDragStart = (e: DragEvent<HTMLDivElement>, mapId: string) => {
    e.dataTransfer.setData('text/plain', mapId);
    e.dataTransfer.effectAllowed = 'move';
  };

  const handleAtlasDrop = (e: DragEvent<HTMLDivElement>, targetAtlasId: string) => {
    e.preventDefault();
    setDragOverAtlasId(null);
    const mapId = e.dataTransfer.getData('text/plain');
    if (mapId) {
      onMoveMapToAtlas(mapId, targetAtlasId);
      setCollapsedAtlases((prev) => ({ ...prev, [targetAtlasId]: false }));
    }
  };

  const markers = activeMap?.markers ?? [];
  const options = activeMap?.options;
  const visibleCount = markers.filter((m) => m.visible).length;
  const numMap = options
    ? buildDisplayNumberMap(markers, options.sequentialNumbers)
    : {};

  return (
    <aside className="sidebar">
      {/* Collapsible "我的地图" + Atlas System */}
      <div className={`maps-section ${mapsCollapsed ? 'collapsed' : ''}`}>
        <div
          className="sidebar-header clickable-header"
          onClick={() => setMapsCollapsed((v) => !v)}
          title={mapsCollapsed ? '点击展开我的地图' : '点击折叠我的地图'}
        >
          <div className="sidebar-title">
            {mapsCollapsed ? <ChevronRight size={14} /> : <ChevronDown size={14} />}
            <MapIcon size={14} />
            <span>我的地图</span>
            <span className="count-badge">{maps.length}</span>
            {mapsCollapsed && activeMap && (
              <span className="collapsed-active-pill" title={activeMap.name}>
                {activeMap.name}
              </span>
            )}
          </div>

          <div
            className="sidebar-actions"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => {
                setMapsCollapsed(false);
                setIsCreatingAtlas(true);
              }}
              title="新建地图册（按模组/战役分类）"
            >
              <FolderPlus size={13} />
              地图册
            </button>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => {
                setMapsCollapsed(false);
                onCreateNewMap(activeMap?.atlasId || DEFAULT_ATLAS_ID);
              }}
              title="新建地图"
            >
              <Plus size={13} />
              地图
            </button>
          </div>
        </div>

        {!mapsCollapsed && (
          <div className="atlas-tree">
            {isCreatingAtlas && (
              <div className="inline-create-atlas">
                <input
                  type="text"
                  autoFocus
                  placeholder="输入地图册名称（如：星孩）…"
                  value={newAtlasName}
                  onChange={(e) => setNewAtlasName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') commitCreateAtlas();
                    if (e.key === 'Escape') {
                      setIsCreatingAtlas(false);
                      setNewAtlasName('');
                    }
                  }}
                />
                <button
                  type="button"
                  className="btn btn-sm btn-primary"
                  onClick={commitCreateAtlas}
                >
                  确定
                </button>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => {
                    setIsCreatingAtlas(false);
                    setNewAtlasName('');
                  }}
                >
                  取消
                </button>
              </div>
            )}

            {allAtlases.map((atlas) => {
              const atlasMaps = mapsByAtlas.get(atlas.id) ?? [];
              const isCollapsed = !!collapsedAtlases[atlas.id];
              const isDragOver = dragOverAtlasId === atlas.id;

              return (
                <div
                  key={atlas.id}
                  className={`atlas-group ${isDragOver ? 'drag-over' : ''}`}
                  onDragOver={(e) => {
                    e.preventDefault();
                    if (dragOverAtlasId !== atlas.id) setDragOverAtlasId(atlas.id);
                  }}
                  onDragLeave={(e) => {
                    if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                      setDragOverAtlasId(null);
                    }
                  }}
                  onDrop={(e) => handleAtlasDrop(e, atlas.id)}
                >
                  <div
                    className="atlas-header"
                    onClick={() => toggleAtlasCollapse(atlas.id)}
                  >
                    <span className="atlas-chevron">
                      {isCollapsed ? (
                        <ChevronRight size={13} />
                      ) : (
                        <ChevronDown size={13} />
                      )}
                    </span>
                    <BookOpen size={13} className="atlas-icon" />

                    {editingAtlasId === atlas.id ? (
                      <input
                        type="text"
                        autoFocus
                        className="atlas-name-input"
                        value={editingAtlasName}
                        onClick={(e) => e.stopPropagation()}
                        onChange={(e) => setEditingAtlasName(e.target.value)}
                        onBlur={commitRenameAtlas}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') commitRenameAtlas();
                          if (e.key === 'Escape') setEditingAtlasId(null);
                        }}
                      />
                    ) : (
                      <span
                        className={`atlas-name ${atlas.isDefault ? 'is-default' : ''}`}
                        title={atlas.name}
                      >
                        {atlas.name}
                      </span>
                    )}

                    <span className="atlas-count">{atlasMaps.length}</span>

                    <div
                      className="atlas-actions"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        className="atlas-icon-btn"
                        onClick={() => {
                          setCollapsedAtlases((prev) => ({
                            ...prev,
                            [atlas.id]: false,
                          }));
                          onCreateNewMap(atlas.id);
                        }}
                        title={`在「${atlas.name}」中新建地图`}
                      >
                        <Plus size={12} />
                      </button>

                      {!atlas.isDefault && (
                        <>
                          <button
                            type="button"
                            className="atlas-icon-btn"
                            onClick={() => {
                              setEditingAtlasId(atlas.id);
                              setEditingAtlasName(atlas.name);
                            }}
                            title="重命名地图册"
                          >
                            <Pencil size={11} />
                          </button>
                          <button
                            type="button"
                            className="atlas-icon-btn danger"
                            onClick={() => onDeleteAtlas(atlas.id)}
                            title="删除此地图册（内部地图将移至默认地图册）"
                          >
                            <Trash2 size={11} />
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  {!isCollapsed && (
                    <div className="atlas-maps">
                      {atlasMaps.length === 0 ? (
                        <div className="empty-atlas-hint">暂无地图</div>
                      ) : (
                        atlasMaps.map((m) => {
                          const isMissing = m.imageExists === false;
                          const isActive = activeMap?.id === m.id && !isMissing;
                          const isMoving = movingMapId === m.id;
                          return (
                            <div key={m.id} className="map-item-wrap">
                              <div
                                draggable
                                onDragStart={(e) => handleMapDragStart(e, m.id)}
                                className={`map-item ${isActive ? 'active' : ''} ${
                                  isMissing ? 'missing' : ''
                                }`}
                                onClick={() => onSelectMap(m)}
                                title={
                                  isMissing
                                    ? `图片缺失：${m.imagePath}（点击重新选择底图）`
                                    : `${m.imagePath}（可拖拽至其他地图册）`
                                }
                              >
                                {isMissing ? (
                                  <AlertCircle
                                    size={14}
                                    className="map-missing-icon"
                                  />
                                ) : (
                                  <span className="map-dot" />
                                )}

                                {isActive ? (
                                  <input
                                    type="text"
                                    className="map-name-input"
                                    value={m.name}
                                    onClick={(e) => e.stopPropagation()}
                                    onChange={(e) =>
                                      onRenameMap(m.id, e.target.value)
                                    }
                                  />
                                ) : (
                                  <span className="map-name-text">{m.name}</span>
                                )}

                                {isMissing && (
                                  <span className="missing-tag">缺图</span>
                                )}

                                {allAtlases.length > 1 && (
                                  <button
                                    type="button"
                                    className="icon-btn-move"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setMovingMapId(isMoving ? null : m.id);
                                    }}
                                    title="移动到其他地图册"
                                  >
                                    <FolderInput size={13} />
                                  </button>
                                )}

                                <button
                                  type="button"
                                  className="icon-btn-del"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    onDeleteMap(m.id);
                                  }}
                                  title="移除此地图"
                                >
                                  <Trash2 size={13} />
                                </button>
                              </div>

                              {isMoving && (
                                <div className="move-atlas-bar">
                                  <span>移至：</span>
                                  <select
                                    value={atlas.id}
                                    onChange={(e) => {
                                      const targetId = e.target.value;
                                      onMoveMapToAtlas(m.id, targetId);
                                      setCollapsedAtlases((prev) => ({
                                        ...prev,
                                        [targetId]: false,
                                      }));
                                      setMovingMapId(null);
                                    }}
                                  >
                                    {allAtlases.map((opt) => (
                                      <option key={opt.id} value={opt.id}>
                                        {opt.name}
                                      </option>
                                    ))}
                                  </select>
                                </div>
                              )}
                            </div>
                          );
                        })
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Active map marker list */}
      <div className="sidebar-header">
        <div className="sidebar-title">
          <span>地点列表</span>
          <span className="count-badge">
            {visibleCount} / {markers.length}
          </span>
        </div>
        <div className="sidebar-actions">
          <button
            type="button"
            className="btn btn-sm"
            disabled={!activeMap || markers.length === 0}
            onClick={() => onSetAllVisible(true)}
          >
            全显
          </button>
          <button
            type="button"
            className="btn btn-sm"
            disabled={!activeMap || markers.length === 0}
            onClick={() => onSetAllVisible(false)}
          >
            全隐
          </button>
        </div>
      </div>

      <div className="marker-list">
        {!activeMap ? (
          <div className="empty-list">请先选择或新建一张地图。</div>
        ) : markers.length === 0 ? (
          <div className="empty-list">
            当前地图还没有地点。
            <br />
            点击顶部「添加地点」即可在地图上落点标注。
          </div>
        ) : (
          markers.map((m) => {
            const shownNum = m.visible ? numMap[m.id] : m.index;
            return (
              <div
                key={m.id}
                className={`marker-row ${m.visible ? 'visible' : ''} ${
                  selectedMarkerId === m.id ? 'selected' : ''
                }`}
              >
                <input
                  type="checkbox"
                  checked={m.visible}
                  onChange={() => onToggleVisible(m.id)}
                  title={
                    m.visible ? '当前对玩家显示，点击隐藏' : '当前隐藏，点击向玩家开放'
                  }
                />
                <div
                  className="marker-badge"
                  onClick={() => onFocusMarker(m)}
                  title="点击在地图中定位此地点"
                >
                  {shownNum}
                </div>
                <input
                  ref={(el) => {
                    inputRefs.current[m.id] = el;
                  }}
                  type="text"
                  className="marker-name-input"
                  value={m.name}
                  placeholder="输入地点名称"
                  onChange={(e) => onRenameMarker(m.id, e.target.value)}
                />
                <button
                  type="button"
                  className="icon-btn-del"
                  onClick={() => onDeleteMarker(m.id)}
                  title="删除此地点"
                >
                  <Trash2 size={14} />
                </button>
              </div>
            );
          })
        )}
      </div>

      {options && (
        <div className="sidebar-options">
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
              <span className="opacity-val">{options.legendOpacity ?? 90}%</span>
            </div>
          </div>
          <div className="option-row option-row-static">
            <span>配色风格</span>
            <div className="theme-grid" role="group" aria-label="配色风格">
              {MAP_COLOR_THEME_LIST.map((t) => {
                const isActive = (options.colorTheme ?? 'parchment') === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    className={`theme-chip ${isActive ? 'active' : ''}`}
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
                    <span>{t.shortLabel}</span>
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
      )}

      {configPath && (
        <div className="cache-path-bar" title={`本地存档位置：${configPath}`}>
          存档位置：{configPath}
        </div>
      )}
    </aside>
  );
}
