import {
  BG_LAYER_ID,
  CONFIG_LIMITS,
  DEFAULT_CONFIG,
  FONT_PRESETS,
  FONT_STACK,
  MONO_FONT_STACK,
  UI_HOST_ID,
} from '../constants';
import { clamp, numOr, sanitizeWallpaperDataUrl } from '../storage';
import { getThemePreset } from '../themes';
import type { BeautifyConfig, ThemePreset } from '../types';
import { hexToRgba, scaleCssAlpha } from './color';
import { buildEffectsCss } from './effects';
import { buildZenCss } from './zen';

function buildWallpaperBackdrop(
  baseLayer: string,
  theme: ThemePreset,
  dimAlpha: number
): string {
  if (dimAlpha <= 0) {
    return baseLayer;
  }

  // 先用聚光暗角压暗边缘，再从四角边缘叠出对角双色主题光晕，保留中央透亮与四角霓虹氛围
  const accentAlpha = Math.round(Math.min(0.38, dimAlpha * 0.422) * 1000) / 1000;
  const secondaryAlpha = Math.round(Math.min(0.36, dimAlpha * 0.40) * 1000) / 1000;
  const centerAlpha = Math.round((0.08 * dimAlpha + 0.12 * dimAlpha * dimAlpha) * 1000) / 1000;
  const midAlpha = Math.round(dimAlpha * 0.54 * 1000) / 1000;
  const edgeAlpha = Math.round(Math.min(0.88, 1.18 * dimAlpha - 0.22 * dimAlpha * dimAlpha) * 1000) / 1000;

  return [
    `radial-gradient(38% 36% at 0% 0%, ${hexToRgba(theme.accent, accentAlpha)} 0%, transparent 72%)`,
    `radial-gradient(38% 36% at 100% 0%, ${hexToRgba(theme.accentSecondary, secondaryAlpha)} 0%, transparent 72%)`,
    `radial-gradient(38% 36% at 0% 100%, ${hexToRgba(theme.accentSecondary, secondaryAlpha)} 0%, transparent 72%)`,
    `radial-gradient(38% 36% at 100% 100%, ${hexToRgba(theme.accent, accentAlpha)} 0%, transparent 72%)`,
    `radial-gradient(ellipse 58% 54% at var(--ga-spot-x, 50%) 48%, ${hexToRgba(theme.bg, centerAlpha)} 0%, ${hexToRgba(theme.bg, centerAlpha)} 28%, ${hexToRgba(theme.bg, midAlpha)} 66%, ${hexToRgba(theme.bg, edgeAlpha)} 100%)`,
    baseLayer,
  ].join(', ');
}

function buildBackdropRules(
  cfg: BeautifyConfig,
  t: ThemePreset,
  wallpaperDataUrl: string,
  mode: 'fixed' | 'inline' | 'external'
): { rules: string; readingBase: string; readingCardBase: string } {
  const dimAlpha =
    clamp(
      numOr(cfg.wallpaperDim, DEFAULT_CONFIG.wallpaperDim),
      CONFIG_LIMITS.wallpaperDim.min,
      CONFIG_LIMITS.wallpaperDim.max
    ) / 100;
  const safeWallpaperUrl = sanitizeWallpaperDataUrl(wallpaperDataUrl);
  const hasWallpaper = Boolean(safeWallpaperUrl);
  const readingBase = hasWallpaper && cfg.wallpaperReadingGuard ? hexToRgba(t.bg, 0.62) : 'transparent';
  const readingCardBase = hasWallpaper && cfg.wallpaperReadingGuard ? hexToRgba(t.bg, 0.52) : 'transparent';
  if (hasWallpaper && mode === 'external') {
    const image = buildWallpaperBackdrop('var(--ga-wall-image, none)', t, dimAlpha);
    return {
      readingBase,
      readingCardBase,
      rules: `background-image: ${image} !important;
      background-position: center !important;
      background-size: cover !important;
      background-repeat: no-repeat !important;`,
    };
  }
  const backdropRule = hasWallpaper
    ? buildWallpaperBackdrop(
        `url("${safeWallpaperUrl}") center / cover no-repeat${mode === 'fixed' ? ' fixed' : ''}`,
        t,
        dimAlpha
      )
    : t.backdrop;
  const backdropSizeRule =
    !hasWallpaper && t.id === 'cyber-grid'
      ? 'background-size: 48px 48px, 48px 48px, cover, cover, cover !important;'
      : 'background-size: cover !important;';

  return {
    readingBase,
    readingCardBase,
    rules: `background: ${backdropRule} !important;
      ${backdropSizeRule}`,
  };
}

