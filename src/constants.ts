import type { BeautifyConfig, FontPreset, FontPresetMeta, ThemeId, ZenSchemeMeta } from './types';

export const APP_VERSION = typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : '1.11.1';

export const DEFAULT_SWITCH_ORDER: ThemeId[] = [
  'woodfish',
  'emerald-abyss',
  'velvet-crimson',
  'sakura-twilight',
  'cyber-grid',
];

export const ZEN_SCHEMES: ZenSchemeMeta[] = [
  { id: 'off', label: '关闭', description: '保持 Gemini 完整界面元素' },
  {
    id: 'clean',
    label: '轻度精简',
    description: '隐藏顶部「下载应用」「分享」与底部免责声明/推广文字，保留输入框完整底部留白',
  },
  { id: 'focus', label: '专注阅读', description: '在精简基础上，平时半透明淡化侧栏/顶栏与推荐卡片，悬停恢复' },
  { id: 'pure', label: '极致纯享', description: '收起侧边栏并居中对话，隐藏推荐卡片，顶栏平时隐身悬停浮现' },
  { id: 'cinema', label: '剧场宽屏', description: '纯享布局 + 对话区自动扩展至超宽视野，适合阅读长文与代码' },
];

export const CONFIG_STORAGE_KEY = 'gemini_aurora_beautify_config_v1';
export const WALLPAPER_STORAGE_KEY = 'gemini_aurora_beautify_wallpaper_v1';
export const GALLERY_STORAGE_KEY = 'gemini_aurora_beautify_gallery_v1';
export const TOC_CACHE_STORAGE_KEY = 'gemini_aurora_beautify_toc_cache_v1';

export const STYLE_ELEMENT_ID = 'gemini-aurora-beautify-style';
export const WALLPAPER_STYLE_ID = 'gemini-aurora-beautify-wallpaper';
export const BG_LAYER_ID = 'gemini-aurora-beautify-bg';
export const UI_HOST_ID = 'gemini-aurora-beautify-ui';
export const TOC_HOST_ID = 'gemini-aurora-beautify-toc';
export const HIDDEN_ATTR = 'data-ga-hidden';
export const DOWNLOAD_APP_HIDDEN_VALUE = 'download-app';
export const SHARE_HIDDEN_VALUE = 'share-button';
export const ACTIVE_CONV_ATTR = 'data-ga-active-conv';
export const STREAMING_ATTR = 'data-ga-streaming';
export const TOC_FLASH_ATTR = 'data-ga-toc-flash';
export const POWER_SAVE_ATTR = 'data-ga-paused';

export const IDB_NAME = 'gemini_aurora_beautify_db';
export const IDB_STORE = 'assets';
export const IDB_WALLPAPER_KEY = 'wallpaper';
export const IDB_GALLERY_KEY = 'wallpaper_gallery_v1';
export const MAX_WALLPAPER_PRESETS = 8;

export const CONFIG_LIMITS = {
  chatWidth: { min: 680, max: 1600, step: 20 },
  blurPx: { min: 0, max: 28, step: 1 },
  fontSize: { min: 13, max: 20, step: 1 },
  cardOpacity: { min: 30, max: 100, step: 5 },
  wallpaperDim: { min: 0, max: 90, step: 5 },
  fabTopPct: { min: 10, max: 90, step: 1 },
  lineHeight: { min: 1.4, max: 2.2, step: 0.05 },
  paragraphGap: { min: 4, max: 28, step: 2 },
  autoSwitchIntervalSec: { min: 5, max: 86400 },
} as const;

export const DEFAULT_CONFIG: BeautifyConfig = {
  enabled: true,
  theme: 'woodfish',
  chatWidth: 940,
  blurPx: 22,
  fontSize: 15,
  cardOpacity: 82,
  zenPreset: 'off',
  codeMathPolish: true,
  streamingGlow: true,
  miniToc: true,
  performanceMode: false,
  fabTopPct: 50,
  fontPreset: 'sans',
  lineHeight: 1.75,
  paragraphGap: 12,
  rainbowText: false,
  glowHalo: false,
  typingFx: false,
  mouseTrail: false,
  fxPalette: 'rainbow',
  wallpaperDim: 45,
  wallpaperReadingGuard: true,
  autoSwitch: {
    enabled: false,
    intervalSec: 60,
    order: [...DEFAULT_SWITCH_ORDER],
  },
};

export const FONT_STACK =
  '"Segoe UI Variable Text", "PingFang SC", "Microsoft YaHei UI", "Inter", system-ui, -apple-system, sans-serif';
export const MONO_FONT_STACK =
  '"Cascadia Code", "JetBrains Mono", "Fira Code", Consolas, monospace';

export const FONT_PRESETS: Record<FontPreset, FontPresetMeta> = {
  sans: {
    id: 'sans',
    label: '现代无衬线',
    description: '清晰通透 · 适合日常对话',
    sample: 'Aa 永',
    stack: FONT_STACK,
  },
  serif: {
    id: 'serif',
    label: '文艺衬线体',
    description: '书卷质感 · 适合长文阅读',
    sample: 'Aa 永',
    stack:
      '"Georgia", "Noto Serif CJK SC", "Source Han Serif SC", "Songti SC", "SimSun", "Times New Roman", serif',
  },
  mono: {
    id: 'mono',
    label: '极客等宽混排',
    description: '对齐锐利 · 适合技术文档',
    sample: 'Aa 01',
    stack:
      '"Cascadia Code", "JetBrains Mono", "Fira Code", "PingFang SC", "Microsoft YaHei UI", Consolas, monospace',
  },
};
