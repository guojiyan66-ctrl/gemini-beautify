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

export function createPanelController(deps: PanelDependencies): PanelController {
  let hostEl: HTMLDivElement | null = null;
  let uiStyleEl: HTMLStyleElement | null = null;
  let drawerEl: HTMLDivElement | null = null;
  let galleryBusy = false;
  let galleryWinRef: HTMLDivElement | null = null;
  let rotationWinRef: HTMLDivElement | null = null;
  let fontWinRef: HTMLDivElement | null = null;
  let spacingWinRef: HTMLDivElement | null = null;
  let statusElRef: HTMLDivElement | null = null;
  let refreshGalleryRef: (() => void) | null = null;
  let refreshRotationRef: (() => void) | null = null;
  let refreshTypoRef: (() => void) | null = null;
  let syncAllControlsRef: ((nextCfg: BeautifyConfig) => void) | null = null;
  let globalListenersAttached = false;

  function attachGlobalCloseListeners(): void {
    if (globalListenersAttached) return;
    globalListenersAttached = true;

    window.addEventListener('keydown', (e) => {
      if (e.isComposing) return;
      if (e.key === 'Escape') {
        if (rotationWinRef?.classList.contains('open')) {
          rotationWinRef.classList.remove('open');
          return;
        }
        if (galleryWinRef?.classList.contains('open')) {
          galleryWinRef.classList.remove('open');
          return;
        }
        if (fontWinRef?.classList.contains('open')) {
          fontWinRef.classList.remove('open');
          return;
        }
        if (spacingWinRef?.classList.contains('open')) {
          spacingWinRef.classList.remove('open');
          return;
        }
        if (drawerEl?.classList.contains('open')) {
          drawerEl.classList.remove('open');
        }
      }
    });

    window.addEventListener(
      'pointerdown',
      (e) => {
        if (!drawerEl?.classList.contains('open') || !hostEl) return;
        const path = typeof e.composedPath === 'function' ? e.composedPath() : [];
        if (path.includes(hostEl) || (e.target instanceof Node && hostEl.contains(e.target))) {
          return;
        }
        rotationWinRef?.classList.remove('open');
        galleryWinRef?.classList.remove('open');
        fontWinRef?.classList.remove('open');
        spacingWinRef?.classList.remove('open');
        drawerEl.classList.remove('open');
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
    unit: string,
    getVal: () => number,
    onChange: (nextVal: number, deferSave: boolean) => void
  ): { row: HTMLDivElement; sync: () => void } {
    const valSpan = el('span', { class: 'val' }, [`${getVal()}${unit}`]);
    const range = el('input', {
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
      valSpan.textContent = `${num}${unit}`;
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
      valSpan.textContent = `${num}${unit}`;
      latestNum = num;
      onChange(num, false);
    });
    const row = el('div', { class: 'row' }, [
      el('div', { class: 'row-inline' }, [el('label', {}, [labelText]), valSpan]),
      range,
    ]);
    const sync = () => {
      const current = getVal();
      range.value = String(current);
      valSpan.textContent = `${current}${unit}`;
    };
    return { row, sync };
  }

  function makeCheckbox(
    labelText: string,
    getChecked: () => boolean,
    onChange: (nextChecked: boolean) => void
  ): { row: HTMLDivElement; sync: () => void } {
    const checkbox = el('input', { type: 'checkbox' });
    checkbox.checked = getChecked();
    checkbox.addEventListener('change', () => {
      onChange(checkbox.checked);
    });
    const row = el('div', { class: 'row-inline' }, [el('label', {}, [labelText]), checkbox]);
    const sync = () => {
      checkbox.checked = getChecked();
    };
    return { row, sync };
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

    const fab = el('button', { class: 'fab', title: '点击打开面板 · 上下拖拽可调位置' }, [
      '✦',
    ]);
    const drawer = el('div', { class: 'drawer' });
    drawerEl = drawer;

    const closeBtn = el('button', { class: 'close-btn', title: '收起' }, ['✕']);
    const header = el('div', { class: 'header' }, [
      el('span', { class: 'title' }, [`✦ Aurora 美化控制台 v${APP_VERSION}`]),
      closeBtn,
    ]);

    const enabledToggle = makeCheckbox(
      '启用界面美化',
      () => deps.getConfig().enabled,
      (checked) => {
        deps.updateConfig({ enabled: checked });
        refreshTheme();
      }
    );

    const codeMathToggle = makeCheckbox(
      '代码块与公式精修',
      () => deps.getConfig().codeMathPolish,
      (checked) => {
        deps.updateConfig({ codeMathPolish: checked });
      }
    );

    const zenGrid = el('div', { class: 'zen-grid' });
    const currentZenScheme =
      ZEN_SCHEMES.find((s) => s.id === cfg.zenPreset) ?? ZEN_SCHEMES[0];
    const zenDescEl = el('div', { class: 'hint' }, [currentZenScheme.description]);
    const zenButtons: Partial<Record<ZenPreset, HTMLButtonElement>> = {};

    for (const scheme of ZEN_SCHEMES) {
      const btn = el(
        'button',
        {
          class: `zen-btn${cfg.zenPreset === scheme.id ? ' active' : ''}`,
          title: scheme.description,
          onClick: () => {
            deps.updateConfig({ zenPreset: scheme.id });
            (Object.entries(zenButtons) as Array<[ZenPreset, HTMLButtonElement]>).forEach(
              ([k, b]) => {
                b.className = `zen-btn${k === scheme.id ? ' active' : ''}`;
              }
            );
            zenDescEl.textContent = scheme.description;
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
      }
    );

    const glowHaloToggle = makeCheckbox(
      '流光旋转光环（侧栏/输入坞）',
      () => deps.getConfig().glowHalo,
      (checked) => {
        deps.updateConfig({ glowHalo: checked });
      }
    );

    const typingFxToggle = makeCheckbox(
      '打字光点粒子与输入拖尾',
      () => deps.getConfig().typingFx,
      (checked) => {
        deps.updateConfig({ typingFx: checked });
      }
    );

    const mouseTrailToggle = makeCheckbox(
      '鼠标指针流光拖尾',
      () => deps.getConfig().mouseTrail,
      (checked) => {
        deps.updateConfig({ mouseTrail: checked });
      }
    );

    const streamingGlowToggle = makeCheckbox(
      'AI 输出中呼吸光效',
      () => deps.getConfig().streamingGlow,
      (checked) => {
        deps.updateConfig({ streamingGlow: checked });
      }
    );

    const miniTocToggle = makeCheckbox(
      '长对话悬浮目录条',
      () => deps.getConfig().miniToc,
      (checked) => {
        deps.updateConfig({ miniToc: checked });
      }
    );

    const performanceModeToggle = makeCheckbox(
      '流畅性能模式（关闭全部磨砂与流光动画）',
      () => deps.getConfig().performanceMode,
      (checked) => {
        deps.updateConfig({ performanceMode: checked });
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

    const themeGrid = el('div', { class: 'theme-grid' });
    const themeButtons: Partial<Record<ThemeId, HTMLButtonElement>> = {};
    for (const [key, item] of Object.entries(THEMES) as Array<[ThemeId, (typeof THEMES)[ThemeId]]>) {
      const btn = el(
        'button',
        {
          class: `theme-btn${cfg.theme === key ? ' active' : ''}`,
          onClick: () => {
            if (galleryBusy) return;
            deps.updateConfig({ theme: key });
            (Object.entries(themeButtons) as Array<[ThemeId, HTMLButtonElement]>).forEach(
              ([k, b]) => {
                b.className = `theme-btn${k === key ? ' active' : ''}`;
              }
            );
            refreshTheme();
          },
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
      '毛玻璃模糊度',
      CONFIG_LIMITS.blurPx.min,
      CONFIG_LIMITS.blurPx.max,
      CONFIG_LIMITS.blurPx.step,
      'px',
      () => deps.getConfig().blurPx,
      (v, defer) => deps.updateConfig({ blurPx: v }, { deferSave: defer })
    );
    const opacitySlider = makeSlider(
      '卡片透明度',
      CONFIG_LIMITS.cardOpacity.min,
      CONFIG_LIMITS.cardOpacity.max,
      CONFIG_LIMITS.cardOpacity.step,
      '%',
      () => deps.getConfig().cardOpacity,
      (v, defer) => deps.updateConfig({ cardOpacity: v }, { deferSave: defer })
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
      '壁纸融色暗角',
      CONFIG_LIMITS.wallpaperDim.min,
      CONFIG_LIMITS.wallpaperDim.max,
      CONFIG_LIMITS.wallpaperDim.step,
      '%',
      () => deps.getConfig().wallpaperDim,
      (v, defer) => deps.updateConfig({ wallpaperDim: v }, { deferSave: defer })
    );

    const statusEl = el('div', { class: 'status' }, [getActiveWallpaperLabel()]);
    statusElRef = statusEl;

    const galleryStatusEl = el('div', { class: 'status' }, [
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
      `✦ 预设壁纸 (0/${MAX_WALLPAPER_PRESETS})`,
    ]);
    const closeGalleryBtn = el('button', { class: 'close-btn', title: '返回控制台' }, ['✕']);
    const galleryAddBtn = el('button', { class: 'btn btn-accent', onClick: () => fileInput.click() }, [
      '+ 添加壁纸',
    ]);
    const autoSwitchMainCheck = el('input', {
      type: 'checkbox',
    }) as HTMLInputElement;
    autoSwitchMainCheck.checked = deps.getConfig().autoSwitch.enabled;
    const autoSwitchOpenBtn = el('button', { class: 'btn-compact' }, ['顺序与时间']);
    const autoSwitchSummaryEl = el('div', { class: 'status' });
    const galleryAutoBar = el('div', { class: 'gallery-auto-bar' }, [
      el('div', { class: 'row-inline' }, [
        el('label', { class: 'row-inline', style: { cursor: 'pointer', gap: '6px', color: 'inherit' } }, [
          autoSwitchMainCheck,
          '定时自动轮换',
        ]),
        autoSwitchOpenBtn,
      ]),
      autoSwitchSummaryEl,
    ]);
    const galleryThemeBar = el('div', { class: 'gallery-theme-bar' });
    const galleryGrid = el('div', { class: 'gallery-grid' });

    const galleryWin = el('div', { class: 'gallery-win' }, [
      el('div', { class: 'header' }, [galleryTitle, closeGalleryBtn]),
      el('div', { class: 'btn-row' }, [galleryAddBtn]),
      galleryAutoBar,
      galleryThemeBar,
      galleryGrid,
      galleryStatusEl,
    ]);
    galleryWinRef = galleryWin;

    const THEME_SHORT_NAMES: Record<ThemeId, string> = {
      woodfish: '彩云',
      'emerald-abyss': '翡翠',
      'velvet-crimson': '绯夜',
      'sakura-twilight': '樱夜',
      'cyber-grid': '赛博',
    };

    const THEME_FULL_NAMES: Record<ThemeId, string> = {
      woodfish: '彩云流光',
      'emerald-abyss': '翡翠极昼',
      'velvet-crimson': '绯夜魅影',
      'sakura-twilight': '樱吹雪夜',
      'cyber-grid': '赛博霓虹',
    };

    const syncThemeButtonsUI = (activeTheme: ThemeId) => {
      (Object.entries(themeButtons) as Array<[ThemeId, HTMLButtonElement]>).forEach(([k, b]) => {
        b.className = `theme-btn${k === activeTheme ? ' active' : ''}`;
      });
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

    const renderGallery = () => {
      syncGalleryControls();
      const lib = deps.getWallpaperLibrary();
      const currentTheme = deps.getConfig().theme;
      const isAuroraActive = lib.auroraMode || !deps.getWallpaper();

      presetWallBtn.textContent =
        lib.presets.length > 0 ? `预设壁纸 (${lib.presets.length})` : '预设壁纸';
      presetWallBtn.className = `btn${!isAuroraActive ? ' btn-accent' : ''}`;
      auroraBgBtn.className = `btn${isAuroraActive ? ' btn-accent' : ''}`;

      galleryTitle.textContent = `✦ 预设壁纸 (${lib.presets.length}/${MAX_WALLPAPER_PRESETS})`;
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
            title: `${THEME_FULL_NAMES[theme.id]}${isBound ? '（已匹配壁纸）' : '（未匹配壁纸）'}`,
            onClick: () => {
              if (galleryBusy) return;
              deps.updateConfig({ theme: theme.id });
              syncThemeButtonsUI(theme.id);
              refreshTheme();
              renderGallery();
              setStatus(getActiveWallpaperLabel(), 'neutral');
              setGalleryStatus(
                isBound
                  ? `已切换「${THEME_FULL_NAMES[theme.id]}」并自动应用匹配壁纸`
                  : `已切换「${THEME_FULL_NAMES[theme.id]}」（尚未单独匹配壁纸）`,
                'neutral'
              );
            },
          },
          [
            el('span', { class: 'gallery-theme-dot', style: { background: theme.accent } }),
            THEME_SHORT_NAMES[theme.id],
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

        const delBtn = el(
          'button',
          {
            class: 'gallery-del',
            title: '从预设库删除',
            onClick: async (e: Event) => {
              e.stopPropagation();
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
          ['✕']
        );

        const bindSelect = el(
          'select',
          {
            class: `gallery-bind${boundTheme ? ' matched' : ''}`,
            title: '为此壁纸匹配对应主题',
            onPointerdown: (e: Event) => e.stopPropagation(),
            onClick: (e: Event) => e.stopPropagation(),
            onChange: async (e: Event) => {
              e.stopPropagation();
              await runGalleryMutation(async () => {
                const rawVal = (e.target as HTMLSelectElement).value;
                const nextTheme = Object.hasOwn(THEMES, rawVal) ? (rawVal as ThemeId) : null;
                const res = await deps.bindWallpaperTheme(preset.id, nextTheme);
                if (!res.ok) {
                  const message = nextTheme ? '匹配保存失败' : '取消绑定保存失败';
                  setStatus(message, 'err');
                  setGalleryStatus(message, 'err');
                  return;
                }
                setStatus(getActiveWallpaperLabel(), 'neutral');
                setGalleryStatus(
                  nextTheme
                    ? `已为「${THEME_FULL_NAMES[nextTheme]}」匹配「${preset.name}」`
                    : `已取消「${preset.name}」的主题绑定`,
                  'ok'
                );
              });
            },
          },
          [
            el('option', { value: '' }, ['未匹配主题']),
            ...Object.values(THEMES).map((theme) =>
              el('option', { value: theme.id }, [`匹配: ${THEME_FULL_NAMES[theme.id]}`])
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
            onClick: async () => {
              await runGalleryMutation(async () => {
                const res = await deps.selectWallpaperFromLibrary(preset.id);
                setStatus(
                  res.ok ? `已切换为「${preset.name}」` : '切换壁纸失败',
                  res.ok ? 'ok' : 'err'
                );
                setGalleryStatus(
                  res.ok ? `正在使用「${preset.name}」` : '持久化失败，已临时应用',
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

    refreshGalleryRef = renderGallery;
    renderGallery();

    presetWallBtn.addEventListener('click', () => {
      galleryWin.classList.add('open');
      void runGalleryMutation(async () => {
        const res = await deps.activatePresetWallpaperMode();
        const message = res.ok ? getActiveWallpaperLabel() : '启用预设壁纸保存失败';
        setStatus(message, res.ok ? 'neutral' : 'err');
        setGalleryStatus(message, res.ok ? 'neutral' : 'err');
      });
    });
    closeGalleryBtn.addEventListener('click', () => {
      galleryWin.classList.remove('open');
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
        let lastVia = '';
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
            setStatus('壁纸已临时预览，但存储写入失败', 'err');
            setGalleryStatus('存储写入失败', 'err');
            return;
          }
          addedCount += 1;
          lastVia = saveRes.via ?? '';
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
          const okMsg = `壁纸已存入预设库并应用 (${lastDetail}, ${lastVia})`;
          setStatus(okMsg, 'ok');
          setGalleryStatus(okMsg, 'ok');
        } else if (addedCount > 1) {
          const multiMsg = `已批量存入 ${addedCount} 张壁纸 (${lastVia})`;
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

      (Object.entries(zenButtons) as Array<[ZenPreset, HTMLButtonElement]>).forEach(([k, b]) => {
        b.className = `zen-btn${k === nextCfg.zenPreset ? ' active' : ''}`;
      });
      const zenMeta = ZEN_SCHEMES.find((s) => s.id === nextCfg.zenPreset) ?? ZEN_SCHEMES[0];
      zenDescEl.textContent = zenMeta.description;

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
      dimSlider.sync();
      refreshRotationRef?.();
      refreshTypoRef?.();
    };
    syncAllControlsRef = syncAllControls;

    const closeRotationBtn = el('button', { class: 'close-btn', title: '返回预设壁纸' }, ['✕']);
    const rotEnableCheck = el('input', { type: 'checkbox' }) as HTMLInputElement;
    const rotIntervalGrid = el('div', { class: 'rotation-intervals' });
    const rotCustomNum = el('input', {
      type: 'number',
      min: '1',
      class: 'rot-num',
      value: '1',
    }) as HTMLInputElement;
    const rotCustomUnit = el('select', { class: 'rot-unit' }, [
      el('option', { value: '1' }, ['秒']),
      el('option', { value: '60' }, ['分钟']),
      el('option', { value: '3600' }, ['小时']),
    ]) as HTMLSelectElement;
    const rotCustomApplyBtn = el('button', { class: 'btn-compact' }, ['应用']);
    const rotOrderList = el('div', { class: 'rotation-list' });
    const rotResetBtn = el('button', { class: 'btn' }, ['恢复默认顺序']);
    const rotNextNowBtn = el('button', { class: 'btn btn-accent' }, ['立即切下一套']);
    const rotStatusEl = el('div', { class: 'status' }, [
      '开启后按顺序定时切换主题及对应匹配壁纸',
    ]);

    const setRotStatus = (msg: string, tone: 'neutral' | 'ok' | 'err' = 'neutral') => {
      rotStatusEl.textContent = msg;
      rotStatusEl.className = tone === 'neutral' ? 'status' : `status ${tone}`;
    };

    const rotationWin = el('div', { class: 'rotation-win' }, [
      el('div', { class: 'header' }, [el('span', { class: 'title' }, ['✦ 自动轮换设置']), closeRotationBtn]),
      el('label', { class: 'row-inline', style: { cursor: 'pointer', color: 'inherit' } }, [
        el('span', {}, ['开启定时自动轮换']),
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
    rotationWinRef = rotationWin;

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
      const cfgNow = deps.getConfig();
      const auto = cfgNow.autoSwitch;
      const lib = deps.getWallpaperLibrary();

      autoSwitchMainCheck.checked = auto.enabled;
      rotEnableCheck.checked = auto.enabled;
      const intervalLabel = formatIntervalLabel(auto.intervalSec);
      autoSwitchSummaryEl.textContent = auto.enabled
        ? `运行中 · 每 ${intervalLabel}切换 · ${auto.order.length} 套参与`
        : `未开启 · 间隔 ${intervalLabel} · ${auto.order.length} 套顺序`;

      rotIntervalGrid.textContent = '';
      for (const preset of INTERVAL_PRESETS) {
        const pill = el(
          'button',
          {
            class: `zen-btn${auto.intervalSec === preset.sec ? ' active' : ''}`,
            onClick: () => {
              updateAutoSwitch({ intervalSec: preset.sec });
              syncCustomIntervalInputs(preset.sec);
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

        const includeCheck = el('input', { type: 'checkbox' }) as HTMLInputElement;
        includeCheck.checked = isIncluded;
        includeCheck.addEventListener('change', () => {
          if (includeCheck.checked) {
            if (!auto.order.includes(themeId)) {
              updateAutoSwitch({ order: [...auto.order, themeId] });
              setRotStatus(`已将「${THEME_FULL_NAMES[themeId]}」加入轮换`, 'ok');
            }
          } else {
            if (auto.order.length <= 1) {
              includeCheck.checked = true;
              setRotStatus('至少需要保留 1 个主题参与轮换', 'err');
              return;
            }
            updateAutoSwitch({ order: auto.order.filter((id) => id !== themeId) });
            setRotStatus(`已将「${THEME_FULL_NAMES[themeId]}」移出轮换`);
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
          setRotStatus(`已调整「${THEME_FULL_NAMES[themeId]}」至第 ${targetIdx + 1} 位`, 'ok');
        };

        const upBtn = el(
          'button',
          { class: 'rot-move', title: '上移', onClick: () => moveItem(-1) },
          ['↑']
        ) as HTMLButtonElement;
        const downBtn = el(
          'button',
          { class: 'rot-move', title: '下移', onClick: () => moveItem(1) },
          ['↓']
        ) as HTMLButtonElement;
        upBtn.disabled = !isIncluded || enabledIdx === 0;
        downBtn.disabled = !isIncluded || enabledIdx === auto.order.length - 1;

        const row = el('div', { class: `rotation-item${isIncluded ? '' : ' off'}` }, [
          includeCheck,
          el('span', { class: 'rotation-rank' }, [isIncluded ? `#${enabledIdx + 1}` : '--']),
          el('span', { class: 'gallery-theme-dot', style: { background: theme.accent } }),
          el('span', { class: 'rotation-item-name' }, [THEME_FULL_NAMES[themeId]]),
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
    autoSwitchOpenBtn.addEventListener('click', () => {
      renderRotation();
      rotationWin.classList.add('open');
    });
    closeRotationBtn.addEventListener('click', () => {
      rotationWin.classList.remove('open');
    });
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
        `已应用自定义间隔：${formatIntervalLabel(clampedSec)}（最小 5 秒）`,
        'ok'
      );
    });
    rotResetBtn.addEventListener('click', () => {
      updateAutoSwitch({ order: [...DEFAULT_SWITCH_ORDER] });
      setRotStatus('已恢复默认 5 主题轮换顺序', 'ok');
    });
    rotNextNowBtn.addEventListener('click', () => {
      deps.triggerNextThemeNow();
      renderRotation();
      setRotStatus(`已切换至「${THEME_FULL_NAMES[deps.getConfig().theme]}」`, 'ok');
    });

    const fontOpenBtn = el('button', { class: 'btn-compact' }, ['选择字体']);
    const fontSummaryEl = el('div', { class: 'status' });
    const fontLaunchBar = el('div', { class: 'typo-launch-bar' }, [
      el('div', { class: 'row-inline' }, [
        el('span', { style: { fontSize: '12px', fontWeight: '600' } }, ['阅读字体风格']),
        fontOpenBtn,
      ]),
      fontSummaryEl,
    ]);

    const spacingOpenBtn = el('button', { class: 'btn-compact' }, ['调整间距']);
    const spacingSummaryEl = el('div', { class: 'status' });
    const spacingLaunchBar = el('div', { class: 'typo-launch-bar' }, [
      el('div', { class: 'row-inline' }, [
        el('span', { style: { fontSize: '12px', fontWeight: '600' } }, ['间距与阅读排版']),
        spacingOpenBtn,
      ]),
      spacingSummaryEl,
    ]);

    const closeFontBtn = el('button', { class: 'close-btn', title: '返回控制台' }, ['✕']);
    const closeSpacingBtn = el('button', { class: 'close-btn', title: '返回控制台' }, ['✕']);
    const typoFontList = el('div', { class: 'typo-fonts' });
    const fontResetBtn = el('button', { class: 'btn' }, ['恢复默认字体']);
    const spacingResetBtn = el('button', { class: 'btn' }, ['恢复默认间距']);
    const typoFontBtns: Partial<Record<FontPreset, HTMLButtonElement>> = {};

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
      const activeFontMeta = Object.hasOwn(FONT_PRESETS, cfgNow.fontPreset)
        ? FONT_PRESETS[cfgNow.fontPreset]
        : FONT_PRESETS.sans;
      fontSummaryEl.textContent = `${activeFontMeta.label} · ${activeFontMeta.description}`;
      spacingSummaryEl.textContent = `行高 ${cfgNow.lineHeight}× · 段落间距 ${cfgNow.paragraphGap}px`;

      (Object.entries(typoFontBtns) as Array<[FontPreset, HTMLButtonElement]>).forEach(
        ([fid, btn]) => {
          btn.className = `typo-font-card${fid === cfgNow.fontPreset ? ' active' : ''}`;
        }
      );

      lineHeightSlider.sync();
      paragraphGapSlider.sync();
    };

    for (const preset of Object.values(FONT_PRESETS)) {
      const btn = el(
        'button',
        {
          class: `typo-font-card${deps.getConfig().fontPreset === preset.id ? ' active' : ''}`,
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
          el('span', { class: 'theme-meta' }, [
            el('span', { class: 'theme-name' }, [preset.label]),
            el('span', { class: 'theme-tag' }, [preset.description]),
          ]),
        ]
      );
      typoFontBtns[preset.id] = btn;
      typoFontList.appendChild(btn);
    }

    const fontWin = el('div', { class: 'font-win' }, [
      el('div', { class: 'header' }, [
        el('span', { class: 'title' }, ['✦ 阅读字体风格']),
        closeFontBtn,
      ]),
      el('div', { class: 'row', style: { flex: '1' } }, [
        el('label', {}, ['选择正文阅读字体（代码块与公式保持独立）']),
        typoFontList,
      ]),
      el('div', { class: 'btn-row' }, [fontResetBtn]),
    ]);
    fontWinRef = fontWin;

    const spacingWin = el('div', { class: 'spacing-win' }, [
      el('div', { class: 'header' }, [
        el('span', { class: 'title' }, ['✦ 间距与阅读排版']),
        closeSpacingBtn,
      ]),
      el('div', { class: 'row', style: { flex: '1', gap: '14px' } }, [
        lineHeightSlider.row,
        paragraphGapSlider.row,
      ]),
      el('div', { class: 'btn-row' }, [spacingResetBtn]),
    ]);
    spacingWinRef = spacingWin;

    refreshTypoRef = renderTypo;
    renderTypo();

    fontOpenBtn.addEventListener('click', () => {
      renderTypo();
      fontWin.classList.add('open');
    });
    closeFontBtn.addEventListener('click', () => {
      fontWin.classList.remove('open');
    });
    fontResetBtn.addEventListener('click', () => {
      deps.updateConfig({ fontPreset: DEFAULT_CONFIG.fontPreset });
      renderTypo();
    });

    spacingOpenBtn.addEventListener('click', () => {
      renderTypo();
      spacingWin.classList.add('open');
    });
    closeSpacingBtn.addEventListener('click', () => {
      spacingWin.classList.remove('open');
    });
    spacingResetBtn.addEventListener('click', () => {
      deps.updateConfig({
        lineHeight: DEFAULT_CONFIG.lineHeight,
        paragraphGap: DEFAULT_CONFIG.paragraphGap,
      });
      renderTypo();
    });

    const resetConfigBtn = el(
      'button',
      {
        class: 'btn',
        onClick: () => {
          deps.updateConfig({ ...DEFAULT_CONFIG });
          syncAllControls(deps.getConfig());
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
    const tabBar = el('div', { class: 'tab-bar' });
    const tabButtons: Partial<Record<TabId, HTMLButtonElement>> = {};

    const tabPanels: Record<TabId, HTMLDivElement> = {
      themes: el('div', { class: 'tab-panel active' }, [
        el('div', { class: 'row' }, [el('label', {}, ['审美主题预设']), themeGrid]),
        el('div', { class: 'row' }, [
          el('label', {}, ['自定义背景壁纸']),
          el('div', { class: 'btn-row' }, [presetWallBtn, auroraBgBtn, fileInput]),
          statusEl,
        ]),
        dimSlider.row,
      ]),
      layout: el('div', { class: 'tab-panel' }, [
        widthSlider.row,
        blurSlider.row,
        opacitySlider.row,
        fontSlider.row,
        fontLaunchBar,
        spacingLaunchBar,
      ]),
      effects: el('div', { class: 'tab-panel' }, [
        el('div', { class: 'row' }, [el('label', {}, ['沉浸模式方案']), zenGrid, zenDescEl]),
        codeMathToggle.row,
        streamingGlowToggle.row,
        miniTocToggle.row,
        performanceModeToggle.row,
        rainbowTextToggle.row,
        glowHaloToggle.row,
        typingFxToggle.row,
        mouseTrailToggle.row,
        fxPaletteRow,
      ]),
    };

    const setActiveTab = (nextTab: TabId) => {
      activeTab = nextTab;
      (Object.entries(tabButtons) as Array<[TabId, HTMLButtonElement]>).forEach(([id, btn]) => {
        btn.className = `tab-btn${id === activeTab ? ' active' : ''}`;
      });
      (Object.entries(tabPanels) as Array<[TabId, HTMLDivElement]>).forEach(([id, panel]) => {
        panel.className = `tab-panel${id === activeTab ? ' active' : ''}`;
      });
    };

    for (const def of tabDefs) {
      const btn = el(
        'button',
        {
          class: `tab-btn${def.id === activeTab ? ' active' : ''}`,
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
      el('div', { class: 'btn-row' }, [resetConfigBtn]),
    ]);

    drawer.append(
      header,
      enabledToggle.row,
      tabBar,
      tabBody,
      footer,
      galleryWin,
      rotationWin,
      fontWin,
      spacingWin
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
      drawer.classList.toggle('open');
    });
    closeBtn.addEventListener('click', () => {
      rotationWin.classList.remove('open');
      galleryWin.classList.remove('open');
      fontWin.classList.remove('open');
      spacingWin.classList.remove('open');
      drawer.classList.remove('open');
    });

    shadow.append(uiStyleEl, fab, drawer);
    (document.body || document.documentElement).appendChild(host);
    attachGlobalCloseListeners();
  }

  function toggleDrawer(): void {
    if (drawerEl) {
      drawerEl.classList.toggle('open');
      return;
    }
    const host = document.getElementById(UI_HOST_ID);
    const drawer = host?.shadowRoot?.querySelector('.drawer');
    if (drawer) {
      drawer.classList.toggle('open');
    }
  }

  return { mount, toggleDrawer, refreshTheme, refreshWallpaperStatus, refreshConfig };
}
