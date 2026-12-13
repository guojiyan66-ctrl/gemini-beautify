import {
  APP_VERSION,
  CONFIG_LIMITS,
  DEFAULT_CONFIG,
  FONT_STACK,
  UI_HOST_ID,
  ZEN_SCHEMES,
} from '../constants';
import { THEMES } from '../themes';
import type { BeautifyConfig, FxPalette, ThemeId, ZenPreset } from '../types';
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
  setWallpaper(dataUrl: string): Promise<{ ok: boolean; via: string }>;
}

export function createPanelController(deps: PanelDependencies): PanelController {
  let hostEl: HTMLDivElement | null = null;
  let uiStyleEl: HTMLStyleElement | null = null;
  let drawerEl: HTMLDivElement | null = null;
  let statusElRef: HTMLDivElement | null = null;
  let globalListenersAttached = false;

  function attachGlobalCloseListeners(): void {
    if (globalListenersAttached) return;
    globalListenersAttached = true;

    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && drawerEl?.classList.contains('open')) {
        drawerEl.classList.remove('open');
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

  function refreshWallpaperStatus(): void {
    if (statusElRef && statusElRef.className === 'status') {
      statusElRef.textContent = deps.getWallpaper()
        ? '当前已应用本地自定义壁纸'
        : '当前使用主题极光渐变背景';
    }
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
    if (document.getElementById(UI_HOST_ID)) return;

    const cfg = deps.getConfig();
    const host = el('div', {
      id: UI_HOST_ID,
      style: {
        position: 'fixed',
        top: '50%',
        right: '0',
        transform: 'translateY(-50%)',
        zIndex: '2147483640',
        fontFamily: FONT_STACK,
      },
    });
    hostEl = host;

    const shadow = host.attachShadow({ mode: 'open' });
    uiStyleEl = el('style', {}, [buildPanelCss(cfg)]);

    const fab = el('button', { class: 'fab', title: '打开 Gemini 美化面板' }, ['✦']);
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
      '壁纸暗度遮罩',
      CONFIG_LIMITS.wallpaperDim.min,
      CONFIG_LIMITS.wallpaperDim.max,
      CONFIG_LIMITS.wallpaperDim.step,
      '%',
      () => deps.getConfig().wallpaperDim,
      (v) => deps.updateConfig({ wallpaperDim: v })
    );

    const statusEl = el('div', { class: 'status' }, [
      deps.getWallpaper() ? '当前已应用本地自定义壁纸' : '当前使用主题极光渐变背景',
    ]);
    statusElRef = statusEl;

    const setStatus = (msg: string, tone: 'neutral' | 'ok' | 'err' = 'neutral') => {
      statusEl.textContent = msg;
      statusEl.className = tone === 'neutral' ? 'status' : `status ${tone}`;
    };

    const fileInput = el('input', {
      type: 'file',
      accept: 'image/*',
      style: { display: 'none' },
    });
    const uploadBtn = el('button', { class: 'btn', onClick: () => fileInput.click() }, [
      '上传本地壁纸',
    ]);
    const clearWallBtn = el(
      'button',
      {
        class: 'btn',
        onClick: async () => {
          fileInput.value = '';
          const res = await deps.setWallpaper('');
          setStatus(
            res.ok ? '已恢复主题极光渐变背景' : '已清除当前壁纸（持久化清理失败）',
            res.ok ? 'ok' : 'err'
          );
        },
      },
      ['恢复极光渐变']
    );

    fileInput.addEventListener('change', async () => {
      const file = fileInput.files?.[0];
      if (!file) return;

      uploadBtn.disabled = true;
      setStatus('正在优化并保存壁纸…');
      try {
        const processed = await processWallpaperFile(file);
        const saveRes = await deps.setWallpaper(processed.dataUrl);
        if (!saveRes.ok) {
          setStatus('壁纸已临时预览，但浏览器拒绝持久化写入', 'err');
          return;
        }
        const detail = processed.compressed
          ? `${formatBytes(processed.originalBytes)} → ${formatBytes(processed.finalBytes)}`
          : formatBytes(processed.finalBytes);
        setStatus(`壁纸已保存 (${detail}, ${saveRes.via})`, 'ok');
      } catch (err) {
        const message = err instanceof Error ? err.message : '壁纸处理失败';
        setStatus(message, 'err');
      } finally {
        uploadBtn.disabled = false;
        fileInput.value = '';
      }
    });

    const syncAllControls = (nextCfg: BeautifyConfig) => {
      enabledToggle.sync();
      codeMathToggle.sync();
      rainbowTextToggle.sync();
      glowHaloToggle.sync();
      typingFxToggle.sync();
      mouseTrailToggle.sync();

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

      (Object.entries(themeButtons) as Array<[ThemeId, HTMLButtonElement]>).forEach(([k, b]) => {
        b.className = `theme-btn${k === nextCfg.theme ? ' active' : ''}`;
      });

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

    drawer.append(
      header,
      enabledToggle.row,
      codeMathToggle.row,
      rainbowTextToggle.row,
      glowHaloToggle.row,
      typingFxToggle.row,
      mouseTrailToggle.row,
      fxPaletteRow,
      el('div', { class: 'row' }, [el('label', {}, ['沉浸模式方案']), zenGrid, zenDescEl]),
      el('div', { class: 'row' }, [el('label', {}, ['审美主题预设']), themeGrid]),
      widthSlider.row,
      blurSlider.row,
      opacitySlider.row,
      fontSlider.row,
      dimSlider.row,
      el('div', { class: 'row' }, [
        el('label', {}, ['自定义背景壁纸']),
        el('div', { class: 'btn-row' }, [uploadBtn, clearWallBtn, fileInput]),
        statusEl,
      ]),
      el('div', { class: 'btn-row' }, [resetConfigBtn])
    );

    fab.addEventListener('click', () => {
      drawer.classList.toggle('open');
    });
    closeBtn.addEventListener('click', () => {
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
