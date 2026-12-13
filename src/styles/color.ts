/**
 * 按百分比缩放 CSS 颜色或渐变字符串中的所有 rgba(...) 透明度。
 */
export function scaleCssAlpha(cssValue: string, opacityPercent: number): string {
  const factor = Math.max(0, Math.min(100, opacityPercent)) / 100;
  if (factor === 1) return cssValue;

  return cssValue.replace(
    /rgba\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*,\s*([0-9]*\.?[0-9]+)\s*\)/gi,
    (_match, r: string, g: string, b: string, a: string) => {
      const baseAlpha = Number.parseFloat(a);
      if (!Number.isFinite(baseAlpha)) return _match;
      const nextAlpha = Math.max(0, Math.min(1, baseAlpha * factor));
      const formatted = Number(nextAlpha.toFixed(3)).toString();
      return `rgba(${r}, ${g}, ${b}, ${formatted})`;
    }
  );
}

/**
 * 将十六进制颜色（#RGB / #RRGGBB）转换为带受控透明度的 rgba(...) 字符串。
 */
export function hexToRgba(hex: string, alpha: number): string {
  const clampedAlpha = Math.max(0, Math.min(1, Number.isFinite(alpha) ? alpha : 0));
  const formattedAlpha = Number(clampedAlpha.toFixed(3)).toString();
  const normalized = hex.trim().replace(/^#/, '');

  let r = 8;
  let g = 11;
  let b = 18;
  if (/^[0-9a-f]{3}$/i.test(normalized)) {
    r = Number.parseInt(normalized[0] + normalized[0], 16);
    g = Number.parseInt(normalized[1] + normalized[1], 16);
    b = Number.parseInt(normalized[2] + normalized[2], 16);
  } else if (/^[0-9a-f]{6}$/i.test(normalized)) {
    r = Number.parseInt(normalized.slice(0, 2), 16);
    g = Number.parseInt(normalized.slice(2, 4), 16);
    b = Number.parseInt(normalized.slice(4, 6), 16);
  }

  return `rgba(${r}, ${g}, ${b}, ${formattedAlpha})`;
}
