export const DEFAULT_ATLAS_ID = 'atlas_default';
export const DEFAULT_ATLAS_NAME = '默认地图册';

export interface MapAtlas {
  id: string;
  name: string;
}

export interface MapMarker {
  id: string;
  /** Stable creation number (1, 2, 3...) */
  index: number;
  name: string;
  /** Native image pixel coordinate X */
  x: number;
  /** Native image pixel coordinate Y */
  y: number;
  /** Whether this location is revealed to players */
  visible: boolean;
}

export type LegendFontSize = 'small' | 'medium' | 'large';

export type LegendPosition =
  | 'top-left'
  | 'top-center'
  | 'top-right'
  | 'middle-left'
  | 'middle-right'
  | 'bottom-left'
  | 'bottom-center'
  | 'bottom-right';

export type MapColorTheme = 'parchment' | 'crimson' | 'slate' | 'midnight';

export type UiTheme = 'textured' | 'clear' | 'night';

export interface MapViewOptions {
  showLegend: boolean;
  legendFontSize: LegendFontSize;
  /** Legend background opacity percentage (25..100), default 90 */
  legendOpacity: number;
  legendPosition: LegendPosition;
  colorTheme: MapColorTheme;
  sequentialNumbers: boolean;
  showHiddenInEditor: boolean;
}

export interface MapRecord {
  id: string;
  /** Atlas / module folder ID; defaults to DEFAULT_ATLAS_ID */
  atlasId: string;
  name: string;
  /** Real local OS path to the base map image */
  imagePath: string;
  /** Display filename of the base map image */
  imageName: string;
  width: number;
  height: number;
  markers: MapMarker[];
  options: MapViewOptions;
  /** Runtime status checked against local filesystem (not persisted to disk) */
  imageExists?: boolean;
}

export interface MapStoreData {
  version: 3;
  activeMapId: string | null;
  atlases: MapAtlas[];
  maps: MapRecord[];
}

export const DEFAULT_VIEW_OPTIONS: MapViewOptions = {
  showLegend: true,
  legendFontSize: 'small',
  legendOpacity: 90,
  legendPosition: 'top-left',
  colorTheme: 'parchment',
  sequentialNumbers: false,
  showHiddenInEditor: true,
};
