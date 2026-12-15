import { DOWNLOAD_APP_HIDDEN_VALUE, HIDDEN_ATTR, SHARE_HIDDEN_VALUE } from '../constants';
import type { ZenPreset } from '../types';

const CLEAN_RULES = `
  /* 轻度精简：隐藏顶部「下载应用」「分享」、底部免责声明与推广提示，收紧底部留白 */
  :is(
    html body [${HIDDEN_ATTR}="${DOWNLOAD_APP_HIDDEN_VALUE}"],
    :root [${HIDDEN_ATTR}="${DOWNLOAD_APP_HIDDEN_VALUE}"],
    html body [${HIDDEN_ATTR}="${SHARE_HIDDEN_VALUE}"],
    :root [${HIDDEN_ATTR}="${SHARE_HIDDEN_VALUE}"],
    [data-test-id*="download-app"],
    [data-test-id*="get-app"],
    [data-testid*="download-app"],
    [data-testid*="get-app"],
    a[href*="gemini.google/download"],
    a[href*="play.google.com/store/apps/details?id=com.google.android.apps.bard"],
    a[href*="apps.apple.com"],
    button[aria-label*="下载应用"],
    a[aria-label*="下载应用"],
    button[aria-label="Get app" i],
    a[aria-label="Get app" i],
    button[aria-label="Download app" i],
    a[aria-label="Download app" i],
    top-bar-actions [data-test-id*="share"],
    top-bar-actions [data-testid*="share"],
    header [data-test-id*="share"],
    [role="banner"] [data-test-id*="share"],
    top-bar-actions button[aria-label*="分享"],
    top-bar-actions button[aria-label*="Share" i],
    .bottom-container .disclaimer-container,
    .bottom-container [class*="disclaimer"],
    hallucination-disclaimer,
    .hallucination-disclaimer,
    .upsell-container,
    [data-test-id*="upsell"],
    [data-testid*="upsell"],
    [data-test-id*="promo"]
  ):not(
    model-response, user-query, .markdown, .query-text, .user-query-container, generative-ui-response, .response-container,
    model-response *, user-query *, .markdown *, .query-text *, .user-query-container *, generative-ui-response *, .response-container *
  ) {
    display: none !important;
  }

  chat-window .bottom-container,
  .bottom-container {
    padding-bottom: 24px !important;
    overflow: visible !important;
  }

  chat-window .bottom-container > .input-area-container,
  .bottom-container > .input-area-container,
  .input-area-container {
    margin-bottom: 4px !important;
    overflow: visible !important;
  }
`;

const FOCUS_RULES = `
  /* 专注阅读：平时淡化边栏/顶栏与推荐卡片，悬停恢复 */
  bard-sidenav,
  mat-sidenav,
  .mat-drawer,
  header,
  [role="banner"]:not(header *),
  top-bar-actions:not(header *):not([role="banner"] *),
  .top-bar-container:not(header *):not([role="banner"] *):not(top-bar-actions *) {
    opacity: 0.30 !important;
    transition: opacity 0.22s ease !important;
  }

  bard-sidenav:hover,
  bard-sidenav:focus-within,
  mat-sidenav:hover,
  mat-sidenav:focus-within,
  .mat-drawer:hover,
  .mat-drawer:focus-within,
  header:hover,
  header:focus-within,
  [role="banner"]:not(header *):hover,
  [role="banner"]:not(header *):focus-within,
  top-bar-actions:not(header *):not([role="banner"] *):hover,
  top-bar-actions:not(header *):not([role="banner"] *):focus-within,
  .top-bar-container:not(header *):not([role="banner"] *):not(top-bar-actions *):hover,
  .top-bar-container:not(header *):not([role="banner"] *):not(top-bar-actions *):focus-within {
    opacity: 1 !important;
  }

  suggestion-chip,
  .suggestion-chip {
    opacity: 0.42 !important;
  }

  suggestion-chip:hover,
  .suggestion-chip:hover {
    opacity: 1 !important;
  }
`;

const PURE_LAYOUT_RULES = `
  /* 极致纯享：折叠侧边栏并重置内容居中，隐藏推荐卡片，顶栏悬停显形 */
  bard-sidenav,
  mat-sidenav,
  .mat-drawer {
    width: 0 !important;
    min-width: 0 !important;
    max-width: 0 !important;
    opacity: 0 !important;
    overflow: hidden !important;
    pointer-events: none !important;
    border: none !important;
  }

  mat-sidenav-content,
  .mat-drawer-content {
    margin-left: 0 !important;
    margin-right: 0 !important;
  }

  .mat-drawer-backdrop {
    display: none !important;
  }

  suggestion-chip,
  .suggestion-chip,
  .suggestion-chips-container {
    display: none !important;
  }

  header,
  [role="banner"]:not(header *),
  top-bar-actions:not(header *):not([role="banner"] *),
  .top-bar-container:not(header *):not([role="banner"] *):not(top-bar-actions *) {
    opacity: 0 !important;
    transition: opacity 0.22s ease !important;
  }

  header:hover,
  header:focus-within,
  [role="banner"]:not(header *):hover,
  [role="banner"]:not(header *):focus-within,
  top-bar-actions:not(header *):not([role="banner"] *):hover,
  top-bar-actions:not(header *):not([role="banner"] *):focus-within,
  .top-bar-container:not(header *):not([role="banner"] *):not(top-bar-actions *):hover,
  .top-bar-container:not(header *):not([role="banner"] *):not(top-bar-actions *):focus-within {
    opacity: 1 !important;
  }
`;

const CINEMA_EXTRA_RULES = `
  /* 剧场宽屏：释放横向对话视野，提升长文与代码阅读体验 */
  .conversation-container,
  .gemini-conversation-container,
  chat-window-content .conversation-container,
  .input-area-container,
  .bottom-container > .input-area-container {
    max-width: max(var(--ga-chat-width), min(92vw, 1380px)) !important;
  }

  message-content,
  .markdown,
  .markdown p,
  .markdown li {
    line-height: 1.78 !important;
  }
`;

export function buildZenCss(preset: ZenPreset): string {
  switch (preset) {
    case 'off':
      return '';
    case 'clean':
      return CLEAN_RULES;
    case 'focus':
      return `${CLEAN_RULES}\n${FOCUS_RULES}`;
    case 'pure':
      return `${CLEAN_RULES}\n${PURE_LAYOUT_RULES}`;
    case 'cinema':
      return `${CLEAN_RULES}\n${PURE_LAYOUT_RULES}\n${CINEMA_EXTRA_RULES}`;
  }
}
