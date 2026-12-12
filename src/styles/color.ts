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
