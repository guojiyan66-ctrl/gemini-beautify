import { getThemePreset } from '../themes';
import type { BeautifyConfig } from '../types';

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

  const btnBg = 'rgba(255, 255, 255, 0.06)';
  const btnHover = 'rgba(255, 255, 255, 0.13)';
  const activeBg = 'rgba(122, 162, 255, 0.18)';
  const swatchBorder = 'rgba(255, 255, 255, 0.35)';
  const statusOk = '#4ade80';
  const statusErr = '#f87171';

  return `
    * { box-sizing: border-box; }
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
      border-radius: 14px 0 0 14px;
      background: ${fabBg};
      backdrop-filter: blur(18px) saturate(160%);
      -webkit-backdrop-filter: blur(18px) saturate(160%);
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
      width: 336px;
      max-width: calc(100vw - 68px);
      max-height: 84vh;
      overflow: hidden;
      padding: 16px;
      border-radius: 18px;
      background: ${bg};
      backdrop-filter: blur(26px) saturate(165%);
      -webkit-backdrop-filter: blur(26px) saturate(165%);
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
      border-radius: 12px;
      background: rgba(255, 255, 255, 0.04);
      border: 1px solid ${border};
    }
    .tab-btn {
      padding: 6px 6px;
      border-radius: 8px;
      border: 1px solid transparent;
      background: transparent;
      color: ${muted};
      font-size: 12px;
      font-weight: 500;
      cursor: pointer;
      transition: background 0.15s ease, color 0.15s ease, border-color 0.15s ease;
    }
    .tab-btn:hover { color: ${text}; background: rgba(255, 255, 255, 0.05); }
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
      max-height: calc(84vh - 205px);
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
      gap: 12px;
    }
    .tab-panel.active { display: flex; }
    .drawer-footer {
      border-top: 1px solid ${border};
      padding-top: 10px;
      display: flex;
      flex-direction: column;
      gap: 6px;
    }
    .header {
      display: flex;
      align-items: center;
      justify-content: space-between;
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
      border-radius: 8px;
      cursor: pointer;
      font-size: 14px;
    }
    .close-btn:hover { background: ${btnHover}; color: ${text}; }
    .row { display: flex; flex-direction: column; gap: 6px; }
    .row-inline {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
    }
    label { color: ${muted}; font-size: 12px; }
    .val { color: ${accent}; font-weight: 600; font-variant-numeric: tabular-nums; }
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
      grid-template-columns: repeat(3, 1fr);
      gap: 6px;
    }
    .zen-btn {
      padding: 6px 8px;
      border-radius: 9px;
      background: ${btnBg};
      border: 1px solid ${border};
      color: ${text};
      cursor: pointer;
      text-align: center;
      font-size: 11.5px;
      transition: background 0.15s ease, border-color 0.15s ease;
    }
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
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.25);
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
      font-size: 10.5px;
      color: ${muted};
      line-height: 1.2;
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
      transition: background 0.15s ease;
    }
    .btn:hover { background: ${btnHover}; }
    .btn:disabled { opacity: 0.6; cursor: wait; }
    .btn-accent {
      background: ${activeBg};
      border-color: ${activeBorder};
      font-weight: 600;
    }
    .btn-compact {
      padding: 4px 10px;
      border-radius: 8px;
      border: 1px solid ${border};
      background: ${btnBg};
      color: ${text};
      cursor: pointer;
      font-size: 11.5px;
      white-space: nowrap;
      transition: background 0.15s ease, border-color 0.15s ease;
    }
    .btn-compact:hover { background: ${btnHover}; border-color: ${activeBorder}; }
    .gallery-win,
    .rotation-win,
    .typo-win {
      position: absolute;
      inset: 10px;
      z-index: 12;
      border-radius: 14px;
      background: ${bg};
      backdrop-filter: blur(28px) saturate(170%);
      -webkit-backdrop-filter: blur(28px) saturate(170%);
      border: 1px solid ${activeBorder};
      box-shadow: ${shadow}, ${specular};
      padding: 12px;
      display: none;
      flex-direction: column;
      gap: 10px;
    }
    .rotation-win { z-index: 14; }
    .gallery-win.open,
    .rotation-win.open,
    .typo-win.open { display: flex; }
    .gallery-auto-bar,
    .typo-launch-bar {
      padding: 7px 9px;
      border-radius: 10px;
      border: 1px solid ${border};
      background: rgba(255, 255, 255, 0.04);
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
      padding: 22px 12px;
      border-radius: 12px;
      border: 1px dashed ${border};
      color: ${muted};
      font-size: 11.5px;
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
      font-size: 10px;
      font-weight: 600;
      background: ${accent};
      color: #090d16;
    }
    .gallery-del {
      position: absolute;
      top: 5px;
      right: 5px;
      width: 20px;
      height: 20px;
      border-radius: 999px;
      border: 1px solid rgba(255, 255, 255, 0.2);
      background: rgba(10, 14, 24, 0.72);
      color: #f8fafc;
      font-size: 11px;
      line-height: 1;
      cursor: pointer;
      display: flex;
      align-items: center;
      justify-content: center;
    }
    .gallery-del:hover {
      background: ${statusErr};
      border-color: ${statusErr};
    }
    .gallery-meta {
      padding: 5px 7px;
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
      font-size: 10px;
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
      border-radius: 8px;
      border: 1px solid ${border};
      background: ${btnBg};
      color: ${muted};
      font-size: 10.5px;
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
      background: rgba(8, 11, 20, 0.55);
      color: ${text};
      font-size: 10.5px;
      outline: none;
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
      border-radius: 8px;
      border: 1px solid ${border};
      background: rgba(8, 11, 20, 0.55);
      color: ${text};
      font-size: 12px;
      outline: none;
    }
    .rot-unit {
      padding: 5px 6px;
      border-radius: 8px;
      border: 1px solid ${border};
      background: rgba(8, 11, 20, 0.55);
      color: ${text};
      font-size: 12px;
      outline: none;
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
      font-size: 10px;
      color: ${muted};
      flex-shrink: 0;
    }
    .rot-move {
      width: 24px;
      height: 24px;
      padding: 0;
      border-radius: 7px;
      border: 1px solid ${border};
      background: rgba(255, 255, 255, 0.05);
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
      display: flex;
      flex-direction: column;
      gap: 6px;
    }
    .typo-font-card {
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 7px 10px;
      border-radius: 10px;
      border: 1px solid ${border};
      background: ${btnBg};
      color: ${text};
      cursor: pointer;
      text-align: left;
      transition: background 0.15s ease, border-color 0.15s ease;
    }
    .typo-font-card:hover { background: ${btnHover}; border-color: ${activeBorder}; }
    .typo-font-card.active {
      background: ${activeBg};
      border-color: ${accent};
      font-weight: 600;
    }
    .typo-font-sample {
      width: 46px;
      padding: 3px 4px;
      border-radius: 7px;
      background: rgba(255, 255, 255, 0.06);
      border: 1px solid ${border};
      text-align: center;
      font-size: 11.5px;
      color: ${accent};
      flex-shrink: 0;
    }
    .typo-preview {
      flex: 1;
      min-height: 76px;
      overflow-y: auto;
      padding: 9px 11px;
      border-radius: 10px;
      border: 1px solid ${border};
      background: rgba(8, 11, 20, 0.42);
      color: ${text};
    }
    .typo-preview p { margin: 0; }
    input[type="checkbox"] { accent-color: ${accent}; width: 15px; height: 15px; cursor: pointer; }
    .status {
      font-size: 11px;
      line-height: 1.4;
      color: ${muted};
      min-height: 15px;
    }
    .status.ok { color: ${statusOk}; }
    .status.err { color: ${statusErr}; }
  `;
}
