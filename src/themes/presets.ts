import type { ThemeId, ThemePreset } from '../types';

/**
 * 7 套高区分度精选主题预设：
 * 涵盖暮色彩云、翡翠极光、绯夜黑金、樱吹雪夜、赛博微网、奶油琉璃、抹茶和纸。
 * 全部使用纯 CSS 渐变与玻璃材质实现，兼容 CSP 与离线 PWA。
 */
export const THEMES: Record<ThemeId, ThemePreset> = {
  woodfish: {
    id: 'woodfish',
    name: '彩云流光 · Sunset Nebula',
    tag: '暖杏粉紫彩云',
    mode: 'dark',
    bg: '#110d1f',
    backdrop:
      'radial-gradient(64% 52% at 18% 20%, rgba(251, 146, 60, 0.30) 0%, transparent 65%), ' +
      'radial-gradient(56% 50% at 74% 26%, rgba(236, 72, 153, 0.26) 0%, transparent 64%), ' +
      'radial-gradient(62% 52% at 84% 80%, rgba(99, 102, 241, 0.24) 0%, transparent 68%), ' +
      'radial-gradient(58% 46% at 24% 84%, rgba(192, 132, 252, 0.22) 0%, transparent 66%), ' +
      'linear-gradient(145deg, #171029 0%, #0e1222 55%, #160f24 100%)',
    surface: 'rgba(22, 17, 37, 0.62)',
    surfaceElevated: 'rgba(28, 21, 46, 0.80)',
    userBubble: 'linear-gradient(135deg, rgba(251, 146, 60, 0.22), rgba(236, 72, 153, 0.18))',
    modelCard: 'rgba(20, 15, 34, 0.46)',
    border: 'rgba(255, 226, 238, 0.13)',
    borderHover: 'rgba(251, 191, 36, 0.38)',
    borderGlow: 'rgba(251, 191, 36, 0.60)',
    text: '#fdf4f7',
    textMuted: '#b7a9c9',
    accent: '#fbbf24',
    accentSecondary: '#f472b6',
    inlineCodeBg: 'rgba(251, 191, 36, 0.14)',
    inlineCodeText: '#fde68a',
    codeBg: 'rgba(12, 9, 22, 0.80)',
    specular: 'inset 0 1px 0 rgba(255, 236, 245, 0.14)',
    shadow: '0 16px 42px rgba(8, 4, 18, 0.48)',
  },
  'emerald-abyss': {
    id: 'emerald-abyss',
    name: '翡翠极昼 · Emerald Aurora',
    tag: '深海青翠极光',
    mode: 'dark',
    bg: '#041412',
    backdrop:
      'radial-gradient(66% 52% at 16% 14%, rgba(16, 185, 129, 0.28) 0%, transparent 66%), ' +
      'radial-gradient(54% 48% at 86% 24%, rgba(45, 212, 191, 0.22) 0%, transparent 64%), ' +
      'radial-gradient(60% 52% at 52% 90%, rgba(56, 189, 248, 0.18) 0%, transparent 68%), ' +
      'linear-gradient(160deg, #041714 0%, #051116 60%, #031512 100%)',
    surface: 'rgba(7, 26, 23, 0.64)',
    surfaceElevated: 'rgba(10, 34, 30, 0.82)',
    userBubble: 'linear-gradient(135deg, rgba(16, 185, 129, 0.24), rgba(6, 182, 212, 0.18))',
    modelCard: 'rgba(6, 23, 20, 0.46)',
    border: 'rgba(167, 243, 208, 0.13)',
    borderHover: 'rgba(52, 211, 153, 0.40)',
    borderGlow: 'rgba(45, 212, 191, 0.58)',
    text: '#ecfdf7',
    textMuted: '#8cc2b4',
    accent: '#34d399',
    accentSecondary: '#67e8f9',
    inlineCodeBg: 'rgba(52, 211, 153, 0.14)',
    inlineCodeText: '#a7f3d0',
    codeBg: 'rgba(4, 16, 14, 0.82)',
    specular: 'inset 0 1px 0 rgba(209, 250, 229, 0.13)',
    shadow: '0 16px 40px rgba(2, 12, 10, 0.50)',
  },
  'velvet-crimson': {
    id: 'velvet-crimson',
    name: '绯夜魅影 · Velvet Crimson',
    tag: '黑曜石与香槟金',
    mode: 'dark',
    bg: '#0c070a',
    backdrop:
      'radial-gradient(60% 48% at 14% 16%, rgba(225, 29, 72, 0.25) 0%, transparent 65%), ' +
      'radial-gradient(50% 46% at 86% 18%, rgba(251, 191, 36, 0.16) 0%, transparent 64%), ' +
      'radial-gradient(58% 50% at 54% 88%, rgba(159, 18, 57, 0.22) 0%, transparent 68%), ' +
      'linear-gradient(155deg, #13080d 0%, #0a0609 60%, #16090f 100%)',
    surface: 'rgba(23, 11, 16, 0.66)',
    surfaceElevated: 'rgba(32, 15, 22, 0.84)',
    userBubble: 'linear-gradient(135deg, rgba(225, 29, 72, 0.24), rgba(245, 158, 11, 0.16))',
    modelCard: 'rgba(20, 10, 14, 0.48)',
    border: 'rgba(255, 214, 224, 0.12)',
    borderHover: 'rgba(251, 113, 133, 0.40)',
    borderGlow: 'rgba(251, 113, 133, 0.58)',
    text: '#fff1f4',
    textMuted: '#c59aa6',
    accent: '#fb7185',
    accentSecondary: '#fcd34d',
    inlineCodeBg: 'rgba(251, 113, 133, 0.14)',
    inlineCodeText: '#fecdd3',
    codeBg: 'rgba(13, 6, 9, 0.84)',
    specular: 'inset 0 1px 0 rgba(255, 228, 234, 0.12)',
    shadow: '0 16px 44px rgba(8, 2, 5, 0.56)',
  },
  'sakura-twilight': {
    id: 'sakura-twilight',
    name: '樱吹雪夜 · Sakura Twilight',
    tag: '靛蓝夜樱梦幻',
    mode: 'dark',
    bg: '#100e23',
    backdrop:
      'radial-gradient(62% 52% at 20% 16%, rgba(244, 114, 182, 0.25) 0%, transparent 66%), ' +
      'radial-gradient(54% 48% at 84% 22%, rgba(129, 140, 248, 0.24) 0%, transparent 64%), ' +
      'radial-gradient(58% 50% at 48% 88%, rgba(249, 168, 212, 0.18) 0%, transparent 68%), ' +
      'linear-gradient(150deg, #13112b 0%, #191330 55%, #0f1024 100%)',
    surface: 'rgba(24, 19, 46, 0.62)',
    surfaceElevated: 'rgba(32, 26, 60, 0.80)',
    userBubble: 'linear-gradient(135deg, rgba(249, 168, 212, 0.22), rgba(129, 140, 248, 0.20))',
    modelCard: 'rgba(21, 17, 42, 0.45)',
    border: 'rgba(245, 208, 254, 0.14)',
    borderHover: 'rgba(249, 168, 212, 0.42)',
    borderGlow: 'rgba(249, 168, 212, 0.58)',
    text: '#fdf4fb',
    textMuted: '#b9aad8',
    accent: '#f9a8d4',
    accentSecondary: '#a5b4fc',
    inlineCodeBg: 'rgba(249, 168, 212, 0.14)',
    inlineCodeText: '#fbcfe8',
    codeBg: 'rgba(14, 11, 29, 0.82)',
    specular: 'inset 0 1px 0 rgba(253, 242, 248, 0.14)',
    shadow: '0 16px 40px rgba(8, 5, 22, 0.48)',
  },
  'cyber-grid': {
    id: 'cyber-grid',
    name: '赛博霓虹 · Cyberpunk',
    tag: '电光青粉微网格',
    mode: 'dark',
    bg: '#05060b',
    backdrop:
      'linear-gradient(rgba(0, 245, 212, 0.035) 1px, transparent 1px), ' +
      'linear-gradient(90deg, rgba(0, 245, 212, 0.035) 1px, transparent 1px), ' +
      'radial-gradient(56% 48% at 15% 15%, rgba(0, 245, 212, 0.20) 0%, transparent 66%), ' +
      'radial-gradient(54% 48% at 86% 82%, rgba(255, 42, 133, 0.19) 0%, transparent 66%), ' +
      '#05060b',
    surface: 'rgba(10, 13, 22, 0.72)',
    surfaceElevated: 'rgba(15, 19, 32, 0.88)',
    userBubble: 'linear-gradient(135deg, rgba(0, 245, 212, 0.18), rgba(255, 42, 133, 0.16))',
    modelCard: 'rgba(11, 14, 24, 0.52)',
    border: 'rgba(0, 245, 212, 0.22)',
    borderHover: 'rgba(0, 245, 212, 0.50)',
    borderGlow: 'rgba(0, 245, 212, 0.72)',
    text: '#eefcff',
    textMuted: '#88a4c2',
    accent: '#00f5d4',
    accentSecondary: '#ff2a85',
    inlineCodeBg: 'rgba(0, 245, 212, 0.14)',
    inlineCodeText: '#67e8f9',
    codeBg: 'rgba(6, 8, 14, 0.90)',
    specular: 'inset 0 1px 0 rgba(0, 245, 212, 0.18)',
    shadow: '0 14px 38px rgba(0, 0, 0, 0.60)',
  },
  'ivory-silk': {
    id: 'ivory-silk',
    name: '奶油琉璃 · Ivory Porcelain',
    tag: '通透晴空奶白浅色',
    mode: 'light',
    bg: '#f7f4ee',
    backdrop:
      'radial-gradient(58% 50% at 14% 12%, rgba(253, 186, 116, 0.30) 0%, transparent 68%), ' +
      'radial-gradient(54% 48% at 86% 18%, rgba(125, 211, 252, 0.28) 0%, transparent 66%), ' +
      'radial-gradient(56% 50% at 54% 88%, rgba(216, 180, 254, 0.22) 0%, transparent 68%), ' +
      'linear-gradient(160deg, #faf8f4 0%, #f3f0ea 100%)',
    surface: 'rgba(255, 255, 255, 0.72)',
    surfaceElevated: 'rgba(255, 255, 255, 0.90)',
    userBubble: 'linear-gradient(135deg, rgba(224, 242, 254, 0.85), rgba(243, 232, 255, 0.80))',
    modelCard: 'rgba(255, 255, 255, 0.62)',
    border: 'rgba(30, 41, 59, 0.10)',
    borderHover: 'rgba(37, 99, 235, 0.32)',
    borderGlow: 'rgba(37, 99, 235, 0.46)',
    text: '#1c1917',
    textMuted: '#645c54',
    accent: '#2563eb',
    accentSecondary: '#d97706',
    inlineCodeBg: 'rgba(37, 99, 235, 0.09)',
    inlineCodeText: '#1d4ed8',
    codeBg: 'rgba(244, 241, 235, 0.92)',
    specular: 'inset 0 1px 0 rgba(255, 255, 255, 0.92)',
    shadow: '0 12px 32px rgba(45, 38, 28, 0.09)',
  },
  'matcha-paper': {
    id: 'matcha-paper',
    name: '抹茶宣纸 · Matcha Washi',
    tag: '护眼淡雅森系浅色',
    mode: 'light',
    bg: '#eef4ec',
    backdrop:
      'radial-gradient(58% 50% at 16% 14%, rgba(134, 239, 172, 0.28) 0%, transparent 68%), ' +
      'radial-gradient(52% 46% at 86% 20%, rgba(253, 230, 138, 0.26) 0%, transparent 66%), ' +
      'radial-gradient(56% 48% at 52% 88%, rgba(153, 246, 228, 0.22) 0%, transparent 68%), ' +
      'linear-gradient(160deg, #f3f7f1 0%, #e8efe6 100%)',
    surface: 'rgba(249, 253, 247, 0.74)',
    surfaceElevated: 'rgba(255, 255, 255, 0.90)',
    userBubble: 'linear-gradient(135deg, rgba(209, 250, 229, 0.84), rgba(236, 253, 245, 0.82))',
    modelCard: 'rgba(252, 255, 250, 0.64)',
    border: 'rgba(20, 48, 32, 0.11)',
    borderHover: 'rgba(5, 150, 105, 0.34)',
    borderGlow: 'rgba(5, 150, 105, 0.48)',
    text: '#14261c',
    textMuted: '#4e6858',
    accent: '#059669',
    accentSecondary: '#b45309',
    inlineCodeBg: 'rgba(5, 150, 105, 0.10)',
    inlineCodeText: '#047857',
    codeBg: 'rgba(235, 243, 233, 0.92)',
    specular: 'inset 0 1px 0 rgba(255, 255, 255, 0.90)',
    shadow: '0 12px 30px rgba(20, 48, 32, 0.08)',
  },
};

export function getThemePreset(id: string): ThemePreset {
  if (id in THEMES) {
    return THEMES[id as ThemeId];
  }
  return THEMES.woodfish;
}
