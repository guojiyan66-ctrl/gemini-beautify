import type { BeautifyConfig } from '../types';

export function buildEffectsCss(cfg: BeautifyConfig, isLight: boolean): string {
  const parts: string[] = [];

  if (cfg.glowHalo || cfg.rainbowText) {
    parts.push(`
      @property --ga-halo-angle {
        syntax: "<angle>";
        initial-value: 0deg;
        inherits: false;
      }

      @keyframes ga-halo-spin {
        from { --ga-halo-angle: 0deg; }
        to { --ga-halo-angle: 360deg; }
      }

      @keyframes ga-rainbow-flow {
        0% { background-position: 0% 50%; }
        100% { background-position: 100% 50%; }
      }
    `);
  }

  if (cfg.glowHalo) {
    const haloGradient =
      'conic-gradient(from var(--ga-halo-angle), #fbbf24 0deg, #f472b6 72deg, #c084fc 144deg, #38bdf8 216deg, #34d399 288deg, #fbbf24 360deg)';
    const outerBloom = isLight
      ? '0 8px 26px rgba(59, 118, 214, 0.16), 0 0 18px -4px rgba(192, 132, 252, 0.22)'
      : '0 10px 32px rgba(0, 0, 0, 0.42), 0 0 22px -4px rgba(251, 191, 36, 0.24), 0 0 32px -6px rgba(192, 132, 252, 0.22)';

    parts.push(`
      /* 旋转七彩流光光环：悬浮输入坞 */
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
        animation: ga-halo-spin 7s linear infinite;
        opacity: 0.86;
      }

      input-area-v2:focus-within::after,
      input-area:focus-within::after,
      .text-input-field:not(input-area-v2 *):not(input-area *):focus-within::after {
        opacity: 1;
        padding: 2px;
      }

      /* 旋转七彩流光光环：侧边栏当前选中会话 */
      [data-ga-active-conv="true"],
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

      [data-ga-active-conv="true"]::after,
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
        animation: ga-halo-spin 6s linear infinite;
      }
    `);
  }

  if (cfg.rainbowText) {
    const textGradient = isLight
      ? 'linear-gradient(96deg, #be185d 0%, #b45309 26%, #047857 52%, #1d4ed8 76%, #6d28d9 100%)'
      : 'linear-gradient(96deg, #fbcfe8 0%, #fde68a 26%, #a7f3d0 52%, #93c5fd 76%, #ddd6fe 100%)';

    parts.push(`
      /* AI 回复柔和粉彩彩虹文字 */
      @supports (-webkit-background-clip: text) {
        model-response .markdown p,
        model-response .markdown li,
        model-response .markdown h1,
        model-response .markdown h2,
        model-response .markdown h3,
        model-response .markdown h4,
        generative-ui-response .markdown p,
        generative-ui-response .markdown li {
          background-image: ${textGradient} !important;
          background-size: 220% 100% !important;
          -webkit-background-clip: text !important;
          background-clip: text !important;
          -webkit-text-fill-color: transparent !important;
          animation: ga-rainbow-flow 14s ease-in-out infinite alternate;
        }

        model-response .markdown :is(code, pre, mat-icon, svg, button),
        generative-ui-response .markdown :is(code, pre, mat-icon, svg, button) {
          background-image: none !important;
          -webkit-background-clip: border-box !important;
          background-clip: border-box !important;
          -webkit-text-fill-color: currentColor !important;
          animation: none !important;
        }

        model-response .markdown :not(pre) > code,
        generative-ui-response .markdown :not(pre) > code {
          -webkit-text-fill-color: var(--ga-inline-code-text) !important;
        }

        model-response .markdown a,
        generative-ui-response .markdown a {
          background-image: none !important;
          -webkit-background-clip: border-box !important;
          background-clip: border-box !important;
          -webkit-text-fill-color: var(--ga-accent) !important;
          animation: none !important;
        }
      }
    `);
  }

  if (cfg.glowHalo || cfg.rainbowText) {
    parts.push(`
      @media (prefers-reduced-motion: reduce) {
        input-area-v2::after,
        input-area::after,
        .text-input-field::after,
        [data-ga-active-conv="true"]::after,
        bard-sidenav .conversation.selected::after,
        bard-sidenav [aria-current="page"]::after,
        bard-sidenav [aria-selected="true"]::after,
        mat-sidenav [aria-current="page"]::after,
        mat-sidenav .mdc-list-item--activated::after,
        model-response .markdown p,
        model-response .markdown li,
        model-response .markdown h1,
        model-response .markdown h2,
        model-response .markdown h3,
        model-response .markdown h4,
        generative-ui-response .markdown p,
        generative-ui-response .markdown li {
          animation: none !important;
        }
      }
    `);
  }

  return parts.join('\n');
}
