import {
  APP_VERSION,
  CONFIG_LIMITS,
  DEFAULT_CONFIG,
  FONT_STACK,
  UI_HOST_ID,
  ZEN_SCHEMES,
} from '../constants';
import type { RuntimeDiagnostics } from '../core';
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
  getDiagnostics(): RuntimeDiagnostics;
  previewStreamingGlow(): void;
}

export function createPanelController(deps: PanelDependencies): PanelController {
  let hostEl: HTMLDivElement | null = null;
  let uiStyleEl: HTMLStyleElement | null = null;
  let drawerEl: HTMLDivElement | null = null;
  let statusElRef: HTMLDivElement | null = null;
  let syncAllControlsRef: ((nextCfg: BeautifyConfig) => void) | null = null;
  let onOpenRefreshRef: (() => void) | null = null;
  let lastActiveZen: ZenPreset = 'clean';
  let globalListenersAttached = false;

  function attachGlobalCloseListeners(): void {
    if (globalListenersAttached) return;
    globalListenersAttached = true;

    window.addEventListener('keydown', (e) => {
      if (e.isComposing) return;
      if (e.key === 'Escape' && drawerEl?.classList.contains('open')) {
        drawerEl.classList.remove('open');
        return;
      }
      if (e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey) {
        const key = e.key.toLowerCase();
        if (key === 'b' || e.code === 'KeyB') {
          e.preventDefault();
          toggleDrawer();
        } else if (key === 'z' || e.code === 'KeyZ') {
          e.preventDefault();
          const current = deps.getConfig();
          if (current.zenPreset !== 'off') {
            lastActiveZen = current.zenPreset;
            deps.updateConfig({ zenPreset: 'off' });
          } else {
            deps.updateConfig({ zenPreset: lastActiveZen });
          }
          syncAllControlsRef?.(deps.getConfig());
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
    if (!document.body || document.getElementById(UI_HOST_ID)) return;

    const cfg = deps.getConfig();
    if (cfg.zenPreset !== 'off') {
      lastActiveZen = cfg.zenPreset;
    }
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

    const fab = el('button', { class: 'fab', title: '点击打开面板 · 上下拖拽可调位置 (Alt+B)' }, [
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
            if (scheme.id !== 'off') {
              lastActiveZen = scheme.id;
            }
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

      (Object.entries(themeButtons) as Array<[ThemeId, HTMLButtonElement]>).forEach(([k, b]) => {
        b.className = `theme-btn${k === nextCfg.theme ? ' active' : ''}`;
      });

      widthSlider.sync();
      blurSlider.sync();
      opacitySlider.sync();
      fontSlider.sync();
      dimSlider.sync();
    };

    syncAllControlsRef = syncAllControls;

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
    const monitorPill = el('span', { class: 'monitor-pill' }, ['检测中']);
    const monitorLine1 = el('div', {}, ['样式注入: --']);
    const monitorLine2 = el('div', {}, ['DOM 识别: --']);
    const monitorLine3 = el('div', {}, ['流式 / 目录: --']);
    const monitorHint = el('div', { class: 'status' }, [
      '如感觉无变化，可点下方预览或复制诊断给我排查',
    ]);

    const REASON_LABELS: Record<string, string> = {
      idle: '待机',
      'active-marker': '页面生成标记',
      'stop-button': '停止按钮命中',
      'mutation-burst': '文本流变化',
      preview: '3秒预览测试',
    };

    const POWER_LABELS: Record<string, string> = {
      active: '正常',
      'tab-hidden': '后台暂停',
      'window-blur': '失焦节能',
      'user-idle': '闲置休眠',
    };

    const refreshDiagnostics = () => {
      const diag = deps.getDiagnostics();
      if (!diag.enabled) {
        monitorPill.className = 'monitor-pill';
        monitorPill.textContent = '美化已关闭';
      } else if (diag.streamingAttrActive) {
        monitorPill.className = 'monitor-pill active';
        monitorPill.textContent = `光效激活 (${REASON_LABELS[diag.streamingReason] ?? diag.streamingReason})`;
      } else if (diag.powerPaused) {
        monitorPill.className = 'monitor-pill';
        monitorPill.textContent = POWER_LABELS[diag.powerReason] ?? '节能暂停';
      } else if (diag.styleInjected) {
        monitorPill.className = 'monitor-pill ok';
        monitorPill.textContent = '监听运行中';
      } else {
        monitorPill.className = 'monitor-pill';
        monitorPill.textContent = '等待样式注入';
      }

      monitorLine1.textContent = `版本 v${diag.version} · 样式${diag.styleInjected ? `已注入(${diag.styleLength}B)` : '未注入'}`;
      monitorLine2.textContent = `提问 ${diag.queryCount} · 回复 ${diag.responseCount} · 输入坞 ${diag.inputCount} · 代码/公式 ${diag.codeBlockCount}/${diag.mathBlockCount}`;
      const tocText = diag.tocVisible
        ? `目录显示(${diag.queryCount}轮)`
        : diag.tocMounted
          ? '目录待命(0轮)'
          : '目录未挂载';
      const powerText = diag.powerPaused
        ? `${POWER_LABELS[diag.powerReason] ?? '休眠'}(0fps)`
        : `${POWER_LABELS[diag.powerReason] ?? '正常'}(${diag.powerTargetFps}fps)`;
      monitorLine3.textContent = `流式 ${diag.streamingDetectedCount} 次 · ${tocText} · ${powerText}`;
    };

    const previewGlowBtn = el(
      'button',
      {
        class: 'btn',
        onClick: () => {
          deps.previewStreamingGlow();
          refreshDiagnostics();
          const diag = deps.getDiagnostics();
          monitorHint.className = 'status ok';
          monitorHint.textContent =
            diag.responseCount > 0
              ? '已对最后一条回复触发 3 秒呼吸光效预览'
              : '当前无回复卡片，已对输入坞触发 3 秒预览';
        },
      },
      ['测试呼吸光效 (3s)']
    );

    const copyDiagBtn = el(
      'button',
      {
        class: 'btn',
        onClick: async () => {
          const payload = JSON.stringify(deps.getDiagnostics(), null, 2);
          try {
            if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
              await navigator.clipboard.writeText(payload);
              monitorHint.className = 'status ok';
              monitorHint.textContent = '诊断 JSON 已复制到剪贴板，可直接发给我分析';
              return;
            }
          } catch {
            // fall through to status message
          }
          monitorHint.className = 'status err';
          monitorHint.textContent = '剪贴板权限受限，已在 Console 输出 [AuroraDiag]';
          console.info('[AuroraDiag]', payload);
        },
      },
      ['复制诊断信息']
    );

    const monitorCard = el('div', { class: 'monitor-card' }, [
      el('div', { class: 'monitor-head' }, [el('span', {}, ['实时运行监测']), monitorPill]),
      el('div', { class: 'monitor-lines' }, [monitorLine1, monitorLine2, monitorLine3]),
      el('div', { class: 'btn-row' }, [previewGlowBtn, copyDiagBtn]),
      monitorHint,
    ]);

    const tabPanels: Record<TabId, HTMLDivElement> = {
      themes: el('div', { class: 'tab-panel active' }, [
        el('div', { class: 'row' }, [el('label', {}, ['审美主题预设']), themeGrid]),
        el('div', { class: 'row' }, [
          el('label', {}, ['自定义背景壁纸']),
          el('div', { class: 'btn-row' }, [uploadBtn, clearWallBtn, fileInput]),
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
        monitorCard,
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
      if (activeTab === 'effects') {
        refreshDiagnostics();
      }
    };

    refreshDiagnostics();
    onOpenRefreshRef = () => {
      if (activeTab === 'effects') {
        refreshDiagnostics();
      }
    };
    if (typeof window.setInterval === 'function') {
      window.setInterval(() => {
        if (drawer.classList.contains('open') && activeTab === 'effects') {
          refreshDiagnostics();
        }
      }, 650);
    }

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
      el('div', { class: 'shortcut-hint' }, ['Alt+B 开关面板 · Alt+Z 切换沉浸 · 浮标可上下拖拽']),
    ]);

    drawer.append(header, enabledToggle.row, tabBar, tabBody, footer);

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
      if (drawer.classList.contains('open') && activeTab === 'effects') {
        refreshDiagnostics();
      }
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
      if (drawerEl.classList.contains('open')) {
        onOpenRefreshRef?.();
      }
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
