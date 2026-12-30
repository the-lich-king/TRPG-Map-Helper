import { useRef } from 'react';
import {
  Compass,
  Download,
  FolderOpen,
  ImagePlus,
  MapPinPlus,
  Save,
  SlidersHorizontal,
} from 'lucide-react';
import type { UiTheme } from '../types/map';

const UI_THEME_ITEMS: Array<{ id: UiTheme; label: string; title: string }> = [
  { id: 'textured', label: '质感', title: '质感风格（暖棕古铜）' },
  { id: 'clear', label: '清透', title: '清透风格（蓝白浅色）' },
  { id: 'night', label: '黑夜', title: '黑夜风格（深邃暗色）' },
];

interface TopBarProps {
  hasActiveMap: boolean;
  exportFormatLabel: string;
  uiTheme: UiTheme;
  isAddingMarker: boolean;
  isPickingImage: boolean;
  isStylePanelOpen: boolean;
  onToggleStylePanel: () => void;
  onChangeUiTheme: (theme: UiTheme) => void;
  onCreateNewMap: () => void;
  onReplaceBaseImage: () => void;
  onToggleAddMode: () => void;
  onExportMap: () => void;
  onExportJson: () => void;
  onImportJson: (file: File) => void;
}

export function TopBar({
  hasActiveMap,
  exportFormatLabel,
  uiTheme,
  isAddingMarker,
  isPickingImage,
  isStylePanelOpen,
  onToggleStylePanel,
  onChangeUiTheme,
  onCreateNewMap,
  onReplaceBaseImage,
  onToggleAddMode,
  onExportMap,
  onExportJson,
  onImportJson,
}: TopBarProps) {
  const jsonInputRef = useRef<HTMLInputElement>(null);

  return (
    <header className="topbar">
      <div className="topbar-left">
        <div className="brand">
          <div className="brand-icon">
            <Compass size={17} strokeWidth={2.2} />
          </div>
          <span className="brand-title">TRPG 动态探索地图</span>
          <span className="brand-ver">v1.1.1</span>
        </div>

        <div className="divider-v" />

        <button
          type="button"
          className="btn"
          disabled={isPickingImage}
          onClick={onCreateNewMap}
          title="从本地选择一张图片新建地图条目"
        >
          <ImagePlus size={15} />
          新建地图
        </button>

        {hasActiveMap && (
          <button
            type="button"
            className="btn btn-ghost"
            disabled={isPickingImage}
            onClick={onReplaceBaseImage}
            title="为当前地图重新指定本地底图文件"
          >
            更换底图
          </button>
        )}

        <button
          type="button"
          className={`btn ${isAddingMarker ? 'btn-active' : ''}`}
          disabled={!hasActiveMap}
          onClick={onToggleAddMode}
          title="开启后点击地图任意位置即可放置新地点"
        >
          <MapPinPlus size={15} />
          {isAddingMarker ? '取消落点' : '添加地点'}
        </button>
      </div>

      <div className="topbar-right">
        <div
          className="ui-theme-switcher"
          role="group"
          aria-label="网站配色风格"
          title="切换网站界面配色风格"
        >
          {UI_THEME_ITEMS.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`ui-theme-btn ${uiTheme === item.id ? 'active' : ''}`}
              title={item.title}
              onClick={() => onChangeUiTheme(item.id)}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="divider-v" />

        <button
          type="button"
          className="btn btn-ghost"
          onClick={onExportJson}
          title="导出全部地图与标记配置为 JSON 文件"
        >
          <Save size={15} />
          导出配置
        </button>

        <button
          type="button"
          className="btn btn-ghost"
          onClick={() => jsonInputRef.current?.click()}
          title="从 JSON 文件导入地图配置"
        >
          <FolderOpen size={15} />
          导入配置
        </button>

        <div className="divider-v" />

        <button
          type="button"
          className={`btn ${isStylePanelOpen ? 'btn-accent-active' : ''}`}
          onClick={onToggleStylePanel}
          title={isStylePanelOpen ? '收起右侧样式设置栏' : '展开右侧样式设置栏'}
        >
          <SlidersHorizontal size={15} />
          样式设置
        </button>

        <button
          type="button"
          className="btn btn-primary"
          disabled={!hasActiveMap}
          onClick={onExportMap}
          title={
            hasActiveMap
              ? `按底图原生分辨率与原格式（${exportFormatLabel}）导出`
              : '请先选择或新建一张地图'
          }
        >
          <Download size={15} />
          导出原图
        </button>
      </div>

      <input
        ref={jsonInputRef}
        type="file"
        accept=".json,application/json"
        style={{ display: 'none' }}
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onImportJson(f);
          e.target.value = '';
        }}
      />
    </header>
  );
}
