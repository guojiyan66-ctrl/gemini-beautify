import { hexToRgba } from '../styles/color';
import { getThemePreset } from '../themes';
import type { BeautifyConfig } from '../types';
import { floatingGlass } from './dom';

export function buildPanelCss(cfg: BeautifyConfig): string {
  const t = getThemePreset(cfg.theme);

  const bg = cfg.enabled ? t.surfaceElevated : 'rgba(16, 21, 34, 0.90)';
  const fabBg = cfg.enabled ? t.surfaceElevated : 'rgba(20, 26, 42, 0.80)';
  const fabHover = cfg.enabled ? t.surface : 'rgba(35, 48, 78, 0.92)';
  const text = cfg.enabled ? t.text : '#eef2ff';
  const muted = cfg.enabled ? t.textMuted : '#cbd5e1';
  const accent = cfg.enabled ? t.accent : '#7aa2ff';
  const border = cfg.enabled ? t.border : 'rgba(255, 255, 255, 0.14)';
  const activeBorder = cfg.enabled ? t.borderGlow : 'rgba(122, 162, 255, 0.65)';
  const specular = cfg.enabled ? t.specular : 'inset 0 1px 0 rgba(255, 255, 255, 0.12)';
  const shadow = cfg.enabled ? t.shadow : '0 20px 50px rgba(0, 0, 0, 0.48)';

  const sectionBg = cfg.enabled ? hexToRgba(t.text, 0.035) : 'rgba(255, 255, 255, 0.035)';
  const btnBg = cfg.enabled ? hexToRgba(t.text, 0.055) : 'rgba(255, 255, 255, 0.06)';
  const btnHover = cfg.enabled ? hexToRgba(t.text, 0.115) : 'rgba(255, 255, 255, 0.13)';
  const activeBg = cfg.enabled ? hexToRgba(t.accent, 0.16) : 'rgba(122, 162, 255, 0.18)';
  const swatchBorder = cfg.enabled ? hexToRgba(t.text, 0.28) : 'rgba(255, 255, 255, 0.30)';
  const inputBg = cfg.enabled ? hexToRgba(t.bg, 0.62) : 'rgba(8, 11, 20, 0.58)';
  const statusOk = '#4ade80';
  const statusErr = '#f87171';
  const dangerBg = 'rgba(248, 113, 113, 0.16)';
  const dangerBorder = 'rgba(248, 113, 113, 0.56)';

  return `
    * { box-sizing: border-box; }
    button:focus-visible,
    input:focus-visible,
    select:focus-visible,
    summary:focus-visible,
    [tabindex]:focus-visible {
      outline: 2px solid ${accent};
      outline-offset: 2px;
    }
    .fab {
      position: absolute;
      top: 0;
      right: 0;
      transform: translateY(-50%);
      display: flex;
      align-items: center;
      justify-content: center;
      width: 36px;
      height: 48px;
      border-radius: 16px 0 0 16px;
      background: ${fabBg};
      ${floatingGlass(cfg.performanceMode, cfg.blurPx, 14, 135)}
      border: 1px solid ${activeBorder};
      border-right: none;
      color: ${accent};
      cursor: grab;
      touch-action: none;
      box-shadow: -4px 4px 20px rgba(0, 0, 0, 0.35), ${specular};
      transition: width 0.18s ease, background 0.18s ease, color 0.18s ease, box-shadow 0.18s ease;
      font-size: 16px;
      user-select: none;
    }
    .fab.dragging { cursor: grabbing; width: 42px; }
    .fab:hover {
      width: 42px;
      background: ${fabHover};
      color: ${text};
      box-shadow: -6px 6px 24px rgba(0, 0, 0, 0.45), 0 0 16px -4px ${activeBorder};
    }
    .drawer {
      position: fixed;
      top: 50%;
      right: 52px;
      transform: translateY(-50%);
      width: 344px;
      max-width: calc(100vw - 68px);
      max-height: 84vh;
      overflow: hidden;
      padding: 16px;
      border-radius: 16px;
      background: ${bg};
      ${floatingGlass(cfg.performanceMode, cfg.blurPx, 18, 135)}
      border: 1px solid ${border};
      box-shadow: ${shadow}, ${specular};
      color: ${text};
      display: none;
      flex-direction: column;
      gap: 10px;
      font-size: 13px;
    }
    .drawer.open { display: flex; }
    .tab-bar {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 6px;
      padding: 4px;
      border-radius: 10px;
      background: ${sectionBg};
      border: 1px solid ${border};
    }
    .tab-btn {
      padding: 6px 6px;
      border-radius: 6px;
      border: 1px solid transparent;
      background: transparent;
      color: ${muted};
      font-size: 12px;
      font-weight: 500;
      cursor: pointer;
      transition: background 0.15s ease, color 0.15s ease, border-color 0.15s ease;
    }
    .tab-btn:hover { color: ${text}; background: ${btnBg}; }
    .tab-btn.active {
      background: ${activeBg};
      border-color: ${activeBorder};
      color: ${text};
      font-weight: 600;
    }
    .tab-body {
      overflow-y: auto;
      display: flex;
      flex-direction: column;
      gap: 12px;
      padding-right: 2px;
      max-height: calc(84vh - 200px);
    }
    .tab-body::-webkit-scrollbar { width: 5px; }
    .tab-body::-webkit-scrollbar-track { background: transparent; }
    .tab-body::-webkit-scrollbar-thumb {
      background: rgba(150, 165, 190, 0.28);
      border-radius: 999px;
    }
    .tab-panel {
      display: none;
      flex-direction: column;
      gap: 10px;
    }
    .tab-panel.active { display: flex; }
    .section {
      display: flex;
      flex-direction: column;
      gap: 8px;
      padding: 10px;
      border-radius: 10px;
      background: ${sectionBg};
      border: 1px solid ${border};
    }
    .section-title {
      font-size: 12px;
      font-weight: 600;
      color: ${text};
      line-height: 1.3;
    }
    .scene-grid {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 6px;
    }
    .scene-btn {
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      gap: 2px;
      padding: 7px 8px;
      border-radius: 10px;
      border: 1px solid ${border};
      background: ${btnBg};
      color: ${text};
      cursor: pointer;
      text-align: left;
      transition: background 0.15s ease, border-color 0.15s ease;
    }
    .scene-btn:hover { background: ${btnHover}; border-color: ${activeBorder}; }
    .scene-btn.active {
      background: ${activeBg};
      border-color: ${activeBorder};
    }
    .scene-name {
      font-size: 12px;
      font-weight: 600;
      line-height: 1.25;
    }
    .scene-desc {
      font-size: 11px;
      color: ${muted};
      line-height: 1.25;
    }
    .drawer-footer {
      border-top: 1px solid ${border};
      padding-top: 10px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
    }
    .version-tag {
      font-size: 11px;
      color: ${muted};
      font-variant-numeric: tabular-nums;
      white-space: nowrap;
    }
    .header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding-bottom: 8px;
      border-bottom: 1px solid ${border};
    }
    .title { font-weight: 600; font-size: 14px; letter-spacing: 0.2px; }
    .close-btn {
      background: ${btnBg};
      border: none;
      color: ${muted};
      width: 26px;
      height: 26px;
      border-radius: 6px;
      cursor: pointer;
      font-size: 14px;
      flex-shrink: 0;
    }
    .close-btn:hover { background: ${btnHover}; color: ${text}; }
    .back-btn {
      padding: 4px 8px;
      border-radius: 6px;
      border: 1px solid ${border};
      background: ${btnBg};
      color: ${text};
      font-size: 12px;
      cursor: pointer;
      flex-shrink: 0;
      transition: background 0.15s ease, border-color 0.15s ease;
    }
    .back-btn:hover { background: ${btnHover}; border-color: ${activeBorder}; }
    .row { display: flex; flex-direction: column; gap: 6px; }
    .row.is-disabled { opacity: 0.65; }
    .row.is-disabled input:disabled { cursor: not-allowed; }
    .row-inline {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
    }
    .palette-wrap {
      display: flex;
      flex-direction: column;
      gap: 6px;
      padding-top: 4px;
      border-top: 1px solid ${border};
    }
    .palette-wrap.is-hidden { display: none; }
    label { color: ${muted}; font-size: 12px; }
    .val { color: ${accent}; font-weight: 600; font-size: 12px; font-variant-numeric: tabular-nums; }
    .theme-grid {
      display: grid;
      grid-template-columns: 1fr;
      gap: 6px;
    }
    .theme-btn {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 7px 10px;
      border-radius: 10px;
      background: ${btnBg};
      border: 1px solid ${border};
      color: ${text};
      cursor: pointer;
      text-align: left;
      font-size: 12px;
      transition: background 0.15s ease, border-color 0.15s ease;
    }
    .theme-btn:hover { background: ${btnHover}; }
    .theme-btn.active {
      background: ${activeBg};
      border-color: ${activeBorder};
      font-weight: 600;
    }
    .zen-grid {
      display: grid;
      grid-template-columns: repeat(2, 1fr);
      gap: 6px;
    }
    .zen-btn {
      padding: 6px 8px;
      border-radius: 10px;
      background: ${btnBg};
      border: 1px solid ${border};
      color: ${text};
      cursor: pointer;
      text-align: center;
      font-size: 12px;
      transition: background 0.15s ease, border-color 0.15s ease;
    }
    .zen-btn.span-full { grid-column: 1 / -1; }
    .zen-btn:hover { background: ${btnHover}; }
    .zen-btn.active {
      background: ${activeBg};
      border-color: ${activeBorder};
      font-weight: 600;
    }
    .hint {
      font-size: 11px;
      line-height: 1.45;
      color: ${muted};
    }
    .swatch {
      width: 30px;
      height: 18px;
      border-radius: 6px;
      border: 1px solid ${swatchBorder};
      flex-shrink: 0;
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.20);
    }
    .theme-meta {
      display: flex;
      flex-direction: column;
      gap: 1px;
      min-width: 0;
    }
    .theme-name {
      font-size: 12px;
      line-height: 1.25;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .theme-tag {
      font-size: 11px;
      color: ${muted};
      line-height: 1.25;
    }
    input[type="range"] {
      width: 100%;
      accent-color: ${accent};
      cursor: pointer;
    }
    .btn-row { display: flex; gap: 8px; }
    .btn {
      flex: 1;
      padding: 7px 10px;
      border-radius: 10px;
      border: 1px solid ${border};
      background: ${btnBg};
      color: ${text};
      cursor: pointer;
      font-size: 12px;
      white-space: nowrap;
      transition: background 0.15s ease, border-color 0.15s ease;
    }
    .btn:hover { background: ${btnHover}; }
    .btn:disabled { opacity: 0.6; cursor: wait; }
    .btn-accent {
      background: ${activeBg};
      border-color: ${activeBorder};
      font-weight: 600;
    }
    .btn-danger-confirm {
      background: ${dangerBg};
      border-color: ${dangerBorder};
      color: ${statusErr};
      font-weight: 600;
    }
    .btn-compact {
      padding: 4px 10px;
      border-radius: 10px;
      border: 1px solid ${border};
      background: ${btnBg};
      color: ${text};
      cursor: pointer;
      font-size: 12px;
      white-space: nowrap;
      transition: background 0.15s ease, border-color 0.15s ease;
    }
    .btn-compact:hover { background: ${btnHover}; border-color: ${activeBorder}; }
    .fold {
      border-radius: 10px;
      border: 1px solid ${border};
      background: ${btnBg};
      overflow: hidden;
    }
    .fold-summary {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding: 8px 10px;
      font-size: 12px;
      font-weight: 600;
      color: ${text};
      cursor: pointer;
      list-style: none;
    }
    .fold-summary::-webkit-details-marker { display: none; }
    .fold-meta {
      font-size: 11px;
      font-weight: 500;
      color: ${accent};
      font-variant-numeric: tabular-nums;
    }
    .fold-body {
      padding: 8px 10px 10px;
      border-top: 1px solid ${border};
      display: flex;
      flex-direction: column;
      gap: 10px;
    }
    .gallery-win,
    .rotation-win {
      position: absolute;
      inset: 10px;
      z-index: 12;
      border-radius: 16px;
      background: ${bg};
      ${floatingGlass(cfg.performanceMode, cfg.blurPx, 20, 135)}
      border: 1px solid ${activeBorder};
      box-shadow: ${shadow}, ${specular};
      padding: 12px;
      display: none;
      flex-direction: column;
      gap: 10px;
    }
    .rotation-win { z-index: 14; }
    .gallery-win.open,
    .rotation-win.open { display: flex; }
    .gallery-auto-bar {
      padding: 8px 10px;
      border-radius: 10px;
      border: 1px solid ${border};
      background: ${btnBg};
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
    .gallery-grid {
      display: grid;
      grid-template-columns: repeat(2, 1fr);
      gap: 8px;
      overflow-y: auto;
      padding-right: 2px;
      flex: 1;
      align-content: start;
    }
    .gallery-grid::-webkit-scrollbar { width: 5px; }
    .gallery-grid::-webkit-scrollbar-track { background: transparent; }
    .gallery-grid::-webkit-scrollbar-thumb {
      background: rgba(150, 165, 190, 0.28);
      border-radius: 999px;
    }
    .gallery-empty {
      grid-column: 1 / -1;
      padding: 20px 12px;
      border-radius: 10px;
      border: 1px dashed ${border};
      color: ${muted};
      font-size: 12px;
      line-height: 1.55;
      text-align: center;
    }
    .gallery-card {
      position: relative;
      display: flex;
      flex-direction: column;
      border-radius: 10px;
      overflow: hidden;
      border: 1px solid ${border};
      background: ${btnBg};
      cursor: pointer;
      padding: 0;
      text-align: left;
      color: ${text};
      transition: border-color 0.15s ease, transform 0.15s ease, box-shadow 0.15s ease;
    }
    .gallery-card:hover {
      border-color: ${activeBorder};
      transform: translateY(-1px);
    }
    .gallery-card.active {
      border-color: ${accent};
      box-shadow: 0 0 0 1px ${accent}, 0 6px 18px -6px ${activeBorder};
    }
    .gallery-thumb {
      width: 100%;
      height: 76px;
      object-fit: cover;
      display: block;
      background: rgba(0, 0, 0, 0.25);
    }
    .gallery-badge {
      position: absolute;
      top: 5px;
      left: 5px;
      padding: 1px 6px;
      border-radius: 999px;
      font-size: 11px;
      font-weight: 600;
      background: ${accent};
      color: #090d16;
    }
    .gallery-del {
      position: absolute;
      top: 5px;
      right: 5px;
      min-width: 22px;
      height: 22px;
      padding: 0 5px;
      border-radius: 999px;
      border: 1px solid rgba(255, 255, 255, 0.22);
      background: rgba(10, 14, 24, 0.76);
      color: #f8fafc;
      font-size: 11px;
      line-height: 1;
      cursor: pointer;
      display: flex;
      align-items: center;
      justify-content: center;
      transition: background 0.15s ease, border-color 0.15s ease;
    }
    .gallery-del:hover,
    .gallery-del.confirming {
      background: ${statusErr};
      border-color: ${statusErr};
      color: #090d16;
      font-weight: 600;
    }
    .gallery-meta {
      padding: 6px 8px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 4px;
    }
    .gallery-name {
      font-size: 11px;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      min-width: 0;
    }
    .gallery-size {
      font-size: 11px;
      color: ${muted};
      flex-shrink: 0;
    }
    .gallery-theme-bar {
      display: grid;
      grid-template-columns: repeat(5, 1fr);
      gap: 4px;
    }
    .gallery-theme-chip {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 4px;
      padding: 4px 3px;
      border-radius: 6px;
      border: 1px solid ${border};
      background: ${btnBg};
      color: ${muted};
      font-size: 11px;
      cursor: pointer;
      white-space: nowrap;
      transition: border-color 0.15s ease, background 0.15s ease, color 0.15s ease;
    }
    .gallery-theme-chip:hover { background: ${btnHover}; color: ${text}; }
    .gallery-theme-chip.bound {
      border-color: ${activeBorder};
      color: ${text};
    }
    .gallery-theme-chip.active {
      background: ${activeBg};
      border-color: ${accent};
      color: ${text};
      font-weight: 600;
    }
    .gallery-theme-dot {
      width: 7px;
      height: 7px;
      border-radius: 999px;
      flex-shrink: 0;
    }
    .gallery-bind {
      width: 100%;
      padding: 4px 6px;
      border: none;
      border-top: 1px solid ${border};
      background: ${inputBg};
      color: ${text};
      font-size: 11px;
      cursor: pointer;
    }
    .gallery-bind.matched {
      color: ${accent};
      font-weight: 600;
    }
    .gallery-bind option {
      background: #121624;
      color: #eef2ff;
    }
    .rotation-intervals {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 6px;
    }
    .rotation-custom {
      display: flex;
      align-items: center;
      gap: 6px;
    }
    .rot-num {
      width: 68px;
      padding: 5px 7px;
      border-radius: 10px;
      border: 1px solid ${border};
      background: ${inputBg};
      color: ${text};
      font-size: 12px;
    }
    .rot-unit {
      padding: 5px 6px;
      border-radius: 10px;
      border: 1px solid ${border};
      background: ${inputBg};
      color: ${text};
      font-size: 12px;
      cursor: pointer;
    }
    .rot-unit option {
      background: #121624;
      color: #eef2ff;
    }
    .rotation-list {
      display: flex;
      flex-direction: column;
      gap: 6px;
      overflow-y: auto;
      padding-right: 2px;
      flex: 1;
    }
    .rotation-list::-webkit-scrollbar { width: 5px; }
    .rotation-list::-webkit-scrollbar-track { background: transparent; }
    .rotation-list::-webkit-scrollbar-thumb {
      background: rgba(150, 165, 190, 0.28);
      border-radius: 999px;
    }
    .rotation-item {
      display: flex;
      align-items: center;
      gap: 7px;
      padding: 6px 8px;
      border-radius: 10px;
      border: 1px solid ${border};
      background: ${btnBg};
      font-size: 12px;
    }
    .rotation-item.off { opacity: 0.58; }
    .rotation-rank {
      width: 20px;
      font-size: 11px;
      font-weight: 600;
      color: ${accent};
      text-align: center;
      font-variant-numeric: tabular-nums;
      flex-shrink: 0;
    }
    .rotation-item-name {
      flex: 1;
      min-width: 0;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .rotation-item-tag {
      font-size: 11px;
      color: ${muted};
      flex-shrink: 0;
    }
    .rot-move {
      width: 24px;
      height: 24px;
      padding: 0;
      border-radius: 6px;
      border: 1px solid ${border};
      background: ${sectionBg};
      color: ${text};
      cursor: pointer;
      font-size: 12px;
      flex-shrink: 0;
    }
    .rot-move:hover:not(:disabled) {
      background: ${btnHover};
      border-color: ${activeBorder};
    }
    .rot-move:disabled { opacity: 0.35; cursor: not-allowed; }
    .typo-fonts {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 6px;
    }
    .typo-font-card {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 4px;
      padding: 7px 6px;
      border-radius: 10px;
      border: 1px solid ${border};
      background: ${btnBg};
      color: ${text};
      cursor: pointer;
      text-align: center;
      transition: background 0.15s ease, border-color 0.15s ease;
    }
    .typo-font-card:hover { background: ${btnHover}; border-color: ${activeBorder}; }
    .typo-font-card.active {
      background: ${activeBg};
      border-color: ${accent};
      font-weight: 600;
    }
    .typo-font-sample {
      width: 100%;
      padding: 3px 4px;
      border-radius: 6px;
      background: ${sectionBg};
      border: 1px solid ${border};
      text-align: center;
      font-size: 12px;
      color: ${accent};
    }
    .typo-font-label {
      font-size: 11px;
      line-height: 1.25;
      white-space: nowrap;
    }
    input[type="checkbox"] { accent-color: ${accent}; width: 15px; height: 15px; cursor: pointer; flex-shrink: 0; }
    .status {
      font-size: 11px;
      line-height: 1.4;
      color: ${muted};
      min-height: 15px;
    }
    .status.ok { color: ${statusOk}; }
    .status.err { color: ${statusErr}; }
    @media (prefers-reduced-motion: reduce) {
      *, *::before, *::after {
        transition: none !important;
        animation: none !important;
      }
    }
  `;
}