export function buildWallpaperCss(
  cfg: BeautifyConfig,
  wallpaperDataUrl = '',
  options?: { externalImageVar?: boolean }
): string {
  if (!cfg.enabled) {
    return `:root { --ga-reading-base: transparent; --ga-reading-card-base: transparent; }
    #${BG_LAYER_ID} { display: none !important; }`;
  }
  const t = getThemePreset(cfg.theme);
  const { rules, readingBase, readingCardBase } = buildBackdropRules(
    cfg, t, wallpaperDataUrl, options?.externalImageVar ? 'external' : 'inline'
  );
  return `
    :root { --ga-reading-base: ${readingBase}; --ga-reading-card-base: ${readingCardBase}; }
    #${BG_LAYER_ID} {
      display: block !important;
      position: fixed !important;
      inset: 0 !important;
      z-index: -1 !important;
      pointer-events: none !important;
      contain: layout paint style !important;
      transform: translateZ(0) !important;
      ${rules}
      background-color: ${t.bg} !important;
    }
  `;
}

function buildDocumentCardCss(
  cardSheen: string,
  cardShadow: string
): string {
  const scope =
    ':is(model-response, generative-ui-response, .response-container, message-content:not(user-query *))';
  const cardSelector = ':is(.chip-lr, [class*="immersive-entry"], [class*="attachment-card"])';
  const safeParentGuard =
    ':not(.markdown):not(message-content):not(model-response):not(generative-ui-response):not(.response-container)';

  return `
    /* 对话内嵌文档/附件卡片（Google 文档 / Canvas / Workspace 卡片）烟熏玻璃与排版精修（零嵌套滤镜） */
    ${scope} div${safeParentGuard}:has(> .chip-lr) {
      max-width: 100% !important;
      width: auto !important;
    }

    ${scope} div${safeParentGuard}:has(> .chip-lr + .chip-lr) {
      display: flex !important;
      flex-wrap: wrap !important;
      gap: 12px !important;
      align-items: stretch !important;
      margin: 14px 0 !important;
    }

    ${scope} ${cardSelector} {
      background-color: transparent !important;
      background: ${cardSheen}, var(--ga-surface-elevated) !important;
      backdrop-filter: none !important;
      -webkit-backdrop-filter: none !important;
      border: 1px solid var(--ga-border) !important;
      border-radius: 16px !important;
      box-shadow: ${cardShadow}, var(--ga-specular) !important;
      color: var(--ga-text) !important;
      width: auto !important;
      min-width: min(340px, 100%) !important;
      max-width: min(620px, 100%) !important;
      height: auto !important;
      min-height: 68px !important;
      padding: 12px 16px !important;
      margin: 14px 0 !important;
      align-items: center !important;
      transition: border-color 0.2s ease, box-shadow 0.2s ease, transform 0.18s ease !important;
    }

    ${scope} div${safeParentGuard}:has(> .chip-lr + .chip-lr) > ${cardSelector} {
      margin: 0 !important;
      flex: 1 1 320px !important;
    }

    ${scope} ${cardSelector}:hover {
      border-color: var(--ga-border-glow) !important;
      box-shadow: ${cardShadow}, var(--ga-specular), 0 0 20px -6px var(--ga-border-glow) !important;
      transform: translateY(-1px) !important;
    }

    @scope (${scope} ${cardSelector}) to (button, [role="button"], mat-icon, svg, .google-symbols, .material-icons) {
      :is(div, span, p, a) {
        white-space: normal !important;
        overflow: visible !important;
        text-overflow: unset !important;
        word-break: break-word !important;
        line-height: 1.45 !important;
        max-width: 100% !important;
      }
    }

    ${scope} ${cardSelector} :is(button, [role="button"]) {
      background: rgba(255, 255, 255, 0.08) !important;
      border: 1px solid var(--ga-border-hover) !important;
      border-radius: 999px !important;
      color: var(--ga-accent) !important;
      font-weight: 600 !important;
      white-space: nowrap !important;
      transition: background 0.16s ease, border-color 0.16s ease, box-shadow 0.16s ease !important;
    }

    ${scope} ${cardSelector} :is(button, [role="button"]):hover {
      background: var(--ga-inline-code-bg) !important;
      border-color: var(--ga-accent) !important;
      box-shadow: 0 0 14px -4px var(--ga-border-glow) !important;
    }
  `;
}

