export type ThemeId =
  | 'woodfish'
  | 'emerald-abyss'
  | 'velvet-crimson'
  | 'sakura-twilight'
  | 'cyber-grid';

export type ZenPreset = 'off' | 'clean' | 'focus' | 'pure' | 'cinema';

export type FxPalette = 'rainbow' | 'gold';

export type FontPreset = 'sans' | 'serif' | 'mono';

export interface FontPresetMeta {
  id: FontPreset;
  label: string;
  description: string;
  sample: string;
  stack: string;
}

export interface ZenSchemeMeta {
  id: ZenPreset;
  label: string;
  description: string;
}

export interface ThemePreset {
  id: ThemeId;
  name: string;
  shortLabel: string;
  fullLabel: string;
  tag: string;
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

export interface AutoSwitchConfig {
  enabled: boolean;
  intervalSec: number;
  order: ThemeId[];
}

export interface BeautifyConfig {
  enabled: boolean;
  theme: ThemeId;
  chatWidth: number;
  blurPx: number;
  fontSize: number;
  cardOpacity: number;
  zenPreset: ZenPreset;
  codeMathPolish: boolean;
  streamingGlow: boolean;
  miniToc: boolean;
  performanceMode: boolean;
  fabTopPct: number;
  fontPreset: FontPreset;
  lineHeight: number;
  paragraphGap: number;
  rainbowText: boolean;
  glowHalo: boolean;
  typingFx: boolean;
  mouseTrail: boolean;
  fxPalette: FxPalette;
  wallpaperDim: number;
  wallpaperReadingGuard: boolean;
  autoSwitch: AutoSwitchConfig;
}

export interface WallpaperPreset {
  id: string;
  name: string;
  dataUrl: string;
  bytes: number;
  createdAt: number;
}

export interface WallpaperLibraryState {
  updatedAt?: number;
  presets: WallpaperPreset[];
  activeId: string | null;
  themeBindings: Partial<Record<ThemeId, string>>;
  auroraMode: boolean;
}

export interface StorageBackend {
  get<T>(key: string): T | null;
  set<T>(key: string, value: T): void;
}
