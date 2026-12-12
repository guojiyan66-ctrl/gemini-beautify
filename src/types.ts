export type ThemeId =
  | 'woodfish'
  | 'emerald-abyss'
  | 'velvet-crimson'
  | 'sakura-twilight'
  | 'cyber-grid'
  | 'ivory-silk'
  | 'matcha-paper';

export type ThemeMode = 'dark' | 'light';

export type ZenPreset = 'off' | 'clean' | 'focus' | 'pure' | 'cinema';

export type FxPalette = 'rainbow' | 'gold';

export interface ZenSchemeMeta {
  id: ZenPreset;
  label: string;
  description: string;
}

export interface ThemePreset {
  id: ThemeId;
  name: string;
  tag: string;
  mode: ThemeMode;
  bg: string;
  backdrop: string;
  surface: string;
  surfaceElevated: string;
  userBubble: string;
  modelCard: string;
  border: string;
  borderHover: string;
  borderGlow: string;
  text: string;
  textMuted: string;
  accent: string;
  accentSecondary: string;
  inlineCodeBg: string;
  inlineCodeText: string;
  codeBg: string;
  specular: string;
  shadow: string;
}

export interface BeautifyConfig {
  enabled: boolean;
  theme: ThemeId;
  chatWidth: number;
  blurPx: number;
  fontSize: number;
  cardOpacity: number;
  zenPreset: ZenPreset;
  hideDownloadApp: boolean;
  rainbowText: boolean;
  glowHalo: boolean;
  typingFx: boolean;
  mouseTrail: boolean;
  fxPalette: FxPalette;
  wallpaperDim: number;
}

export interface FullState {
  config: BeautifyConfig;
  wallpaperDataUrl: string;
}

export interface StorageBackend {
  get<T>(key: string): T | null;
  set<T>(key: string, value: T): void;
  remove?(key: string): void;
}
