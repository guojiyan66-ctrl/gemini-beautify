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
    .shortcut-hint {
      font-size: 10.5px;
      color: ${muted};
      text-align: center;
      opacity: 0.85;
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
      transition: background 0.15s ease;
    }
    .btn:hover { background: ${btnHover}; }
    .btn:disabled { opacity: 0.6; cursor: wait; }
    input[type="checkbox"] { accent-color: ${accent}; width: 15px; height: 15px; cursor: pointer; }
    .status {
      font-size: 11px;
      line-height: 1.4;
      color: ${muted};
      min-height: 15px;
    }
    .status.ok { color: ${statusOk}; }
    .status.err { color: ${statusErr}; }
    .monitor-card {
      display: flex;
      flex-direction: column;
      gap: 6px;
      padding: 10px;
      border-radius: 12px;
      background: rgba(255, 255, 255, 0.04);
      border: 1px solid ${border};
    }
    .monitor-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      font-size: 11.5px;
      font-weight: 600;
      color: ${text};
    }
    .monitor-pill {
      font-size: 10.5px;
      font-weight: 600;
      padding: 2px 7px;
      border-radius: 999px;
      background: rgba(255, 255, 255, 0.08);
      color: ${muted};
    }
    .monitor-pill.ok {
      background: rgba(74, 222, 128, 0.14);
      color: ${statusOk};
    }
    .monitor-pill.active {
      background: ${activeBg};
      color: ${accent};
    }
    .monitor-lines {
      display: flex;
      flex-direction: column;
      gap: 3px;
      font-size: 11px;
      line-height: 1.45;
      color: ${muted};
      font-variant-numeric: tabular-nums;
    }
  `;
}
