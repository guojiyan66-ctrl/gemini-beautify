import {
  APP_VERSION,
  CONFIG_LIMITS,
  DEFAULT_CONFIG,
  DEFAULT_SWITCH_ORDER,
  FONT_PRESETS,
  FONT_STACK,
  MAX_WALLPAPER_PRESETS,
  UI_HOST_ID,
  ZEN_SCHEMES,
} from '../constants';
import { formatIntervalLabel, sanitizeWallpaperDataUrl } from '../storage';
import { THEMES } from '../themes';
import type {
  BeautifyConfig,
  FontPreset,
  FxPalette,
  ThemeId,
  WallpaperLibraryState,
  ZenPreset,
} from '../types';
import { el } from './dom';
import { buildPanelCss } from './panel-styles';
import { formatBytes, processWallpaperFile } from './wallpaper';

export interface PanelController {
  mount(): void;
  toggleDrawer(): void;
  refreshTheme(): void;
  refreshWallpaperStatus(): void;
  refreshConfig(): void;
}

export interface PanelDependencies {
  getConfig(): BeautifyConfig;
  updateConfig(patch: Partial<BeautifyConfig>, options?: { deferSave?: boolean }): void;
  getWallpaper(): string;
  getWallpaperLibrary(): WallpaperLibraryState;
  addWallpaperToLibrary(input: {
    name: string;
    dataUrl: string;
    bytes: number;
  }): Promise<{ ok: boolean; reason?: 'invalid' | 'full'; via?: string }>;
  selectWallpaperFromLibrary(id: string | null): Promise<{ ok: boolean; via: string }>;
  bindWallpaperTheme(
    presetId: string,
    themeId: ThemeId | null
  ): Promise<{ ok: boolean; via: string }>;
  activatePresetWallpaperMode(): Promise<{ ok: boolean; via: string }>;
  removeWallpaperFromLibrary(id: string): Promise<{ ok: boolean; via: string }>;
  triggerNextThemeNow(): void;
}

interface ScenePresetDef {
  id: 'study' | 'glass' | 'aurora-fx';
  label: string;
  desc: string;
  patch: Partial<BeautifyConfig>;
}

const SCENE_PRESETS: ScenePresetDef[] = [
  {
    id: 'study',
    label: '专注学习',
    desc: '护眼底衬 · 零干扰',
    patch: {
      enabled: true,
      wallpaperReadingGuard: true,
      rainbowText: false,
      glowHalo: false,
      typingFx: false,
      mouseTrail: false,
      streamingGlow: true,
      codeMathPolish: true,
      miniToc: true,
      performanceMode: false,
      zenPreset: 'clean',
    },
  },
  {
    id: 'glass',
    label: '玻璃美学',
    desc: '通透壁纸 · 主题微光',
    patch: {
      enabled: true,
      wallpaperReadingGuard: false,
      rainbowText: false,
      glowHalo: true,
      typingFx: false,
      mouseTrail: false,
      streamingGlow: true,
      cardOpacity: 78,
      blurPx: 22,
      performanceMode: false,
      zenPreset: 'off',
    },
  },
  {
    id: 'aurora-fx',
    label: '炫彩演示',
    desc: '彩虹流光 · 粒子拖尾',
    patch: {
      enabled: true,
      wallpaperReadingGuard: false,
      rainbowText: true,
      glowHalo: true,
      typingFx: true,
      mouseTrail: true,
      streamingGlow: true,
      performanceMode: false,
      zenPreset: 'off',
    },
  },
];

function formatBlurReadout(val: number): string {
  if (val <= 0) return '关闭';
  return `${Math.round((val / CONFIG_LIMITS.blurPx.max) * 100)}%`;
}