function buildCodeAndMathCss(): string {
  return `
    /* 行内代码青色微光胶囊与按键徽章 */
    @scope (.markdown, message-content) to (pre, code-block, .code-block) {
      code {
        background: var(--ga-inline-code-bg) !important;
        color: var(--ga-inline-code-text) !important;
        border: 1px solid var(--ga-border) !important;
        border-radius: 6px !important;
        padding: 1.5px 6px !important;
        vertical-align: 0.03em !important;
        box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.06) !important;
        font-family: ${MONO_FONT_STACK} !important;
        font-size: 0.89em !important;
      }
    }

    .markdown kbd,
    message-content kbd {
      background: rgba(255, 255, 255, 0.08) !important;
      color: var(--ga-text) !important;
      border: 1px solid var(--ga-border) !important;
      border-bottom-width: 2px !important;
      border-radius: 6px !important;
      padding: 1px 6px !important;
      font-family: ${MONO_FONT_STACK} !important;
      font-size: 0.84em !important;
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.10) !important;
    }

    /* 7. 代码块与数学公式精修（消除内层嵌套 backdrop-filter 重绘） */
    .markdown .md-has-block-component:has(code-block),
    response-element:has(> code-block) {
      max-width: 100% !important;
    }

    code-block,
    .code-block:not(code-block *) {
      display: block !important;
      background: var(--ga-code-bg) !important;
      backdrop-filter: none !important;
      -webkit-backdrop-filter: none !important;
      border: 1px solid var(--ga-border) !important;
      border-radius: 14px !important;
      overflow: hidden !important;
      margin: 14px 0 !important;
      padding: 0 !important;
      color: var(--ga-text) !important;
      box-shadow: 0 8px 24px rgba(0, 0, 0, 0.24), var(--ga-specular) !important;
      transition: border-color 0.2s ease, box-shadow 0.2s ease !important;
    }

    code-block::before,
    code-block::after,
    code-block .code-block::before,
    code-block .code-block::after {
      content: none !important;
      display: none !important;
    }

    code-block:hover,
    .code-block:not(code-block *):hover {
      border-color: var(--ga-border-hover) !important;
    }

    code-block > :not(.code-block-decoration):not(pre),
    code-block .code-block,
    code-block .code-block-internal-container,
    code-block .formatted-code-block-internal-container,
    .code-block .formatted-code-block-internal-container {
      background: transparent !important;
      background-color: transparent !important;
      backdrop-filter: none !important;
      -webkit-backdrop-filter: none !important;
      border: none !important;
      border-radius: 0 !important;
      box-shadow: none !important;
      margin: 0 !important;
      padding: 0 !important;
    }

    code-block .code-block-decoration,
    .code-block .code-block-decoration {
      border-bottom: 1px solid var(--ga-border) !important;
      background: rgba(255, 255, 255, 0.03) !important;
      margin: 0 !important;
      padding: 8px 14px !important;
      min-height: 36px !important;
      color: var(--ga-text-muted) !important;
    }

    code-block .code-block-decoration > :not(.buttons):not(button):not(mat-icon),
    .code-block .code-block-decoration > :not(.buttons):not(button):not(mat-icon) {
      font-family: ${MONO_FONT_STACK} !important;
      font-size: 12px !important;
      font-weight: 600 !important;
      letter-spacing: 0.03em !important;
      color: var(--ga-accent) !important;
    }

    code-block .code-block-decoration button,
    .code-block .code-block-decoration button {
      color: var(--ga-text-muted) !important;
      border-radius: 8px !important;
      transition: color 0.16s ease, background 0.16s ease !important;
    }

    code-block .code-block-decoration button:hover,
    .code-block .code-block-decoration button:hover {
      color: var(--ga-accent) !important;
      background: rgba(255, 255, 255, 0.08) !important;
    }

    code-block pre,
    .code-block pre,
    code-block code,
    .code-block code {
      background: transparent !important;
      background-color: transparent !important;
      backdrop-filter: none !important;
      -webkit-backdrop-filter: none !important;
      border: none !important;
      border-radius: 0 !important;
      box-shadow: none !important;
      margin: 0 !important;
      padding: 0 !important;
    }

    code-block pre,
    .code-block pre {
      margin: 0 !important;
      padding: 14px 18px !important;
      overflow-x: auto !important;
      tab-size: 2 !important;
    }

    code-block pre,
    code-block code,
    .code-block pre,
    .code-block code {
      font-family: ${MONO_FONT_STACK} !important;
      font-size: calc(var(--ga-font-size) - 1.5px) !important;
      line-height: 1.66 !important;
      font-variant-ligatures: contextual !important;
    }

    code-block pre::selection,
    code-block code::selection,
    .code-block pre::selection,
    .code-block code::selection {
      background: rgba(255, 255, 255, 0.16) !important;
    }

    /* KaTeX 独立公式块与行内公式玻璃卡片精修 */
    .markdown .math-block,
    message-content .math-block,
    .markdown > .katex-display {
      background: rgba(255, 255, 255, 0.028) !important;
      border: 1px solid var(--ga-border) !important;
      border-radius: 14px !important;
      padding: 14px 20px !important;
      margin: 14px 0 !important;
      overflow-x: auto !important;
      overflow-y: hidden !important;
      text-align: center !important;
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.06) !important;
      transition: border-color 0.2s ease, background 0.2s ease !important;
    }

    .markdown .math-block:hover,
    message-content .math-block:hover,
    .markdown > .katex-display:hover {
      border-color: var(--ga-border-hover) !important;
      background: rgba(255, 255, 255, 0.04) !important;
    }

    .markdown .math-block .katex-display,
    message-content .math-block .katex-display {
      background: transparent !important;
      border: none !important;
      box-shadow: none !important;
      margin: 0 !important;
      padding: 2px 0 !important;
    }

    .markdown .katex,
    message-content .katex {
      color: var(--ga-text) !important;
    }

    .markdown .math-block .katex,
    message-content .math-block .katex,
    .markdown > .katex-display > .katex {
      font-size: calc(var(--ga-font-size) + 2px) !important;
      line-height: 1.45 !important;
    }

    .markdown :is(p, li, blockquote) .katex:not(.katex-display *),
    message-content .math-inline .katex {
      padding: 0 2px !important;
      font-size: 1.04em !important;
    }

    .markdown .katex .katex-svg:not(.katex-svg-colored),
    message-content .katex .katex-svg:not(.katex-svg-colored) {
      filter: invert(100%) !important;
    }

    .markdown table :is(.math-block, .katex-display),
    message-content table :is(.math-block, .katex-display) {
      background: transparent !important;
      border: none !important;
      border-radius: 0 !important;
      padding: 2px 0 !important;
      margin: 0 !important;
      box-shadow: none !important;
      text-align: start !important;
    }
  `;
}

