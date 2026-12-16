import {
  ACTIVE_CONV_ATTR,
  POWER_SAVE_ATTR,
  STREAMING_ATTR,
  TOC_FLASH_ATTR,
} from '../constants';
import type { BeautifyConfig } from '../types';

export function buildEffectsCss(cfg: BeautifyConfig): string {
  const parts: string[] = [];
  const stopButton =
    `[${STREAMING_ATTR}="true"] :is(input-area-v2, input-area) :is(button, [role="button"]):is([aria-label*="Stop" i], [aria-label*="停止"], [aria-label*="中止"], [aria-label*="暂停"], [data-test-id*="stop"], .stop, :has(.stop-icon), :has(mat-icon[fonticon*="stop" i]))`;
  const streamingEnabled = !cfg.performanceMode && cfg.streamingGlow !== false;
  const streamingTargets = ['model-response', 'generative-ui-response', '.response-container']
    .map(origin => `${origin}[${STREAMING_ATTR}="true"]`);
  const excludedRainbowScope =
    ':not(table *):not(source-footnote *):not(sources-carousel-inline *):not(source-inline-chip *):not(.source-inline-chip-container *):not([class*="source-inline"] *):not([class*="source-footnote"] *):not([class*="source-card"] *):not([class*="citation"] *):not([role="tooltip"] *)';
  const rainbowTarget =
    `:is(${streamingTargets.join(', ')}) .markdown :is(p, li, h1, h2, h3, h4, blockquote)${excludedRainbowScope}`;

  if (!cfg.performanceMode && cfg.glowHalo) {
    parts.push(`
      @keyframes ga-halo-breathe {
        0%, 100% { opacity: 0.68; }
        50% { opacity: 1; }
      }
    `);
  }

  if (!cfg.performanceMode && cfg.rainbowText) {
    parts.push(`
      @keyframes ga-rainbow-flow {
        0% { background-position: 0% 50%; }
        100% { background-position: 100% 50%; }
      }
    `);
  }

  if (cfg.glowHalo) {
    const haloGradient =
      'conic-gradient(from 135deg, #fbbf24 0deg, #f472b6 72deg, #c084fc 144deg, #38bdf8 216deg, #34d399 288deg, #fbbf24 360deg)';
    const outerBloom =
      '0 10px 32px rgba(0, 0, 0, 0.42), 0 0 22px -4px rgba(251, 191, 36, 0.24), 0 0 32px -6px rgba(192, 132, 252, 0.22)';

    parts.push(`
      /* 流光呼吸光环：悬浮输入坞 */
      input-area-v2,
      input-area,
      .text-input-field:not(input-area-v2 *):not(input-area *) {
        position: relative !important;
        border-color: transparent !important;
        box-shadow: ${outerBloom}, var(--ga-specular) !important;
      }

      input-area-v2::after,
      input-area::after,
      .text-input-field:not(input-area-v2 *):not(input-area *)::after {
        content: "";
        position: absolute;
        inset: -1px;
        padding: 1.5px;
        border-radius: inherit;
        background: ${haloGradient};
        -webkit-mask: linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0);
        -webkit-mask-composite: xor;
        mask: linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0);
        mask-composite: exclude;
        pointer-events: none;
        ${cfg.performanceMode ? '' : 'will-change: opacity; animation: ga-halo-breathe 5s ease-in-out infinite;'}
        opacity: 0.86;
      }

      input-area-v2:focus-within::after,
      input-area:focus-within::after,
      .text-input-field:not(input-area-v2 *):not(input-area *):focus-within::after {
        opacity: 1;
        padding: 2px;
      }

      /* 流光呼吸光环：侧边栏当前选中会话 */
      [${ACTIVE_CONV_ATTR}="true"],
      bard-sidenav .conversation.selected,
      bard-sidenav [aria-current="page"],
      bard-sidenav [aria-selected="true"],
      mat-sidenav [aria-current="page"],
      mat-sidenav .mdc-list-item--activated {
        position: relative !important;
        border-radius: 12px !important;
        background: var(--ga-surface-elevated) !important;
        box-shadow: 0 0 16px -4px rgba(251, 191, 36, 0.34), 0 0 24px -8px rgba(168, 85, 247, 0.28) !important;
      }

      [${ACTIVE_CONV_ATTR}="true"]::after,
      bard-sidenav .conversation.selected::after,
      bard-sidenav [aria-current="page"]::after,
      bard-sidenav [aria-selected="true"]::after,
      mat-sidenav [aria-current="page"]::after,
      mat-sidenav .mdc-list-item--activated::after {
        content: "";
        position: absolute;
        inset: 0;
        padding: 1.5px;
        border-radius: inherit;
        background: ${haloGradient};
        -webkit-mask: linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0);
        -webkit-mask-composite: xor;
        mask: linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0);
        mask-composite: exclude;
        pointer-events: none;
        ${cfg.performanceMode ? '' : 'will-change: opacity; animation: ga-halo-breathe 4.5s ease-in-out infinite;'}
      }
    `);
  }

  if (cfg.rainbowText) {
    // 200% 宽度内铺满完整双周期高辨识度彩虹色谱，确保单行文字也能呈现明显流光渐变
    const textGradient =
      'linear-gradient(95deg, #ff8fab 0%, #ffd166 10%, #5eead4 20%, #60a5fa 30%, #c084fc 40%, #ff8fab 50%, #ffd166 60%, #5eead4 70%, #60a5fa 80%, #c084fc 90%, #ff8fab 100%)';

    const replyTarget =
      ':is(model-response, generative-ui-response, .response-container, message-content:not(user-query *)) .markdown';

    parts.push(`
      /* AI 回复高辨识度彩虹流光文字（排除表格与行内资料引用组件以保持清晰易读） */
      @supports (-webkit-background-clip: text) {
        ${replyTarget} :is(p, li, h1, h2, h3, h4, blockquote)${excludedRainbowScope} {
          background-image: ${textGradient} !important;
          background-size: 200% 100% !important;
          -webkit-background-clip: text !important;
          background-clip: text !important;
          -webkit-text-fill-color: transparent !important;
          color: transparent !important;
          text-shadow: none !important;
        }

        ${
          cfg.performanceMode
            ? ''
            : `
        ${rainbowTarget} {
          animation: ga-rainbow-flow 6s linear infinite;
        }`
        }

        ${replyTarget} :is(strong, b, em) {
          -webkit-text-fill-color: inherit !important;
        }

        ${replyTarget} :is(code-block, .code-block) .code-block-decoration,
        ${replyTarget} :is(code-block, .code-block) .code-block-decoration * {
          background-image: none !important;
          -webkit-background-clip: border-box !important;
          background-clip: border-box !important;
          -webkit-text-fill-color: currentColor !important;
          animation: none !important;
        }

        ${replyTarget} :is(.katex, .math-block, .math-inline) {
          background-image: none !important;
          -webkit-background-clip: border-box !important;
          background-clip: border-box !important;
          color: var(--ga-text) !important;
          -webkit-text-fill-color: currentColor !important;
          animation: none !important;
        }

        ${replyTarget} :is(.katex, .math-block, .math-inline) * {
          background-image: none !important;
          -webkit-background-clip: border-box !important;
          background-clip: border-box !important;
          -webkit-text-fill-color: currentColor !important;
          animation: none !important;
        }

        ${replyTarget} :is(code, pre) {
          background-image: none !important;
          -webkit-background-clip: border-box !important;
          background-clip: border-box !important;
          color: var(--ga-text);
          -webkit-text-fill-color: currentColor !important;
          animation: none !important;
        }

        ${replyTarget} :is(code, pre) * {
          background-image: none !important;
          -webkit-background-clip: border-box !important;
          background-clip: border-box !important;
          -webkit-text-fill-color: currentColor !important;
          animation: none !important;
        }

        ${replyTarget} :is(source-footnote, sources-carousel-inline, source-inline-chip, .source-inline-chip-container, inline-source-card, source-card, [class*="source-inline"], [class*="source-footnote"], [class*="source-card"], [class*="citation"], [role="tooltip"]) {
          background-image: none !important;
          -webkit-background-clip: border-box !important;
          background-clip: border-box !important;
          color: var(--ga-text) !important;
          -webkit-text-fill-color: var(--ga-text) !important;
          animation: none !important;
        }

        ${replyTarget} :is(source-footnote, sources-carousel-inline, source-inline-chip, .source-inline-chip-container, inline-source-card, source-card, [class*="source-inline"], [class*="source-footnote"], [class*="source-card"], [class*="citation"], [role="tooltip"]) * {
          background-image: none !important;
          -webkit-background-clip: border-box !important;
          background-clip: border-box !important;
          -webkit-text-fill-color: currentColor !important;
          animation: none !important;
        }

        ${replyTarget} :is(mat-icon, svg, button) {
          background-image: none !important;
          -webkit-background-clip: border-box !important;
          background-clip: border-box !important;
          color: var(--ga-text) !important;
          -webkit-text-fill-color: var(--ga-text) !important;
          animation: none !important;
        }

        ${replyTarget} :not(pre):not(.code-block *):not(code-block *) > code {
          -webkit-text-fill-color: var(--ga-inline-code-text) !important;
          color: var(--ga-inline-code-text) !important;
        }

        ${replyTarget} a {
          background-image: none !important;
          -webkit-background-clip: border-box !important;
          background-clip: border-box !important;
          -webkit-text-fill-color: var(--ga-accent) !important;
          color: var(--ga-accent) !important;
          animation: none !important;
        }
      }
    `);
  }

  if (streamingEnabled) {
    parts.push(`
      @keyframes ga-streaming-breathe {
        0%, 100% {
          opacity: 0.45;
          background-position: 0% 50%;
          box-shadow: 0 0 12px -2px var(--ga-border-glow);
        }
        50% {
          opacity: 1;
          background-position: 100% 50%;
          box-shadow: 0 0 28px 2px var(--ga-border-glow), 0 0 46px -8px var(--ga-accent);
        }
      }

      @keyframes ga-streaming-outline {
        0%, 100% {
          outline-color: var(--ga-border-hover);
        }
        50% {
          outline-color: var(--ga-accent);
        }
      }

      @keyframes ga-stop-pulse {
        0%, 100% {
          transform: scale(1);
          outline-color: var(--ga-border-glow);
          filter: drop-shadow(0 0 6px var(--ga-border-glow));
        }
        50% {
          transform: scale(1.06);
          outline-color: var(--ga-accent);
          filter: drop-shadow(0 0 14px var(--ga-border-glow));
        }
      }

      ${streamingTargets.join(',\n      ')} {
        position: relative !important;
        outline: 1.5px solid var(--ga-border-glow);
        outline-offset: 2px;
        animation: ga-streaming-outline 2.2s ease-in-out infinite;
      }

      ${streamingTargets.map(selector => `${selector}::before`).join(',\n      ')} {
        content: "";
        position: absolute;
        inset: -2px;
        padding: 2px;
        border-radius: inherit;
        background: linear-gradient(125deg, var(--ga-accent), var(--ga-accent-secondary), var(--ga-accent));
        background-size: 220% 220%;
        -webkit-mask: linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0);
        -webkit-mask-composite: xor;
        mask: linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0);
        mask-composite: exclude;
        pointer-events: none;
        z-index: 2;
        animation: ga-streaming-breathe 2.2s ease-in-out infinite;
      }

      html${stopButton} {
        border-radius: 999px !important;
        outline: 2px solid var(--ga-border-glow);
        outline-offset: 2px;
        animation: ga-stop-pulse 1.6s ease-in-out infinite;
      }
    `);
  }

  parts.push(`
    @keyframes ga-toc-target-flash {
      0% {
        outline: 2.5px solid var(--ga-accent);
        outline-offset: 4px;
        filter: drop-shadow(0 0 18px var(--ga-border-glow)) brightness(1.08);
      }
      100% {
        outline: 2.5px solid transparent;
        outline-offset: 8px;
        filter: drop-shadow(0 0 0 transparent) brightness(1);
      }
    }

    [${TOC_FLASH_ATTR}="true"] {
      border-radius: 12px !important;
      animation: ga-toc-target-flash 1.15s ease-out forwards;
    }
  `);

  const animated: string[] = [];
  if (!cfg.performanceMode && cfg.glowHalo) {
    animated.push(
      'input-area-v2::after',
      'input-area::after',
      '.text-input-field::after',
      `[${ACTIVE_CONV_ATTR}="true"]::after`,
      'bard-sidenav .conversation.selected::after',
      'bard-sidenav [aria-current="page"]::after',
      'bard-sidenav [aria-selected="true"]::after',
      'mat-sidenav [aria-current="page"]::after',
      'mat-sidenav .mdc-list-item--activated::after'
    );
  }
  if (streamingEnabled) {
    for (const selector of streamingTargets) {
      animated.push(selector, `${selector}::before`);
    }
  }
  if (!cfg.performanceMode && cfg.rainbowText) animated.push(rainbowTarget);

  // Pseudo-elements must stay outside :is(). Both state attributes belong on html.
  const pausedRoot = `html[${POWER_SAVE_ATTR}="true"]`;
  const paused = animated.map((selector) => `${pausedRoot} ${selector}`);
  if (streamingEnabled) {
    animated.push(`html${stopButton}`);
    paused.push(`${pausedRoot}${stopButton}`);
  }
  parts.push(`
    @media (prefers-reduced-motion: reduce) {
      [${TOC_FLASH_ATTR}="true"] { animation: none !important; }
      ${animated.length ? `${animated.join(',\n      ')} { animation: none !important; }` : ''}
    }
  `);
  if (paused.length) {
    parts.push(`
      /* 后台/失焦/无操作时自动暂停连续 CSS 动画，恢复即无缝继续 */
      ${paused.join(',\n      ')} {
        animation-play-state: paused !important;
      }
    `);
  }

  return parts.join('\n');
}
