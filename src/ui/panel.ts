import {
  APP_VERSION,
  CONFIG_LIMITS,
  DEFAULT_CONFIG,
  FONT_STACK,
  MAX_WALLPAPER_PRESETS,
  UI_HOST_ID,
  ZEN_SCHEMES,
} from '../constants';
import { sanitizeWallpaperDataUrl } from '../storage';
import { THEMES } from '../themes';
import type {
  BeautifyConfig,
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
}

export interface PanelDependencies {
  getConfig(): BeautifyConfig;
  updateConfig(patch: Partial<BeautifyConfig>): void;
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
}

export function createPanelController(deps: PanelDependencies): PanelController {
  let hostEl: HTMLDivElement | null = null;
  let uiStyleEl: HTMLStyleElement | null = null;
  let drawerEl: HTMLDivElement | null = null;
  let galleryWinRef: HTMLDivElement | null = null;
  let statusElRef: HTMLDivElement | null = null;
  let refreshGalleryRef: (() => void) | null = null;
  let globalListenersAttached = false;

  function attachGlobalCloseListeners(): void {
    if (globalListenersAttached) return;
    globalListenersAttached = true;

    window.addEventListener('keydown', (e) => {
      if (e.isComposing) return;
      if (e.key === 'Escape') {
        if (galleryWinRef?.classList.contains('open')) {
          galleryWinRef.classList.remove('open');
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
        galleryWinRef?.classList.remove('open');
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
  }

  function makeSlider(
    labelText: string,
    min: number,
    max: number,
    step: number,
    unit: string,
    getVal: () => number,
    onChange: (nextVal: number) => void
  ): { row: HTMLDivElement; sync: () => void } {
    const valSpan = el('span', { class: 'val' }, [`${getVal()}${unit}`]);
    const range = el('input', {
      type: 'range',
      min: String(min),
      max: String(max),
      step: String(step),
      value: String(getVal()),
    });
    range.addEventListener('input', () => {
      const num = Number(range.value);
      valSpan.textContent = `${num}${unit}`;
      onChange(num);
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
      (v) => deps.updateConfig({ chatWidth: v })
    );
    const blurSlider = makeSlider(
      '毛玻璃模糊度',
      CONFIG_LIMITS.blurPx.min,
      CONFIG_LIMITS.blurPx.max,
      CONFIG_LIMITS.blurPx.step,
      'px',
      () => deps.getConfig().blurPx,
      (v) => deps.updateConfig({ blurPx: v })
    );
    const opacitySlider = makeSlider(
      '卡片透明度',
      CONFIG_LIMITS.cardOpacity.min,
      CONFIG_LIMITS.cardOpacity.max,
      CONFIG_LIMITS.cardOpacity.step,
      '%',
      () => deps.getConfig().cardOpacity,
      (v) => deps.updateConfig({ cardOpacity: v })
    );
    const fontSlider = makeSlider(
      '正文字号',
      CONFIG_LIMITS.fontSize.min,
      CONFIG_LIMITS.fontSize.max,
      CONFIG_LIMITS.fontSize.step,
      'px',
      () => deps.getConfig().fontSize,
      (v) => deps.updateConfig({ fontSize: v })
    );
    const dimSlider = makeSlider(
      '壁纸融色暗角',
      CONFIG_LIMITS.wallpaperDim.min,
      CONFIG_LIMITS.wallpaperDim.max,
      CONFIG_LIMITS.wallpaperDim.step,
      '%',
      () => deps.getConfig().wallpaperDim,
      (v) => deps.updateConfig({ wallpaperDim: v })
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
    const galleryThemeBar = el('div', { class: 'gallery-theme-bar' });
    const galleryGrid = el('div', { class: 'gallery-grid' });

    const galleryWin = el('div', { class: 'gallery-win' }, [
      el('div', { class: 'header' }, [galleryTitle, closeGalleryBtn]),
      el('div', { class: 'btn-row' }, [galleryAddBtn]),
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

    const renderGallery = () => {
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
          lib.themeBindings[theme.id] &&
            lib.presets.some((p) => p.id === lib.themeBindings[theme.id])
        );
        const chip = el(
          'button',
          {
            class: `gallery-theme-chip${isBound ? ' bound' : ''}${isCurrent ? ' active' : ''}`,
            title: `${THEME_FULL_NAMES[theme.id]}${isBound ? '（已匹配壁纸）' : '（未匹配壁纸）'}`,
            onClick: () => {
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
              const res = await deps.removeWallpaperFromLibrary(preset.id);
              renderGallery();
              setStatus(getActiveWallpaperLabel(), 'neutral');
              setGalleryStatus(
                res.ok ? `已移除「${preset.name}」` : '移除失败，请重试',
                res.ok ? 'ok' : 'err'
              );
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
              const rawVal = (e.target as HTMLSelectElement).value;
              const nextTheme = rawVal && rawVal in THEMES ? (rawVal as ThemeId) : null;
              const res = await deps.bindWallpaperTheme(preset.id, nextTheme);
              renderGallery();
              setStatus(getActiveWallpaperLabel(), 'neutral');
              setGalleryStatus(
                nextTheme
                  ? res.ok
                    ? `已为「${THEME_FULL_NAMES[nextTheme]}」匹配「${preset.name}」`
                    : '匹配保存失败'
                  : `已取消「${preset.name}」的主题绑定`,
                res.ok ? 'ok' : 'err'
              );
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
              const res = await deps.selectWallpaperFromLibrary(preset.id);
              renderGallery();
              setStatus(
                res.ok ? `已切换为「${preset.name}」` : '切换壁纸失败',
                res.ok ? 'ok' : 'err'
              );
              setGalleryStatus(
                res.ok ? `正在使用「${preset.name}」` : '持久化失败，已临时应用',
                res.ok ? 'ok' : 'err'
              );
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
      void deps.activatePresetWallpaperMode().then(() => {
        renderGallery();
        setStatus(getActiveWallpaperLabel(), 'neutral');
      });
      renderGallery();
      galleryWin.classList.add('open');
    });
    closeGalleryBtn.addEventListener('click', () => {
      galleryWin.classList.remove('open');
    });

    auroraBgBtn.addEventListener('click', () => {
      void (async () => {
        fileInput.value = '';
        const res = await deps.selectWallpaperFromLibrary(null);
        renderGallery();
        setStatus(
          res.ok ? '已切回主题极光渐变背景（预设壁纸已保留）' : '已切换背景（持久化同步失败）',
          res.ok ? 'ok' : 'err'
        );
      })();
    });

    fileInput.addEventListener('change', async () => {
      const files = fileInput.files ? Array.from(fileInput.files) : [];
      if (files.length === 0) return;

      galleryAddBtn.disabled = true;
      setStatus(`正在优化并存入 ${files.length} 张壁纸…`);
      setGalleryStatus(`正在处理 ${files.length} 张图片…`);

      let addedCount = 0;
      let lastDetail = '';
      let lastVia = '';
      let hitFull = false;

      try {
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

        renderGallery();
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
      } catch (err) {
        const message = err instanceof Error ? err.message : '壁纸处理失败';
        setStatus(message, 'err');
        setGalleryStatus(message, 'err');
      } finally {
        galleryAddBtn.disabled = false;
        fileInput.value = '';
      }
    });

    const syncAllControls = (nextCfg: BeautifyConfig) => {
      enabledToggle.sync();
      codeMathToggle.sync();
      rainbowTextToggle.sync();
      glowHaloToggle.sync();
      streamingGlowToggle.sync();
      miniTocToggle.sync();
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
    };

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
      ]),
      effects: el('div', { class: 'tab-panel' }, [
        el('div', { class: 'row' }, [el('label', {}, ['沉浸模式方案']), zenGrid, zenDescEl]),
        codeMathToggle.row,
        streamingGlowToggle.row,
        miniTocToggle.row,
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

    drawer.append(header, enabledToggle.row, tabBar, tabBody, footer, galleryWin);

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
      galleryWin.classList.remove('open');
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

  return { mount, toggleDrawer, refreshTheme, refreshWallpaperStatus };
}