export interface BuildThemeCssOptions {
  externalWallpaperLayer?: boolean;
}

export function buildThemeCss(
  cfg: BeautifyConfig,
  wallpaperDataUrl = '',
  options?: BuildThemeCssOptions
): string {
  if (!cfg.enabled) {
    return `
      ${options?.externalWallpaperLayer ? '' : ':root { --ga-reading-base: transparent; --ga-reading-card-base: transparent; }'}
      #${UI_HOST_ID} { font-family: ${FONT_STACK}; }
    `;
  }

  const t = getThemePreset(cfg.theme);
  const blur = clamp(
    numOr(cfg.blurPx, DEFAULT_CONFIG.blurPx),
    CONFIG_LIMITS.blurPx.min,
    CONFIG_LIMITS.blurPx.max
  );
  const width = clamp(
    numOr(cfg.chatWidth, DEFAULT_CONFIG.chatWidth),
    CONFIG_LIMITS.chatWidth.min,
    CONFIG_LIMITS.chatWidth.max
  );
  const fontSize = clamp(
    numOr(cfg.fontSize, DEFAULT_CONFIG.fontSize),
    CONFIG_LIMITS.fontSize.min,
    CONFIG_LIMITS.fontSize.max
  );
  const fontPreset =
    typeof cfg.fontPreset === 'string' && Object.hasOwn(FONT_PRESETS, cfg.fontPreset)
      ? cfg.fontPreset
      : DEFAULT_CONFIG.fontPreset;
  const readingFont = FONT_PRESETS[fontPreset].stack;
  const lineHeight =
    Math.round(
      clamp(
        numOr(cfg.lineHeight, DEFAULT_CONFIG.lineHeight),
        CONFIG_LIMITS.lineHeight.min,
        CONFIG_LIMITS.lineHeight.max
      ) * 100
    ) / 100;
  const paragraphGap = Math.round(
    clamp(
      numOr(cfg.paragraphGap, DEFAULT_CONFIG.paragraphGap),
      CONFIG_LIMITS.paragraphGap.min,
      CONFIG_LIMITS.paragraphGap.max
    )
  );
  const cardOpacity = clamp(
    numOr(cfg.cardOpacity, DEFAULT_CONFIG.cardOpacity),
    CONFIG_LIMITS.cardOpacity.min,
    CONFIG_LIMITS.cardOpacity.max
  );
  const surface = scaleCssAlpha(t.surface, cardOpacity);
  const surfaceElevated = scaleCssAlpha(t.surfaceElevated, cardOpacity);
  const userBubble = scaleCssAlpha(t.userBubble, cardOpacity);
  const userBubbleBase = scaleCssAlpha(t.modelCard, Math.round(cardOpacity * 0.65));
  const modelCard = scaleCssAlpha(t.modelCard, cardOpacity);
  const codeBg = scaleCssAlpha(t.codeBg, Math.max(60, cardOpacity));

  const backdrop = options?.externalWallpaperLayer
    ? null
    : buildBackdropRules(cfg, t, wallpaperDataUrl, 'fixed');
  // Zero disables blur. Map the first positive step through the maximum onto each surface.
  const { step, max } = CONFIG_LIMITS.blurPx;
  const strength = Math.max(0, blur - step) / (max - step);
  const glassFilter = (minPx: number, maxPx: number): string => {
    if (blur === 0) return 'none';
    const px = minPx + (maxPx - minPx) * strength;
    return `blur(${Math.round(px * 100) / 100}px)`;
  };
  const sidebarGlass = glassFilter(4, 10);
  const topbarGlass = glassFilter(2, 8);
  const inputGlass = glassFilter(4, 8);
  const popupGlass = glassFilter(5, 12);

  const cardSheen = `linear-gradient(150deg, ${hexToRgba(t.accent, 0.09)} 0%, ${hexToRgba(t.accentSecondary, 0.05)} 34%, transparent 72%)`;
  const bubbleShadow = '0 6px 20px rgba(0, 0, 0, 0.22)';
  const cardShadow = '0 8px 26px rgba(0, 0, 0, 0.18)';
  const quoteWash = 'rgba(255, 255, 255, 0.035)';
  const tableSurfaceBg = hexToRgba(t.bg, 0.68);
  const tableOuterBorder = hexToRgba(t.accent, 0.44);
  const tableHeaderBorder = hexToRgba(t.accent, 0.42);
  const tableCellBorder = hexToRgba(t.accent, 0.22);
  const tableHeaderBg = `linear-gradient(135deg, ${hexToRgba(t.accent, 0.16)}, ${hexToRgba(t.accentSecondary, 0.11)})`;
  const tableStripeBg = hexToRgba(t.accentSecondary, 0.035);
  const tableHoverBg = hexToRgba(t.accent, 0.10);
  const selectionBg = hexToRgba(t.accent, 0.28);
  const sourceWrappers =
    ':is(source-footnote, sources-carousel-inline, source-inline-chip, .source-inline-chip-container)';
  const sourceCards = ':is(inline-source-card, source-card)';
  const overlaySourceCards =
    ':is(inline-source-card, source-card, sources-carousel-inline, source-footnote)';
  const sourcePillBg = `linear-gradient(135deg, ${hexToRgba(t.accent, 0.18)}, ${hexToRgba(t.accentSecondary, 0.14)}), linear-gradient(${hexToRgba(t.bg, 0.72)}, ${hexToRgba(t.bg, 0.72)})`;
  const sourcePillHoverBg = `linear-gradient(135deg, ${hexToRgba(t.accent, 0.28)}, ${hexToRgba(t.accentSecondary, 0.22)}), linear-gradient(${hexToRgba(t.bg, 0.82)}, ${hexToRgba(t.bg, 0.82)})`;
  const sourcePillBorder = hexToRgba(t.accent, 0.44);
  const scrollThumb = 'rgba(150, 165, 190, 0.26)';
  const scrollThumbHover = 'rgba(150, 165, 190, 0.48)';

  const docCardRules = buildDocumentCardCss(cardSheen, cardShadow);
  const codeMathRules = cfg.codeMathPolish !== false ? buildCodeAndMathCss() : '';
  const zenRules = buildZenCss(cfg.zenPreset);
  const effectsRules = buildEffectsCss(cfg);

  const darkModeContrastRules = `
      /* 深色主题文字与占位符对比度兜底（适配浅色原生状态） */
      bard-sidenav,
      mat-sidenav,
      .sidenav-container,
      .mat-drawer {
        color: var(--ga-text) !important;
      }

      bard-sidenav a,
      mat-sidenav a,
      bard-sidenav mat-icon,
      mat-sidenav mat-icon,
      .conversation-title,
      .sidenav-section-title {
        color: var(--ga-text) !important;
      }

      .ql-editor.ql-blank::before,
      input::placeholder,
      textarea::placeholder {
        color: var(--ga-text-muted) !important;
        opacity: 0.85 !important;
      }
    `;

  return `
    :root {
      --ga-bg: ${t.bg};
      --ga-surface: ${surface};
      --ga-surface-elevated: ${surfaceElevated};
      --ga-user-bubble: ${userBubble};
      --ga-user-bubble-base: ${userBubbleBase};
      --ga-model-card: ${modelCard};
      ${backdrop ? `--ga-reading-base: ${backdrop.readingBase}; --ga-reading-card-base: ${backdrop.readingCardBase};` : ''}
      --ga-border: ${t.border};
      --ga-border-hover: ${t.borderHover};
      --ga-border-glow: ${t.borderGlow};
      --ga-text: ${t.text};
      --ga-text-muted: ${t.textMuted};
      --ga-accent: ${t.accent};
      --ga-accent-secondary: ${t.accentSecondary};
      --ga-inline-code-bg: ${t.inlineCodeBg};
      --ga-inline-code-text: ${t.inlineCodeText};
      --ga-code-bg: ${codeBg};
      --ga-specular: ${t.specular};
      --ga-shadow: ${t.shadow};
      --ga-chat-width: ${width}px;
      --ga-font-size: ${fontSize}px;
      --ga-reading-font: ${readingFont};
      --ga-line-height: ${lineHeight};
      --ga-paragraph-gap: ${paragraphGap}px;
    }

    /* 1. 全局背景与渲染质感 */
    ::selection {
      background: ${selectionBg};
      color: var(--ga-text);
    }
    ${
      !backdrop
        ? `
    html {
      color-scheme: dark !important;
      background: var(--ga-bg) !important;
      background-color: var(--ga-bg) !important;
      color: var(--ga-text) !important;
      font-family: ${FONT_STACK} !important;
      -webkit-font-smoothing: antialiased;
    }

    body {
      color-scheme: dark !important;
      background: transparent !important;
      background-color: transparent !important;
      color: var(--ga-text) !important;
      font-family: ${FONT_STACK} !important;
      -webkit-font-smoothing: antialiased;
    }`
        : `
    html, body {
      color-scheme: dark !important;
      ${backdrop.rules}
      background-attachment: fixed !important;
      background-color: var(--ga-bg) !important;
      color: var(--ga-text) !important;
      font-family: ${FONT_STACK} !important;
      -webkit-font-smoothing: antialiased;
    }`
    }

    chat-app,
    bard-sidenav-container,
    mat-sidenav-container,
    mat-sidenav-content,
    .mat-drawer-container,
    .mat-drawer-content,
    main,
    [data-test-id="main-container"] {
      background: transparent !important;
      background-color: transparent !important;
    }

    /* 2. 侧边栏烟熏磨砂玻璃（仅作用于最外层侧栏，避免嵌套叠加多层模糊与边框） */
    bard-sidenav,
    mat-sidenav:not(bard-sidenav *),
    .sidenav-container:not(bard-sidenav *):not(mat-sidenav *),
    .mat-drawer:not(bard-sidenav *):not(mat-sidenav *):not(.sidenav-container *),
    nav[aria-label]:not(bard-sidenav *):not(mat-sidenav *):not(.sidenav-container *):not(.mat-drawer *),
    macro-scroller:not(bard-sidenav *):not(mat-sidenav *):not(.sidenav-container *):not(.mat-drawer *) {
      background: var(--ga-surface) !important;
      backdrop-filter: ${sidebarGlass} !important;
      -webkit-backdrop-filter: ${sidebarGlass} !important;
      border-right: 1px solid var(--ga-border) !important;
      box-shadow: var(--ga-specular) !important;
    }

    :is(bard-sidenav, mat-sidenav, .sidenav-container, .mat-drawer) :is(mat-sidenav, .sidenav-container, .mat-drawer, nav[aria-label], macro-scroller) {
      background: transparent !important;
      backdrop-filter: none !important;
      -webkit-backdrop-filter: none !important;
      border-right: none !important;
      box-shadow: none !important;
    }

    /* 3. 顶部栏发丝分割与透明融合 */
    header,
    [role="banner"]:not(header *),
    top-bar-actions:not(header *):not([role="banner"] *),
    .top-bar-container:not(header *):not([role="banner"] *):not(top-bar-actions *) {
      background: transparent !important;
      backdrop-filter: ${topbarGlass} !important;
      -webkit-backdrop-filter: ${topbarGlass} !important;
    }

    /* 4. 宽屏居中对话区 */
    .conversation-container,
    .gemini-conversation-container,
    chat-window-content .conversation-container,
    .input-area-container,
    .bottom-container > .input-area-container {
      max-width: var(--ga-chat-width) !important;
      width: 100% !important;
      margin-left: auto !important;
      margin-right: auto !important;
      background: transparent !important;
    }

    /* 5. 用户提问气泡（亚克力透光 + 顶部高光，避免外层容器与内层气泡双重叠加） */
    user-query .user-query-bubble-with-background,
    .user-query-bubble-with-background,
    user-query .query-content:not(:has(.user-query-bubble-with-background)) {
      background: var(--ga-user-bubble), linear-gradient(var(--ga-user-bubble-base), var(--ga-user-bubble-base)), var(--ga-reading-base, transparent) !important;
      backdrop-filter: none !important;
      -webkit-backdrop-filter: none !important;
      border: 1px solid var(--ga-border) !important;
      border-radius: 16px !important;
      box-shadow: ${bubbleShadow}, var(--ga-specular) !important;
      color: var(--ga-text) !important;
    }

    user-query .query-content:has(.user-query-bubble-with-background) {
      background: transparent !important;
      backdrop-filter: none !important;
      -webkit-backdrop-filter: none !important;
      border: none !important;
      box-shadow: none !important;
    }

    /* 6. 模型回复面板（烟熏亚克力 + 编辑级排版，避免外层与内层双框叠加） */
    model-response:not([data-ga-streaming="true"]):not(:last-of-type) {
      content-visibility: auto;
      contain-intrinsic-size: auto 320px;
    }

    user-query:not(:last-of-type) {
      content-visibility: auto;
      contain-intrinsic-size: auto 96px;
    }

    model-response,
    generative-ui-response:not(model-response *),
    .response-container:not(model-response *):not(generative-ui-response *) {
      display: block !important;
      background-color: transparent !important;
      background: ${cardSheen}, linear-gradient(var(--ga-model-card), var(--ga-model-card)), var(--ga-reading-card-base, transparent) !important;
      backdrop-filter: none !important;
      -webkit-backdrop-filter: none !important;
      border: 1px solid var(--ga-border) !important;
      border-radius: 18px !important;
      padding: 18px 24px !important;
      margin-bottom: 14px !important;
      box-shadow: ${cardShadow}, var(--ga-specular) !important;
      transition: border-color 0.16s ease !important;
    }

    model-response .response-container,
    model-response .presented-response-container,
    model-response .response-container-content,
    model-response generative-ui-response,
    generative-ui-response .response-container {
      background: transparent !important;
      background-color: transparent !important;
      backdrop-filter: none !important;
      -webkit-backdrop-filter: none !important;
      border: none !important;
      box-shadow: none !important;
      padding: 0 !important;
      margin-bottom: 0 !important;
    }

    model-response:hover,
    generative-ui-response:not(model-response *):hover,
    .response-container:not(model-response *):not(generative-ui-response *):hover {
      border-color: var(--ga-border-hover) !important;
    }

    message-content,
    .markdown,
    .markdown p,
    .markdown li,
    .query-text {
      font-size: var(--ga-font-size) !important;
      line-height: var(--ga-line-height) !important;
      color: var(--ga-text) !important;
    }

    ${
      cfg.rainbowText
        ? ''
        : `
    .markdown,
    .query-text {
      text-shadow: 0 1px 2px rgba(4, 6, 14, 0.52);
    }`
    }

    :is(message-content, .markdown, .query-text) {
      font-family: var(--ga-reading-font) !important;
    }

    @scope (.markdown) to (.katex, code, pre, code-block, .code-block, mat-icon, .google-symbols, [class*="material-symbols-"], .material-icons) {
      :is(p, li, h1, h2, h3, h4, blockquote, td, th) {
        font-family: var(--ga-reading-font) !important;
      }
    }

    .markdown :is(p, ul, ol):not(blockquote *):not(li *) {
      margin-top: 0 !important;
      margin-bottom: var(--ga-paragraph-gap) !important;
    }

    .markdown :is(p, ul, ol):last-child {
      margin-bottom: 0 !important;
    }

    .markdown h1,
    .markdown h2,
    .markdown h3,
    .markdown h4 {
      color: var(--ga-text) !important;
      font-weight: 600 !important;
      letter-spacing: -0.015em !important;
      margin-top: 1.15em !important;
      margin-bottom: 0.55em !important;
    }

    .markdown h1,
    .markdown h2 {
      padding-bottom: 6px !important;
      border-bottom: 1px solid var(--ga-border) !important;
    }

    .markdown a {
      color: var(--ga-accent) !important;
      text-decoration-thickness: 1px !important;
      text-underline-offset: 3px !important;
    }

    .markdown li {
      margin-bottom: 5px !important;
    }

    .markdown li::marker {
      color: var(--ga-accent) !important;
      font-weight: 600 !important;
    }

    /* 引用/提示条：参考终端流光侧竖线卡片 */
    .markdown blockquote {
      background: ${quoteWash} !important;
      border-left: 3px solid var(--ga-accent-secondary) !important;
      border-radius: 0 10px 10px 0 !important;
      color: var(--ga-text) !important;
      padding: 10px 16px !important;
      margin: 12px 0 !important;
    }

    .markdown blockquote p {
      color: var(--ga-text) !important;
      margin-bottom: 0 !important;
    }

    .markdown hr {
      border: none !important;
      border-top: 1px solid var(--ga-border) !important;
      margin: 16px 0 !important;
    }

    /* 表格精修（主题色高辨识度边框与清晰表头层次） */
    .markdown table {
      width: 100% !important;
      border-collapse: separate !important;
      border-spacing: 0 !important;
      background: ${tableSurfaceBg} !important;
      border: 1.5px solid ${tableOuterBorder} !important;
      border-radius: 12px !important;
      overflow: hidden !important;
      margin: 12px 0 !important;
      box-shadow: 0 3px 10px rgba(0, 0, 0, 0.18) !important;
      -webkit-text-fill-color: currentColor !important;
    }

    .markdown th,
    .markdown td {
      padding: 8px 12px !important;
      border-bottom: 1px solid ${tableCellBorder} !important;
      border-right: 1px solid ${tableCellBorder} !important;
    }

    .markdown th {
      background: ${tableHeaderBg} !important;
      color: var(--ga-accent) !important;
      font-weight: 600 !important;
      text-align: left !important;
      border-bottom: 1.5px solid ${tableHeaderBorder} !important;
    }

    .markdown td {
      color: var(--ga-text) !important;
    }

    .markdown th:last-child,
    .markdown td:last-child {
      border-right: none !important;
    }

    .markdown tr:last-child td {
      border-bottom: none !important;
    }

    .markdown tbody tr:nth-child(even) {
      background: ${tableStripeBg} !important;
    }

    .markdown tbody tr:hover {
      background: ${tableHoverBg} !important;
    }

    /* 行内资料引用胶囊与悬停来源浮窗美化 */
    .markdown :is(source-footnote, sources-carousel-inline, source-inline-chip, .source-inline-chip-container) button,
    .markdown button.multiple-button,
    message-content :is(source-footnote, sources-carousel-inline, source-inline-chip, .source-inline-chip-container) button,
    message-content button.multiple-button {
      background: ${sourcePillBg} !important;
      border: 1px solid ${sourcePillBorder} !important;
      border-radius: 999px !important;
      color: var(--ga-text) !important;
      -webkit-text-fill-color: var(--ga-text) !important;
      padding: 2px 10px !important;
      margin: 0 3px !important;
      max-width: min(320px, 100%) !important;
      box-shadow: var(--ga-specular) !important;
      vertical-align: middle !important;
      transition: background 0.16s ease, border-color 0.16s ease, box-shadow 0.16s ease, transform 0.16s ease !important;
    }

    .markdown :is(source-footnote, sources-carousel-inline, source-inline-chip, .source-inline-chip-container) button:hover,
    .markdown button.multiple-button:hover,
    message-content :is(source-footnote, sources-carousel-inline, source-inline-chip, .source-inline-chip-container) button:hover,
    message-content button.multiple-button:hover {
      background: ${sourcePillHoverBg} !important;
      border-color: var(--ga-accent) !important;
      box-shadow: 0 0 14px -4px var(--ga-border-glow), var(--ga-specular) !important;
      transform: translateY(-0.5px) !important;
    }

    .markdown :is(source-footnote, sources-carousel-inline, source-inline-chip, .source-inline-chip-container) button :is(span, div),
    .markdown button.multiple-button :is(span, div),
    message-content button.multiple-button :is(span, div) {
      max-width: min(296px, 100%) !important;
      color: inherit !important;
      -webkit-text-fill-color: inherit !important;
    }

    .markdown ${sourceWrappers} {
      color: var(--ga-text) !important;
      -webkit-text-fill-color: var(--ga-text) !important;
    }

    .markdown ${sourceCards},
    .cdk-overlay-container ${overlaySourceCards} {
      background: var(--ga-surface-elevated) !important;
      border: 1px solid ${sourcePillBorder} !important;
      border-radius: 14px !important;
      box-shadow: var(--ga-shadow), var(--ga-specular) !important;
      color: var(--ga-text) !important;
      -webkit-text-fill-color: var(--ga-text) !important;
    }

    ${docCardRules}
    ${codeMathRules}

    /* 8. 悬浮烟熏玻璃输入坞（避免外层输入坞与内层文本框双框叠加） */
    input-area-v2,
    input-area:not(input-area-v2 *),
    .input-area:not(input-area-v2 *):not(input-area *),
    .text-input-field:not(input-area-v2 *):not(input-area *),
    .input-box-wrapper:not(input-area-v2 *):not(input-area *) {
      background: var(--ga-surface-elevated) !important;
      backdrop-filter: ${inputGlass} !important;
      -webkit-backdrop-filter: ${inputGlass} !important;
      border: 1px solid var(--ga-border) !important;
      border-radius: 22px !important;
      box-shadow: var(--ga-shadow), var(--ga-specular) !important;
      transition: border-color 0.22s ease, box-shadow 0.22s ease !important;
    }

    input-area-v2 :is(.input-area, .text-input-field, .input-box-wrapper),
    input-area :is(.input-area, .text-input-field, .input-box-wrapper) {
      background: transparent !important;
      backdrop-filter: none !important;
      -webkit-backdrop-filter: none !important;
      border-color: transparent !important;
      box-shadow: none !important;
    }

    input-area-v2:focus-within,
    input-area:not(input-area-v2 *):focus-within,
    .text-input-field:not(input-area-v2 *):not(input-area *):focus-within {
      border-color: var(--ga-border-glow) !important;
      box-shadow:
        var(--ga-shadow),
        var(--ga-specular),
        0 0 0 1px var(--ga-border-glow),
        0 0 26px -6px var(--ga-border-glow) !important;
    }

    rich-textarea,
    .ql-editor,
    div[contenteditable="true"],
    textarea {
      background: transparent !important;
      color: var(--ga-text) !important;
      font-size: var(--ga-font-size) !important;
    }

    .bottom-container {
      background: transparent !important;
    }

    .bottom-container::before,
    .bottom-container::after {
      background: transparent !important;
    }

    /* 9. 推荐提示词卡片 & 弹出菜单 */
    suggestion-chip,
    .suggestion-chip {
      background: var(--ga-surface) !important;
      backdrop-filter: none !important;
      -webkit-backdrop-filter: none !important;
      border: 1px solid var(--ga-border) !important;
      border-radius: 14px !important;
      box-shadow: var(--ga-specular) !important;
      transition: transform 0.18s ease, border-color 0.18s ease, opacity 0.18s ease !important;
    }

    suggestion-chip:hover {
      transform: translateY(-2px) !important;
      border-color: var(--ga-border-glow) !important;
    }

    .mat-mdc-menu-panel,
    .mdc-menu-surface,
    mdc-dialog-container,
    .mat-mdc-dialog-surface,
    .cdk-overlay-container ${overlaySourceCards} {
      background: var(--ga-surface-elevated) !important;
      backdrop-filter: ${popupGlass} !important;
      -webkit-backdrop-filter: ${popupGlass} !important;
      border: 1px solid var(--ga-border) !important;
      border-radius: 16px !important;
      box-shadow: var(--ga-shadow), var(--ga-specular) !important;
      color: var(--ga-text) !important;
    }

    /* 10. 细长滚动条 */
    ::-webkit-scrollbar {
      width: 6px;
      height: 6px;
    }
    ::-webkit-scrollbar-track {
      background: transparent;
    }
    ::-webkit-scrollbar-thumb {
      background: ${scrollThumb};
      border-radius: 999px;
    }
    ::-webkit-scrollbar-thumb:hover {
      background: ${scrollThumbHover};
    }

    ${darkModeContrastRules}
    ${zenRules}
    ${effectsRules}

    @media (prefers-reduced-motion: reduce) {
      model-response,
      generative-ui-response,
      .response-container,
      code-block,
      .code-block,
      code-block .code-block-decoration button,
      .code-block .code-block-decoration button,
      .markdown .math-block,
      message-content .math-block,
      .markdown > .katex-display,
      .chip-lr,
      .chip-lr :is(button, [role="button"]),
      .markdown button.multiple-button,
      message-content button.multiple-button,
      suggestion-chip,
      input-area-v2,
      input-area,
      bard-sidenav,
      mat-sidenav,
      .mat-drawer,
      header,
      [role="banner"],
      top-bar-actions,
      .top-bar-container {
        transition: none !important;
      }
    }
  `;
}