export function createPanelController(deps: PanelDependencies): PanelController {
  let hostEl: HTMLDivElement | null = null;
  let uiStyleEl: HTMLStyleElement | null = null;
  let drawerEl: HTMLDivElement | null = null;
  let fabEl: HTMLButtonElement | null = null;
  let galleryBusy = false;
  let subwindows: HTMLDivElement[] = [];
  let controlId = 0;
  let statusElRef: HTMLDivElement | null = null;
  let refreshGalleryRef: (() => void) | null = null;
  let refreshRotationRef: (() => void) | null = null;
  let refreshTypoRef: (() => void) | null = null;
  let syncAllControlsRef: ((nextCfg: BeautifyConfig) => void) | null = null;
  let globalListenersAttached = false;

  function syncDrawerExpanded(): void {
    const isOpen = Boolean(drawerEl?.classList.contains('open'));
    fabEl?.setAttribute('aria-expanded', String(isOpen));
  }

  function closeDrawer(): void {
    for (const win of subwindows) win.classList.remove('open');
    drawerEl?.classList.remove('open');
    syncDrawerExpanded();
  }

  function bindSubwindow(
    win: HTMLDivElement,
    openBtn: HTMLButtonElement,
    closeBtn: HTMLButtonElement,
    onOpen: () => void
  ): void {
    openBtn.addEventListener('click', () => {
      win.classList.add('open');
      onOpen();
    });
    closeBtn.addEventListener('click', () => win.classList.remove('open'));
  }

  function attachGlobalCloseListeners(): void {
    if (globalListenersAttached) return;
    globalListenersAttached = true;

    window.addEventListener('keydown', (e) => {
      if (e.isComposing || e.key !== 'Escape') return;
      const top = subwindows.find((win) => win.classList.contains('open'));
      if (top) top.classList.remove('open');
      else closeDrawer();
    });

    window.addEventListener(
      'pointerdown',
      (e) => {
        if (!drawerEl?.classList.contains('open') || !hostEl) return;
        const path = typeof e.composedPath === 'function' ? e.composedPath() : [];
        if (path.includes(hostEl) || (e.target instanceof Node && hostEl.contains(e.target))) {
          return;
        }
        closeDrawer();
      },
      true
    );
  }

  function refreshTheme(): void {
    if (uiStyleEl) {
      uiStyleEl.textContent = buildPanelCss(deps.getConfig());
    }
  }

  function getActiveWallpaperLabel(): string {
    const lib = deps.getWallpaperLibrary();
    if (lib.auroraMode || !deps.getWallpaper()) {
      return '当前使用主题极光渐变背景';
    }
    const active = lib.activeId ? lib.presets.find((p) => p.id === lib.activeId) : null;
    if (active) return `当前壁纸：${active.name}`;
    return '当前已应用自定义预设壁纸';
  }

  function refreshWallpaperStatus(): void {
    if (statusElRef) {
      statusElRef.className = 'status';
      statusElRef.textContent = getActiveWallpaperLabel();
    }
    refreshGalleryRef?.();
    refreshRotationRef?.();
  }

  function refreshConfig(): void {
    syncAllControlsRef?.(deps.getConfig());
    refreshWallpaperStatus();
  }

  function makeSlider(
    labelText: string,
    min: number,
    max: number,
    step: number,
    formatValue: string | ((val: number) => string),
    getVal: () => number,
    onChange: (nextVal: number, deferSave: boolean) => void
  ): { row: HTMLDivElement; range: HTMLInputElement; sync: () => void } {
    const format = typeof formatValue === 'function' ? formatValue : (v: number) => `${v}${formatValue}`;
    const valSpan = el('span', { class: 'val' }, [format(getVal())]);
    const range = el('input', {
      id: `slider-${++controlId}`,
      type: 'range',
      min: String(min),
      max: String(max),
      step: String(step),
      value: String(getVal()),
    });
    let rafId = 0;
    let latestNum = getVal();
    const commitSliderValue = () => {
      rafId = 0;
      onChange(latestNum, true);
    };
    range.addEventListener('input', () => {
      const num = Number(range.value);
      valSpan.textContent = format(num);
      latestNum = num;
      if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
        if (!rafId) {
          rafId = window.requestAnimationFrame(commitSliderValue);
        }
      } else {
        onChange(num, true);
      }
    });
    range.addEventListener('change', () => {
      if (rafId && typeof window !== 'undefined' && typeof window.cancelAnimationFrame === 'function') {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
      const num = Number(range.value);
      valSpan.textContent = format(num);
      latestNum = num;
      onChange(num, false);
    });
    const row = el('div', { class: 'row' }, [
      el('div', { class: 'row-inline' }, [el('label', { for: range.id }, [labelText]), valSpan]),
      range,
    ]);
    const sync = () => {
      const current = getVal();
      range.value = String(current);
      valSpan.textContent = format(current);
    };
    return { row, range, sync };
  }

  function makeCheckbox(
    labelText: string,
    getChecked: () => boolean,
    onChange: (nextChecked: boolean) => void
  ): { row: HTMLDivElement; checkbox: HTMLInputElement; sync: () => void } {
    const checkbox = el('input', { id: `toggle-${++controlId}`, type: 'checkbox' });
    checkbox.checked = getChecked();
    checkbox.addEventListener('change', () => {
      onChange(checkbox.checked);
    });
    const row = el('div', { class: 'row-inline' }, [
      el('label', { for: checkbox.id }, [labelText]),
      checkbox,
    ]);
    const sync = () => {
      checkbox.checked = getChecked();
    };
    return { row, checkbox, sync };
  }

  function mount(): void {
    if (!document.body || document.getElementById(UI_HOST_ID)) return;

    const cfg = deps.getConfig();
    const clampedTopPct = Math.max(
      CONFIG_LIMITS.fabTopPct.min,
      Math.min(CONFIG_LIMITS.fabTopPct.max, cfg.fabTopPct)
    );
    const host = el('div', {
      id: UI_HOST_ID,
      style: {
        position: 'fixed',
        top: `${clampedTopPct}%`,
        right: '0',
        width: '0',
        height: '0',
        zIndex: '2147483640',
        fontFamily: FONT_STACK,
      },
    });
    hostEl = host;

    const shadow = host.attachShadow({ mode: 'open' });
    uiStyleEl = el('style', {}, [buildPanelCss(cfg)]);

    const fab = el(
      'button',
      {
        class: 'fab',
        title: '点击打开面板 · 上下拖拽可调位置',
        'aria-label': '打开或收起 Aurora 美化控制台',
        'aria-expanded': 'false',
      },
      ['✦']
    );
    fabEl = fab;
    const drawer = el('div', {
      class: 'drawer',
      role: 'dialog',
      'aria-label': 'Aurora 美化控制台',
    });
    drawerEl = drawer;

    const closeBtn = el('button', { class: 'close-btn', title: '收起', 'aria-label': '收起面板' }, [
      '✕',
    ]);
    const header = el('div', { class: 'header' }, [
      el('span', { class: 'title' }, ['✦ Aurora 美化控制台']),
      closeBtn,
    ]);

    const enabledToggle = makeCheckbox(
      '启用界面美化',
      () => deps.getConfig().enabled,
      (checked) => {
        deps.updateConfig({ enabled: checked });
        syncDependentControls();
        refreshTheme();
      }
    );

    const sceneGrid = el('div', { class: 'scene-grid' });
    const sceneButtons: Partial<Record<ScenePresetDef['id'], HTMLButtonElement>> = {};
    const syncSceneButtons = (current: BeautifyConfig) => {
      for (const scene of SCENE_PRESETS) {
        const matched = (Object.entries(scene.patch) as Array<[keyof BeautifyConfig, unknown]>).every(
          ([k, v]) => current[k] === v
        );
        const btn = sceneButtons[scene.id];
        if (btn) btn.className = `scene-btn${matched ? ' active' : ''}`;
      }
    };

    for (const scene of SCENE_PRESETS) {
      const btn = el(
        'button',
        {
          class: 'scene-btn',
          title: `${scene.label}：${scene.desc}`,
          onClick: () => {
            deps.updateConfig(scene.patch);
            refreshConfig();
            refreshTheme();
            setStatus(`已切换至「${scene.label}」场景`, 'ok');
          },
        },
        [
          el('span', { class: 'scene-name' }, [scene.label]),
          el('span', { class: 'scene-desc' }, [scene.desc]),
        ]
      );
      sceneButtons[scene.id] = btn;
      sceneGrid.appendChild(btn);
    }

    const codeMathToggle = makeCheckbox(
      '代码块与公式精修',
      () => deps.getConfig().codeMathPolish,
      (checked) => {
        deps.updateConfig({ codeMathPolish: checked });
        syncSceneButtons(deps.getConfig());
      }
    );

    const zenGrid = el('div', { class: 'zen-grid' });
    const currentZenScheme =
      ZEN_SCHEMES.find((s) => s.id === cfg.zenPreset) ?? ZEN_SCHEMES[0];
    const zenDescEl = el('div', { class: 'hint' }, [currentZenScheme.description]);
    const zenButtons: Partial<Record<ZenPreset, HTMLButtonElement>> = {};

    const syncZenButtons = (activeZen: ZenPreset) => {
      (Object.entries(zenButtons) as Array<[ZenPreset, HTMLButtonElement]>).forEach(([k, b]) => {
        const full = k === 'cinema' ? ' span-full' : '';
        b.className = `zen-btn${full}${k === activeZen ? ' active' : ''}`;
      });
      const zenMeta = ZEN_SCHEMES.find((s) => s.id === activeZen) ?? ZEN_SCHEMES[0];
      zenDescEl.textContent = zenMeta.description;
    };

    for (const scheme of ZEN_SCHEMES) {
      const full = scheme.id === 'cinema' ? ' span-full' : '';
      const btn = el(
        'button',
        {
          class: `zen-btn${full}${cfg.zenPreset === scheme.id ? ' active' : ''}`,
          title: scheme.description,
          onClick: () => {
            deps.updateConfig({ zenPreset: scheme.id });
            syncZenButtons(scheme.id);
            syncSceneButtons(deps.getConfig());
          },
        },
        [scheme.label]
      );
      zenButtons[scheme.id] = btn;
      zenGrid.appendChild(btn);
    }

    const rainbowTextToggle = makeCheckbox(
      '彩虹流光回复文字',
      () => deps.getConfig().rainbowText,
      (checked) => {
        deps.updateConfig({ rainbowText: checked });
        syncSceneButtons(deps.getConfig());
      }
    );

    const glowHaloToggle = makeCheckbox(
      '流光呼吸光环（侧栏/输入坞）',
      () => deps.getConfig().glowHalo,
      (checked) => {
        deps.updateConfig({ glowHalo: checked });
        syncSceneButtons(deps.getConfig());
      }
    );

    const typingFxToggle = makeCheckbox(
      '打字光点粒子与输入拖尾',
      () => deps.getConfig().typingFx,
      (checked) => {
        deps.updateConfig({ typingFx: checked });
        syncDependentControls();
      }
    );

    const mouseTrailToggle = makeCheckbox(
      '鼠标指针流光拖尾',
      () => deps.getConfig().mouseTrail,
      (checked) => {
        deps.updateConfig({ mouseTrail: checked });
        syncDependentControls();
      }
    );

    const streamingGlowToggle = makeCheckbox(
      'AI 输出中呼吸光效',
      () => deps.getConfig().streamingGlow,
      (checked) => {
        deps.updateConfig({ streamingGlow: checked });
        syncSceneButtons(deps.getConfig());
      }
    );

    const miniTocToggle = makeCheckbox(
      '长对话悬浮目录条',
      () => deps.getConfig().miniToc,
      (checked) => {
        deps.updateConfig({ miniToc: checked });
        syncSceneButtons(deps.getConfig());
      }
    );

    const performanceModeToggle = makeCheckbox(
      '流畅性能模式（关闭毛玻璃与 CSS 流光动画）',
      () => deps.getConfig().performanceMode,
      (checked) => {
        deps.updateConfig({ performanceMode: checked });
        syncDependentControls();
      }
    );

    const fxPaletteRow = el('div', { class: 'btn-row' });
    const paletteOptions: Array<{ id: FxPalette; label: string }> = [
      { id: 'rainbow', label: '七彩霓虹粒子' },
      { id: 'gold', label: '鎏金星尘粒子' },
    ];
    const paletteButtons: Partial<Record<FxPalette, HTMLButtonElement>> = {};
    for (const opt of paletteOptions) {
      const btn = el(
        'button',
        {
          class: `zen-btn${cfg.fxPalette === opt.id ? ' active' : ''}`,
          style: { flex: '1' },
          onClick: () => {
            deps.updateConfig({ fxPalette: opt.id });
            (Object.entries(paletteButtons) as Array<[FxPalette, HTMLButtonElement]>).forEach(
              ([k, b]) => {
                b.className = `zen-btn${k === opt.id ? ' active' : ''}`;
              }
            );
          },
        },
        [opt.label]
      );
      paletteButtons[opt.id] = btn;
      fxPaletteRow.appendChild(btn);
    }
    const paletteWrap = el('div', { class: 'palette-wrap' }, [
      el('label', {}, ['粒子配色']),
      fxPaletteRow,
    ]);

    const themeGrid = el('div', { class: 'theme-grid' });
    const themeButtons: Partial<Record<ThemeId, HTMLButtonElement>> = {};
    const syncThemeButtonsUI = (activeTheme: ThemeId) => {
      (Object.entries(themeButtons) as Array<[ThemeId, HTMLButtonElement]>).forEach(([k, b]) => {
        b.className = `theme-btn${k === activeTheme ? ' active' : ''}`;
      });
    };

    const selectTheme = (theme: ThemeId) => {
      if (galleryBusy || deps.getConfig().theme === theme) return;
      deps.updateConfig({ theme });
      syncThemeButtonsUI(theme);
      syncDependentControls();
      refreshTheme();
    };

    for (const [key, item] of Object.entries(THEMES) as Array<[ThemeId, (typeof THEMES)[ThemeId]]>) {
      const btn = el(
        'button',
        {
          class: `theme-btn${cfg.theme === key ? ' active' : ''}`,
          onClick: () => selectTheme(key),
        },
        [
          el('span', {
            class: 'swatch',
            style: {
              background: `linear-gradient(135deg, ${item.bg} 0%, ${item.accent} 58%, ${item.accentSecondary} 100%)`,
            },
          }),
          el('span', { class: 'theme-meta' }, [
            el('span', { class: 'theme-name' }, [item.name]),
            el('span', { class: 'theme-tag' }, [item.tag]),
          ]),
        ]
      );
      themeButtons[key] = btn;
      themeGrid.appendChild(btn);
    }

    const widthSlider = makeSlider(
      '对话区宽度',
      CONFIG_LIMITS.chatWidth.min,
      CONFIG_LIMITS.chatWidth.max,
      CONFIG_LIMITS.chatWidth.step,
      'px',
      () => deps.getConfig().chatWidth,
      (v, defer) => deps.updateConfig({ chatWidth: v }, { deferSave: defer })
    );
    const blurSlider = makeSlider(
      '毛玻璃模糊强度',
      CONFIG_LIMITS.blurPx.min,
      CONFIG_LIMITS.blurPx.max,
      CONFIG_LIMITS.blurPx.step,
      formatBlurReadout,
      () => deps.getConfig().blurPx,
      (v, defer) => {
        deps.updateConfig({ blurPx: v }, { deferSave: defer });
        syncSceneButtons(deps.getConfig());
      }
    );
    const blurHint = el('div', { class: 'hint', id: 'blur-mode-hint' });
    blurSlider.range.setAttribute('aria-describedby', blurHint.id);
    blurSlider.row.appendChild(blurHint);

    const opacitySlider = makeSlider(
      '卡片透明度',
      CONFIG_LIMITS.cardOpacity.min,
      CONFIG_LIMITS.cardOpacity.max,
      CONFIG_LIMITS.cardOpacity.step,
      '%',
      () => deps.getConfig().cardOpacity,
      (v, defer) => {
        deps.updateConfig({ cardOpacity: v }, { deferSave: defer });
        syncSceneButtons(deps.getConfig());
      }
    );
    const fontSlider = makeSlider(
      '正文字号',
      CONFIG_LIMITS.fontSize.min,
      CONFIG_LIMITS.fontSize.max,
      CONFIG_LIMITS.fontSize.step,
      'px',
      () => deps.getConfig().fontSize,
      (v, defer) => deps.updateConfig({ fontSize: v }, { deferSave: defer })
    );
    const dimSlider = makeSlider(
      '壁纸暗角与主题光晕',
      CONFIG_LIMITS.wallpaperDim.min,
      CONFIG_LIMITS.wallpaperDim.max,
      CONFIG_LIMITS.wallpaperDim.step,
      '%',
      () => deps.getConfig().wallpaperDim,
      (v, defer) => deps.updateConfig({ wallpaperDim: v }, { deferSave: defer })
    );
    const dimHint = el('div', { class: 'hint', id: 'wallpaper-dim-hint' });
    dimSlider.range.setAttribute('aria-describedby', dimHint.id);
    dimSlider.row.appendChild(dimHint);

    const readingGuard = makeCheckbox(
      '亮色壁纸阅读保护',
      () => deps.getConfig().wallpaperReadingGuard,
      (checked) => {
        deps.updateConfig({ wallpaperReadingGuard: checked });
        syncSceneButtons(deps.getConfig());
      }
    );
    const guardHint = el('div', { class: 'hint', id: 'wallpaper-guard-hint' }, [
      '开启后在壁纸上方为消息卡片与气泡垫入深色护眼底衬，防止浅色壁纸影响阅读对比度。',
    ]);
    readingGuard.checkbox.setAttribute('aria-describedby', guardHint.id);
    const guardRow = el('div', { class: 'row' }, [readingGuard.row, guardHint]);

    const syncDependentControls = () => {
      const current = deps.getConfig();
      const wallActive =
        current.enabled && !deps.getWallpaperLibrary().auroraMode && Boolean(deps.getWallpaper());
      dimSlider.sync();
      readingGuard.sync();
      dimSlider.range.disabled = !wallActive;
      readingGuard.checkbox.disabled = !wallActive;
      dimSlider.row.classList.toggle('is-disabled', !wallActive);
      guardRow.classList.toggle('is-disabled', !wallActive);
      dimHint.textContent = !current.enabled
        ? '启用界面美化后生效'
        : wallActive
          ? '调节边缘暗化与四角主题光晕，0% 关闭'
          : '仅对自定义壁纸生效，当前使用极光背景';

      const blurDisabled = !current.enabled || current.performanceMode;
      blurSlider.sync();
      blurSlider.range.disabled = blurDisabled;
      blurSlider.row.classList.toggle('is-disabled', blurDisabled);
      blurHint.textContent = !current.enabled
        ? '启用界面美化后生效'
        : current.performanceMode
          ? '已由流畅性能模式统一关闭毛玻璃'
          : '同步控制页面浮层、控制面板与悬浮目录的模糊度';

      const particlesActive = current.typingFx || current.mouseTrail;
      paletteWrap.classList.toggle('is-hidden', !particlesActive);

      syncSceneButtons(current);
    };

    const statusEl = el('div', { class: 'status', role: 'status', 'aria-live': 'polite' }, [
      getActiveWallpaperLabel(),
    ]);
    statusElRef = statusEl;

    const galleryStatusEl = el('div', { class: 'status', role: 'status', 'aria-live': 'polite' }, [
      `点击卡片一键切换，最多保存 ${MAX_WALLPAPER_PRESETS} 张壁纸预设`,
    ]);

    const setStatus = (msg: string, tone: 'neutral' | 'ok' | 'err' = 'neutral') => {
      statusEl.textContent = msg;
      statusEl.className = tone === 'neutral' ? 'status' : `status ${tone}`;
    };

    const setGalleryStatus = (msg: string, tone: 'neutral' | 'ok' | 'err' = 'neutral') => {
      galleryStatusEl.textContent = msg;
      galleryStatusEl.className = tone === 'neutral' ? 'status' : `status ${tone}`;
    };

    const fileInput = el('input', {
      type: 'file',
      accept: 'image/*',
      multiple: '',
      style: { display: 'none' },
    });
    const presetWallBtn = el('button', { class: 'btn' }, ['预设壁纸']);
    const auroraBgBtn = el('button', { class: 'btn' }, ['极光背景']);

    const galleryTitle = el('span', { class: 'title' }, [
      `预设壁纸 (0/${MAX_WALLPAPER_PRESETS})`,
    ]);
    const closeGalleryBtn = el('button', { class: 'back-btn', title: '返回控制台' }, ['← 返回']);
    const galleryAddBtn = el('button', { class: 'btn btn-accent', onClick: () => fileInput.click() }, [
      '+ 添加壁纸',
    ]);
    const autoSwitchMainCheck = el('input', {
      id: `toggle-${++controlId}`,
      type: 'checkbox',
    }) as HTMLInputElement;
    autoSwitchMainCheck.checked = deps.getConfig().autoSwitch.enabled;
    const autoSwitchOpenBtn = el('button', { class: 'btn-compact' }, ['顺序与时间']);
    const autoSwitchSummaryEl = el('div', { class: 'status' });
    const galleryAutoBar = el('div', { class: 'gallery-auto-bar' }, [
      el('div', { class: 'row-inline' }, [
        el('label', { for: autoSwitchMainCheck.id, style: { color: 'inherit', fontWeight: '600' } }, [
          '定时自动轮换',
        ]),
        el('div', { class: 'row-inline', style: { gap: '8px' } }, [
          autoSwitchOpenBtn,
          autoSwitchMainCheck,
        ]),
      ]),
      autoSwitchSummaryEl,
    ]);
    const galleryThemeBar = el('div', { class: 'gallery-theme-bar' });
    const galleryGrid = el('div', { class: 'gallery-grid' });

    const galleryWin = el('div', {
      class: 'gallery-win',
      role: 'dialog',
      'aria-label': '预设壁纸库',
    }, [
      el('div', { class: 'header' }, [closeGalleryBtn, galleryTitle]),
      el('div', { class: 'btn-row' }, [galleryAddBtn]),
      galleryThemeBar,
      galleryGrid,
      galleryStatusEl,
    ]);

    let pendingDeleteId: string | null = null;
    let pendingDeleteTimer: number | null = null;

    const clearPendingDelete = () => {
      if (pendingDeleteTimer !== null && typeof window !== 'undefined') {
        window.clearTimeout(pendingDeleteTimer);
        pendingDeleteTimer = null;
      }
      pendingDeleteId = null;
    };

    const syncGalleryControls = () => {
      galleryAddBtn.disabled = presetWallBtn.disabled = auroraBgBtn.disabled = galleryBusy;
      galleryGrid.inert = galleryThemeBar.inert = themeGrid.inert = galleryBusy;
    };

    const runGalleryMutation = async (action: () => Promise<void>) => {
      if (galleryBusy) return;
      galleryBusy = true;
      syncGalleryControls();
      try {
        await action();
      } catch (err) {
        const message = err instanceof Error ? err.message : '壁纸处理失败';
        setStatus(message, 'err');
        setGalleryStatus(message, 'err');
      } finally {
        galleryBusy = false;
        fileInput.value = '';
        refreshGalleryRef?.();
        refreshRotationRef?.();
      }
    };

    const refreshGallery = () => {
      syncGalleryControls();
      syncDependentControls();
      const lib = deps.getWallpaperLibrary();
      const isAuroraActive = lib.auroraMode || !deps.getWallpaper();

      presetWallBtn.textContent =
        lib.presets.length > 0 ? `预设壁纸 (${lib.presets.length})` : '预设壁纸';
      presetWallBtn.className = `btn${!isAuroraActive ? ' btn-accent' : ''}`;
      auroraBgBtn.className = `btn${isAuroraActive ? ' btn-accent' : ''}`;

      if (galleryWin.classList.contains('open')) renderGallery(lib);
    };

    const renderGallery = (lib: WallpaperLibraryState) => {
      const currentTheme = deps.getConfig().theme;
      galleryTitle.textContent = `预设壁纸 (${lib.presets.length}/${MAX_WALLPAPER_PRESETS})`;
      galleryThemeBar.textContent = '';

      for (const theme of Object.values(THEMES)) {
        const isCurrent = theme.id === currentTheme;
        const isBound = Boolean(
          Object.hasOwn(lib.themeBindings, theme.id) &&
            lib.presets.some((p) => p.id === lib.themeBindings[theme.id])
        );
        const chip = el(
          'button',
          {
            class: `gallery-theme-chip${isBound ? ' bound' : ''}${isCurrent ? ' active' : ''}`,
            title: `${theme.fullLabel}${isBound ? '（已匹配壁纸）' : '（未匹配壁纸）'}`,
            onClick: () => {
              if (galleryBusy) return;
              selectTheme(theme.id);
              setGalleryStatus(
                isBound
                  ? `已切换「${theme.fullLabel}」并自动应用匹配壁纸`
                  : `已切换「${theme.fullLabel}」（尚未单独匹配壁纸）`,
                'neutral'
              );
            },
          },
          [
            el('span', { class: 'gallery-theme-dot', style: { background: theme.accent } }),
            theme.shortLabel,
            isBound ? '✓' : '',
          ]
        );
        galleryThemeBar.appendChild(chip);
      }

      galleryGrid.textContent = '';

      if (lib.presets.length === 0) {
        galleryGrid.appendChild(
          el('div', { class: 'gallery-empty' }, [
            `暂无保存的壁纸预设。\n点击「+ 添加壁纸」可存入多张壁纸（最多 ${MAX_WALLPAPER_PRESETS} 张，支持多选），并为每个主题分别匹配。`,
          ])
        );
        return;
      }

      for (const preset of lib.presets) {
        const safeUrl = sanitizeWallpaperDataUrl(preset.dataUrl);
        if (!safeUrl) continue;
        const isActive = !lib.auroraMode && preset.id === lib.activeId;
        const boundTheme =
          (Object.entries(lib.themeBindings) as Array<[ThemeId, string | undefined]>).find(
            ([, pid]) => pid === preset.id
          )?.[0] ?? null;

        const isConfirmingDel = pendingDeleteId === preset.id;
        const delBtn = el(
          'button',
          {
            class: `gallery-del${isConfirmingDel ? ' confirming' : ''}`,
            title: isConfirmingDel ? '再次点击确认删除' : '从预设库删除',
            'aria-label': isConfirmingDel ? `确认删除 ${preset.name}` : `删除 ${preset.name}`,
            onClick: async (e: Event) => {
              e.stopPropagation();
              if (galleryBusy) return;
              if (pendingDeleteId !== preset.id) {
                clearPendingDelete();
                pendingDeleteId = preset.id;
                setGalleryStatus(`再次点击「确认?」将移除「${preset.name}」`, 'neutral');
                renderGallery(deps.getWallpaperLibrary());
                if (typeof window !== 'undefined') {
                  pendingDeleteTimer = window.setTimeout(() => {
                    pendingDeleteTimer = null;
                    if (pendingDeleteId === preset.id) {
                      pendingDeleteId = null;
                      if (galleryWin.classList.contains('open')) {
                        renderGallery(deps.getWallpaperLibrary());
                      }
                    }
                  }, 3000);
                }
                return;
              }
              clearPendingDelete();
              await runGalleryMutation(async () => {
                const res = await deps.removeWallpaperFromLibrary(preset.id);
                setStatus(getActiveWallpaperLabel(), 'neutral');
                setGalleryStatus(
                  res.ok ? `已移除「${preset.name}」` : '移除失败，请重试',
                  res.ok ? 'ok' : 'err'
                );
              });
            },
          },
          [isConfirmingDel ? '确认?' : '✕']
        );

        const bindSelect = el(
          'select',
          {
            class: `gallery-bind${boundTheme ? ' matched' : ''}`,
            title: '为此壁纸匹配对应主题',
            'aria-label': `为 ${preset.name} 匹配主题`,
            onPointerdown: (e: Event) => e.stopPropagation(),
            onClick: (e: Event) => e.stopPropagation(),
            onChange: async (e: Event) => {
              e.stopPropagation();
              await runGalleryMutation(async () => {
                const rawVal = (e.target as HTMLSelectElement).value;
                const nextTheme = Object.hasOwn(THEMES, rawVal) ? (rawVal as ThemeId) : null;
                const res = await deps.bindWallpaperTheme(preset.id, nextTheme);
                if (!res.ok) {
                  const message = nextTheme ? '匹配保存失败，请检查存储空间后重试' : '取消绑定保存失败';
                  setStatus(message, 'err');
                  setGalleryStatus(message, 'err');
                  return;
                }
                setStatus(getActiveWallpaperLabel(), 'neutral');
                setGalleryStatus(
                  nextTheme
                    ? `已为「${THEMES[nextTheme].fullLabel}」匹配「${preset.name}」`
                    : `已取消「${preset.name}」的主题绑定`,
                  'ok'
                );
              });
            },
          },
          [
            el('option', { value: '' }, ['未匹配主题']),
            ...Object.values(THEMES).map((theme) =>
              el('option', { value: theme.id }, [`匹配: ${theme.fullLabel}`])
            ),
          ]
        ) as HTMLSelectElement;
        bindSelect.value = boundTheme ?? '';

        const card = el(
          'div',
          {
            class: `gallery-card${isActive ? ' active' : ''}`,
            role: 'button',
            tabindex: '0',
            'aria-label': preset.name,
            'aria-pressed': String(isActive),
            onKeydown: (e: KeyboardEvent) => {
              if (e.target !== e.currentTarget || e.isComposing || e.repeat) return;
              if (e.key !== 'Enter' && e.key !== ' ') return;
              e.preventDefault();
              card.click();
            },
            onClick: async () => {
              clearPendingDelete();
              await runGalleryMutation(async () => {
                const res = await deps.selectWallpaperFromLibrary(preset.id);
                setStatus(
                  res.ok ? `已切换为「${preset.name}」` : '切换壁纸保存失败，请重试',
                  res.ok ? 'ok' : 'err'
                );
                setGalleryStatus(
                  res.ok ? `正在使用「${preset.name}」` : '本地保存失败，已临时应用',
                  res.ok ? 'ok' : 'err'
                );
              });
            },
          },
          [
            el('img', { class: 'gallery-thumb', src: safeUrl, alt: preset.name }),
            isActive ? el('span', { class: 'gallery-badge' }, ['使用中']) : null,
            delBtn,
            el('div', { class: 'gallery-meta' }, [
              el('span', { class: 'gallery-name' }, [preset.name]),
              el('span', { class: 'gallery-size' }, [formatBytes(preset.bytes)]),
            ]),
            bindSelect,
          ]
        );
        galleryGrid.appendChild(card);
      }
    };

    refreshGalleryRef = refreshGallery;
    refreshGallery();

    // Opening the wallpaper gallery lets users browse/upload without unexpectedly overwriting Aurora mode.
    bindSubwindow(galleryWin, presetWallBtn, closeGalleryBtn, () => {
      clearPendingDelete();
      renderGallery(deps.getWallpaperLibrary());
      setGalleryStatus(getActiveWallpaperLabel(), 'neutral');
    });

    auroraBgBtn.addEventListener('click', () => {
      void runGalleryMutation(async () => {
        const res = await deps.selectWallpaperFromLibrary(null);
        const message = res.ok
          ? '已切回主题极光渐变背景（预设壁纸已保留）'
          : '极光背景仅临时应用，保存失败';
        setStatus(message, res.ok ? 'ok' : 'err');
        setGalleryStatus(message, res.ok ? 'ok' : 'err');
      });
    });

    fileInput.addEventListener('change', async () => {
      const files = fileInput.files ? Array.from(fileInput.files) : [];
      if (files.length === 0) return;

      await runGalleryMutation(async () => {
        setStatus(`正在优化并存入 ${files.length} 张壁纸…`);
        setGalleryStatus(`正在处理 ${files.length} 张图片…`);

        let addedCount = 0;
        let lastDetail = '';
        let hitFull = false;

        for (const file of files) {
          const processed = await processWallpaperFile(file);
          const saveRes = await deps.addWallpaperToLibrary({
            name: file.name,
            dataUrl: processed.dataUrl,
            bytes: processed.finalBytes,
          });
          if (!saveRes.ok) {
            if (saveRes.reason === 'full') {
              hitFull = true;
              break;
            }
            setStatus('本地空间不足，壁纸仅临时预览（可先删除旧壁纸释放空间）', 'err');
            setGalleryStatus('本地空间不足，请先删除旧壁纸后重试', 'err');
            return;
          }
          addedCount += 1;
          lastDetail = processed.compressed
            ? `${formatBytes(processed.originalBytes)} → ${formatBytes(processed.finalBytes)}`
            : formatBytes(processed.finalBytes);
        }

        if (hitFull) {
          const fullMsg =
            addedCount > 0
              ? `已存入 ${addedCount} 张，预设库已达上限 (${MAX_WALLPAPER_PRESETS} 张)`
              : `预设库已满（最多 ${MAX_WALLPAPER_PRESETS} 张），请先删除旧壁纸`;
          setStatus(fullMsg, 'err');
          setGalleryStatus(fullMsg, 'err');
        } else if (addedCount === 1) {
          const okMsg = `壁纸已存入本地预设库并应用 (${lastDetail})`;
          setStatus(okMsg, 'ok');
          setGalleryStatus(okMsg, 'ok');
        } else if (addedCount > 1) {
          const multiMsg = `已批量存入 ${addedCount} 张壁纸至本地预设库`;
          setStatus(multiMsg, 'ok');
          setGalleryStatus(multiMsg, 'ok');
        }
      });
    });

    const syncAllControls = (nextCfg: BeautifyConfig) => {
      enabledToggle.sync();
      codeMathToggle.sync();
      rainbowTextToggle.sync();
      glowHaloToggle.sync();
      streamingGlowToggle.sync();
      miniTocToggle.sync();
      performanceModeToggle.sync();
      typingFxToggle.sync();
      mouseTrailToggle.sync();
      host.style.top = `${nextCfg.fabTopPct}%`;

      syncZenButtons(nextCfg.zenPreset);

      (Object.entries(paletteButtons) as Array<[FxPalette, HTMLButtonElement]>).forEach(
        ([k, b]) => {
          b.className = `zen-btn${k === nextCfg.fxPalette ? ' active' : ''}`;
        }
      );

      syncThemeButtonsUI(nextCfg.theme);

      widthSlider.sync();
      blurSlider.sync();
      opacitySlider.sync();
      fontSlider.sync();
      syncDependentControls();
      refreshTypoRef?.();
    };
    syncAllControlsRef = syncAllControls;

    const closeRotationBtn = el('button', { class: 'back-btn', title: '返回控制台' }, ['← 返回']);
    const rotEnableCheck = el('input', {
      id: `toggle-${++controlId}`,
      type: 'checkbox',
    }) as HTMLInputElement;
    const rotIntervalGrid = el('div', { class: 'rotation-intervals' });
    const rotCustomNum = el('input', {
      type: 'number',
      min: '1',
      class: 'rot-num',
      value: '1',
      'aria-label': '自定义轮换数值',
    }) as HTMLInputElement;
    const rotCustomUnit = el(
      'select',
      { class: 'rot-unit', 'aria-label': '自定义轮换时间单位' },
      [
        el('option', { value: '1' }, ['秒']),
        el('option', { value: '60' }, ['分钟']),
        el('option', { value: '3600' }, ['小时']),
      ]
    ) as HTMLSelectElement;
    const rotCustomApplyBtn = el('button', { class: 'btn-compact' }, ['应用']);
    const rotOrderList = el('div', { class: 'rotation-list' });
    const rotResetBtn = el('button', { class: 'btn' }, ['恢复默认顺序']);
    const rotNextNowBtn = el('button', { class: 'btn btn-accent' }, ['立即切下一套']);
    const rotStatusEl = el('div', { class: 'status', role: 'status', 'aria-live': 'polite' }, [
      '开启后按顺序定时切换主题及对应匹配壁纸',
    ]);

    const setRotStatus = (msg: string, tone: 'neutral' | 'ok' | 'err' = 'neutral') => {
      rotStatusEl.textContent = msg;
      rotStatusEl.className = tone === 'neutral' ? 'status' : `status ${tone}`;
    };

    const rotationWin = el('div', {
      class: 'rotation-win',
      role: 'dialog',
      'aria-label': '自动轮换设置',
    }, [
      el('div', { class: 'header' }, [closeRotationBtn, el('span', { class: 'title' }, ['自动轮换设置'])]),
      el('div', { class: 'row-inline' }, [
        el('label', { for: rotEnableCheck.id, style: { color: 'inherit' } }, ['开启定时自动轮换']),
        rotEnableCheck,
      ]),
      el('div', { class: 'row' }, [
        el('label', {}, ['切换时间间隔']),
        rotIntervalGrid,
        el('div', { class: 'rotation-custom' }, [
          el('span', { class: 'hint' }, ['自定义:']),
          rotCustomNum,
          rotCustomUnit,
          rotCustomApplyBtn,
        ]),
      ]),
      el('div', { class: 'row', style: { flex: '1', minHeight: '0' } }, [
        el('label', {}, ['自定义切换顺序（勾选参与 · 上下调整）']),
        rotOrderList,
      ]),
      el('div', { class: 'btn-row' }, [rotResetBtn, rotNextNowBtn]),
      rotStatusEl,
    ]);

    const INTERVAL_PRESETS = [
      { sec: 15, label: '15秒' },
      { sec: 30, label: '30秒' },
      { sec: 60, label: '1分钟' },
      { sec: 300, label: '5分钟' },
      { sec: 900, label: '15分钟' },
      { sec: 3600, label: '1小时' },
    ];

    const syncCustomIntervalInputs = (sec: number) => {
      if (sec >= 3600 && sec % 3600 === 0) {
        rotCustomNum.value = String(sec / 3600);
        rotCustomUnit.value = '3600';
      } else if (sec >= 60 && sec % 60 === 0) {
        rotCustomNum.value = String(sec / 60);
        rotCustomUnit.value = '60';
      } else {
        rotCustomNum.value = String(sec);
        rotCustomUnit.value = '1';
      }
    };

    const updateAutoSwitch = (patch: Partial<BeautifyConfig['autoSwitch']>) => {
      const current = deps.getConfig().autoSwitch;
      deps.updateConfig({
        autoSwitch: {
          ...current,
          ...patch,
        },
      });
      renderRotation();
    };

    const renderRotation = () => {
      const auto = deps.getConfig().autoSwitch;
      autoSwitchMainCheck.checked = auto.enabled;
      rotEnableCheck.checked = auto.enabled;
      const intervalLabel = formatIntervalLabel(auto.intervalSec);
      autoSwitchSummaryEl.textContent = auto.enabled
        ? `运行中 · 每 ${intervalLabel}切换 · ${auto.order.length} 套参与`
        : `未开启 · 间隔 ${intervalLabel} · ${auto.order.length} 套顺序`;

      if (!rotationWin.classList.contains('open')) return;
      const lib = deps.getWallpaperLibrary();
      rotIntervalGrid.textContent = '';
      for (const preset of INTERVAL_PRESETS) {
        const pill = el(
          'button',
          {
            class: `zen-btn${auto.intervalSec === preset.sec ? ' active' : ''}`,
            onClick: () => {
              updateAutoSwitch({ intervalSec: preset.sec });
              setRotStatus(`切换间隔已设为 ${preset.label}`, 'ok');
            },
          },
          [preset.label]
        );
        rotIntervalGrid.appendChild(pill);
      }
      syncCustomIntervalInputs(auto.intervalSec);

      rotOrderList.textContent = '';
      const allThemeIds = Object.keys(THEMES) as ThemeId[];
      const disabledThemes = allThemeIds.filter((id) => !auto.order.includes(id));
      const displayIds = [...auto.order, ...disabledThemes];

      displayIds.forEach((themeId) => {
        const theme = THEMES[themeId];
        const enabledIdx = auto.order.indexOf(themeId);
        const isIncluded = enabledIdx !== -1;
        const hasBoundWall = Boolean(
          Object.hasOwn(lib.themeBindings, themeId) &&
            lib.presets.some((p) => p.id === lib.themeBindings[themeId])
        );

        const includeCheck = el('input', { id: `rotate-${themeId}`, type: 'checkbox' });
        includeCheck.checked = isIncluded;
        includeCheck.addEventListener('change', () => {
          if (includeCheck.checked) {
            if (!auto.order.includes(themeId)) {
              updateAutoSwitch({ order: [...auto.order, themeId] });
              setRotStatus(`已将「${theme.fullLabel}」加入轮换`, 'ok');
            }
          } else {
            if (auto.order.length <= 1) {
              includeCheck.checked = true;
              setRotStatus('至少需要保留 1 个主题参与轮换', 'err');
              return;
            }
            updateAutoSwitch({ order: auto.order.filter((id) => id !== themeId) });
            setRotStatus(`已将「${theme.fullLabel}」移出轮换`);
          }
        });

        const moveItem = (delta: -1 | 1) => {
          if (enabledIdx === -1) return;
          const targetIdx = enabledIdx + delta;
          if (targetIdx < 0 || targetIdx >= auto.order.length) return;
          const nextOrder = [...auto.order];
          const [moved] = nextOrder.splice(enabledIdx, 1);
          nextOrder.splice(targetIdx, 0, moved);
          updateAutoSwitch({ order: nextOrder });
          setRotStatus(`已调整「${theme.fullLabel}」至第 ${targetIdx + 1} 位`, 'ok');
        };

        const upBtn = el(
          'button',
          {
            class: 'rot-move',
            title: '上移',
            'aria-label': `上移 ${theme.fullLabel}`,
            onClick: () => moveItem(-1),
          },
          ['↑']
        ) as HTMLButtonElement;
        const downBtn = el(
          'button',
          {
            class: 'rot-move',
            title: '下移',
            'aria-label': `下移 ${theme.fullLabel}`,
            onClick: () => moveItem(1),
          },
          ['↓']
        ) as HTMLButtonElement;
        upBtn.disabled = !isIncluded || enabledIdx === 0;
        downBtn.disabled = !isIncluded || enabledIdx === auto.order.length - 1;

        const row = el('div', { class: `rotation-item${isIncluded ? '' : ' off'}` }, [
          includeCheck,
          el('span', { class: 'rotation-rank' }, [isIncluded ? `#${enabledIdx + 1}` : '--']),
          el('span', { class: 'gallery-theme-dot', style: { background: theme.accent } }),
          el('label', { class: 'rotation-item-name', for: includeCheck.id }, [theme.fullLabel]),
          el('span', { class: 'rotation-item-tag' }, [hasBoundWall ? '已配壁纸' : '极光']),
          upBtn,
          downBtn,
        ]);
        rotOrderList.appendChild(row);
      });
    };

    refreshRotationRef = renderRotation;
    renderRotation();

    autoSwitchMainCheck.addEventListener('change', () => {
      updateAutoSwitch({ enabled: autoSwitchMainCheck.checked });
    });
    rotEnableCheck.addEventListener('change', () => {
      updateAutoSwitch({ enabled: rotEnableCheck.checked });
      setRotStatus(
        rotEnableCheck.checked
          ? `定时轮换已开启（每 ${formatIntervalLabel(deps.getConfig().autoSwitch.intervalSec)}）`
          : '定时轮换已暂停',
        rotEnableCheck.checked ? 'ok' : 'neutral'
      );
    });
    bindSubwindow(rotationWin, autoSwitchOpenBtn, closeRotationBtn, renderRotation);
    rotCustomApplyBtn.addEventListener('click', () => {
      const val = Number(rotCustomNum.value);
      const unit = Number(rotCustomUnit.value) || 1;
      if (!Number.isFinite(val) || val <= 0) {
        setRotStatus('请输入大于 0 的有效时间', 'err');
        return;
      }
      const clampedSec = Math.max(
        CONFIG_LIMITS.autoSwitchIntervalSec.min,
        Math.min(CONFIG_LIMITS.autoSwitchIntervalSec.max, Math.round(val * unit))
      );
      updateAutoSwitch({ intervalSec: clampedSec });
      setRotStatus(
        `已应用自定义间隔：${formatIntervalLabel(clampedSec)}（最小 ${CONFIG_LIMITS.autoSwitchIntervalSec.min} 秒）`,
        'ok'
      );
    });
    rotResetBtn.addEventListener('click', () => {
      updateAutoSwitch({ order: [...DEFAULT_SWITCH_ORDER] });
      setRotStatus('已恢复默认 5 主题轮换顺序', 'ok');
    });
    rotNextNowBtn.addEventListener('click', () => {
      deps.triggerNextThemeNow();
      setRotStatus(`已切换至「${THEMES[deps.getConfig().theme].fullLabel}」`, 'ok');
    });

    // Inline font picker & collapsible fine spacing inside Tab 2 (eliminates redundant modal subwindows).
    const typoFontList = el('div', { class: 'typo-fonts' });
    const typoFontBtns: Partial<Record<FontPreset, HTMLButtonElement>> = {};
    const spacingFoldMeta = el('span', { class: 'fold-meta' });
    const spacingResetBtn = el('button', { class: 'btn-compact' }, ['恢复默认间距']);

    const lineHeightSlider = makeSlider(
      '正文行高比例',
      CONFIG_LIMITS.lineHeight.min,
      CONFIG_LIMITS.lineHeight.max,
      CONFIG_LIMITS.lineHeight.step,
      '×',
      () => deps.getConfig().lineHeight,
      (v, defer) => {
        deps.updateConfig({ lineHeight: Math.round(v * 100) / 100 }, { deferSave: defer });
        renderTypo();
      }
    );
    const paragraphGapSlider = makeSlider(
      '段落垂直间距',
      CONFIG_LIMITS.paragraphGap.min,
      CONFIG_LIMITS.paragraphGap.max,
      CONFIG_LIMITS.paragraphGap.step,
      'px',
      () => deps.getConfig().paragraphGap,
      (v, defer) => {
        deps.updateConfig({ paragraphGap: Math.round(v) }, { deferSave: defer });
        renderTypo();
      }
    );

    const renderTypo = () => {
      const cfgNow = deps.getConfig();
      spacingFoldMeta.textContent = `行高 ${cfgNow.lineHeight}× · 段距 ${cfgNow.paragraphGap}px`;

      (Object.entries(typoFontBtns) as Array<[FontPreset, HTMLButtonElement]>).forEach(
        ([fid, btn]) => {
          btn.className = `typo-font-card${fid === cfgNow.fontPreset ? ' active' : ''}`;
        }
      );

      lineHeightSlider.sync();
      paragraphGapSlider.sync();
    };

    const FONT_SHORT_LABELS: Record<FontPreset, string> = {
      sans: '现代无衬线',
      serif: '文艺衬线体',
      mono: '极客等宽',
    };

    for (const preset of Object.values(FONT_PRESETS)) {
      const btn = el(
        'button',
        {
          class: `typo-font-card${deps.getConfig().fontPreset === preset.id ? ' active' : ''}`,
          title: `${preset.label} · ${preset.description}`,
          onClick: () => {
            deps.updateConfig({ fontPreset: preset.id });
            renderTypo();
          },
        },
        [
          el(
            'span',
            { class: 'typo-font-sample', style: { fontFamily: preset.stack } },
            [preset.sample]
          ),
          el('span', { class: 'typo-font-label' }, [FONT_SHORT_LABELS[preset.id]]),
        ]
      );
      typoFontBtns[preset.id] = btn;
      typoFontList.appendChild(btn);
    }

    const spacingFold = el('details', { class: 'fold' }, [
      el('summary', { class: 'fold-summary' }, [
        el('span', {}, ['精细行高与段距']),
        spacingFoldMeta,
      ]),
      el('div', { class: 'fold-body' }, [
        lineHeightSlider.row,
        paragraphGapSlider.row,
        el('div', { class: 'row-inline', style: { justifyContent: 'flex-end' } }, [spacingResetBtn]),
      ]),
    ]);

    refreshTypoRef = renderTypo;
    renderTypo();

    spacingResetBtn.addEventListener('click', () => {
      deps.updateConfig({
        lineHeight: DEFAULT_CONFIG.lineHeight,
        paragraphGap: DEFAULT_CONFIG.paragraphGap,
      });
      renderTypo();
    });

    // 2-step confirmation for destructive reset to prevent accidental wipe.
    let resetArmed = false;
    let resetArmTimer: number | null = null;
    const disarmReset = () => {
      if (resetArmTimer !== null && typeof window !== 'undefined') {
        window.clearTimeout(resetArmTimer);
        resetArmTimer = null;
      }
      resetArmed = false;
      resetConfigBtn.textContent = '恢复默认设置';
      resetConfigBtn.className = 'btn-compact';
    };

    const resetConfigBtn = el(
      'button',
      {
        class: 'btn-compact',
        onClick: () => {
          if (!resetArmed) {
            resetArmed = true;
            resetConfigBtn.textContent = '再次点击确认恢复';
            resetConfigBtn.className = 'btn-compact btn-danger-confirm';
            if (typeof window !== 'undefined') {
              resetArmTimer = window.setTimeout(disarmReset, 3000);
            }
            return;
          }
          disarmReset();
          deps.updateConfig({ ...DEFAULT_CONFIG });
          refreshConfig();
          refreshTheme();
          setStatus('已恢复默认美化配置（保留当前壁纸）', 'ok');
        },
      },
      ['恢复默认设置']
    );

    type TabId = 'themes' | 'layout' | 'effects';
    let activeTab: TabId = 'themes';
    const tabDefs: Array<{ id: TabId; label: string }> = [
      { id: 'themes', label: '主题壁纸' },
      { id: 'layout', label: '质感排版' },
      { id: 'effects', label: '沉浸特效' },
    ];
    const tabBar = el('div', { class: 'tab-bar', role: 'tablist' });
    const tabButtons: Partial<Record<TabId, HTMLButtonElement>> = {};

    const tabPanels: Record<TabId, HTMLDivElement> = {
      themes: el('div', { class: 'tab-panel active', role: 'tabpanel' }, [
        el('div', { class: 'section' }, [
          el('div', { class: 'section-title' }, ['一键场景预设']),
          sceneGrid,
        ]),
        el('div', { class: 'section' }, [
          el('div', { class: 'section-title' }, ['审美主题与壁纸']),
          themeGrid,
          el('div', { class: 'btn-row' }, [presetWallBtn, auroraBgBtn, fileInput]),
          statusEl,
          galleryAutoBar,
        ]),
        el('div', { class: 'section' }, [
          el('div', { class: 'section-title' }, ['壁纸对比度与护眼']),
          dimSlider.row,
          guardRow,
        ]),
      ]),
      layout: el('div', { class: 'tab-panel', role: 'tabpanel' }, [
        el('div', { class: 'section' }, [
          el('div', { class: 'section-title' }, ['版面与玻璃材质']),
          widthSlider.row,
          blurSlider.row,
          opacitySlider.row,
          fontSlider.row,
        ]),
        el('div', { class: 'section' }, [
          el('div', { class: 'section-title' }, ['阅读字体与间距']),
          typoFontList,
          spacingFold,
        ]),
        el('div', { class: 'section' }, [
          el('div', { class: 'section-title' }, ['阅读辅助']),
          codeMathToggle.row,
          miniTocToggle.row,
        ]),
      ]),
      effects: el('div', { class: 'tab-panel', role: 'tabpanel' }, [
        el('div', { class: 'section' }, [
          el('div', { class: 'section-title' }, ['沉浸布局模式']),
          zenGrid,
          zenDescEl,
        ]),
        el('div', { class: 'section' }, [
          el('div', { class: 'section-title' }, ['性能总闸']),
          performanceModeToggle.row,
          el('div', { class: 'hint' }, ['同时停用呼吸动画，降低 Canvas 绘制频率并减少粒子与拖尾。']),
        ]),
        el('div', { class: 'section' }, [
          el('div', { class: 'section-title' }, ['动态装饰']),
          streamingGlowToggle.row,
          rainbowTextToggle.row,
          glowHaloToggle.row,
          typingFxToggle.row,
          mouseTrailToggle.row,
          paletteWrap,
        ]),
      ]),
    };

    const setActiveTab = (nextTab: TabId) => {
      activeTab = nextTab;
      (Object.entries(tabButtons) as Array<[TabId, HTMLButtonElement]>).forEach(([id, btn]) => {
        const selected = id === activeTab;
        btn.className = `tab-btn${selected ? ' active' : ''}`;
        btn.setAttribute('aria-selected', String(selected));
      });
      (Object.entries(tabPanels) as Array<[TabId, HTMLDivElement]>).forEach(([id, panel]) => {
        panel.className = `tab-panel${id === activeTab ? ' active' : ''}`;
      });
    };

    for (const def of tabDefs) {
      const selected = def.id === activeTab;
      const btn = el(
        'button',
        {
          class: `tab-btn${selected ? ' active' : ''}`,
          role: 'tab',
          'aria-selected': String(selected),
          onClick: () => setActiveTab(def.id),
        },
        [def.label]
      );
      tabButtons[def.id] = btn;
      tabBar.appendChild(btn);
    }

    const tabBody = el('div', { class: 'tab-body' }, [
      tabPanels.themes,
      tabPanels.layout,
      tabPanels.effects,
    ]);

    const footer = el('div', { class: 'drawer-footer' }, [
      el('span', { class: 'version-tag' }, [`v${APP_VERSION}`]),
      resetConfigBtn,
    ]);

    drawer.append(
      header,
      enabledToggle.row,
      tabBar,
      tabBody,
      footer,
      galleryWin,
      rotationWin
    );

    let dragActive = false;
    let dragMoved = false;
    let suppressNextClick = false;
    let dragStartY = 0;
    let dragStartPct = clampedTopPct;
    let currentDragPct = clampedTopPct;

    fab.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      dragActive = true;
      dragMoved = false;
      dragStartY = e.clientY;
      dragStartPct = deps.getConfig().fabTopPct;
      currentDragPct = dragStartPct;
      if (typeof fab.setPointerCapture === 'function') {
        try {
          fab.setPointerCapture(e.pointerId);
        } catch {
          // ignore pointer capture issues
        }
      }
    });

    fab.addEventListener('pointermove', (e) => {
      if (!dragActive) return;
      const dy = e.clientY - dragStartY;
      if (!dragMoved && Math.abs(dy) > 4) {
        dragMoved = true;
        fab.classList.add('dragging');
      }
      if (!dragMoved) return;
      const viewportH = Math.max(240, window.innerHeight || 800);
      const rawPct = Math.round(dragStartPct + (dy / viewportH) * 100);
      currentDragPct = Math.max(
        CONFIG_LIMITS.fabTopPct.min,
        Math.min(CONFIG_LIMITS.fabTopPct.max, rawPct)
      );
      host.style.top = `${currentDragPct}%`;
    });

    const finishFabDrag = () => {
      if (!dragActive) return;
      dragActive = false;
      fab.classList.remove('dragging');
      if (dragMoved) {
        suppressNextClick = true;
        deps.updateConfig({ fabTopPct: currentDragPct });
      }
    };

    fab.addEventListener('pointerup', finishFabDrag);
    fab.addEventListener('pointercancel', finishFabDrag);

    fab.addEventListener('click', () => {
      if (suppressNextClick) {
        suppressNextClick = false;
        return;
      }
      toggleDrawer();
    });
    closeBtn.addEventListener('click', closeDrawer);

    // Rotation overlays the gallery, so Escape dismisses it first.
    subwindows = [rotationWin, galleryWin];
    syncDependentControls();
    shadow.append(uiStyleEl, fab, drawer);
    (document.body || document.documentElement).appendChild(host);
    attachGlobalCloseListeners();
  }

  function toggleDrawer(): void {
    if (drawerEl?.classList.contains('open')) {
      closeDrawer();
    } else {
      drawerEl?.classList.add('open');
      syncDrawerExpanded();
    }
  }

  return { mount, toggleDrawer, refreshTheme, refreshWallpaperStatus, refreshConfig };
}
