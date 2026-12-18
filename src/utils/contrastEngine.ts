/**
 * Viyana Accessibility & Contrast Engine
 * Enforces WCAG 2.1 AA/AAA contrast ratios between foreground text and surface backgrounds.
 */

export interface AccessiblePalette {
  primary: string;
  secondary: string;
  tertiary: string;
  contrastRatio: number;
  grade: 'AAA' | 'AA' | 'Adjusted';
}

function parseHex(hex: string): [number, number, number] | null {
  const clean = hex.trim().replace(/^#/, '');
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return null;
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16)
  ];
}

function channelLuminance(channel255: number): number {
  const srgb = channel255 / 255;
  return srgb <= 0.03928 ? srgb / 12.92 : Math.pow((srgb + 0.055) / 1.055, 2.4);
}

export function getRelativeLuminance(hex: string): number {
  const rgb = parseHex(hex);
  if (!rgb) return 0;
  const [r, g, b] = rgb;
  return (
    0.2126 * channelLuminance(r) +
    0.7152 * channelLuminance(g) +
    0.0722 * channelLuminance(b)
  );
}

export function getContrastRatio(fgHex: string, bgHex: string): number {
  const l1 = getRelativeLuminance(fgHex);
  const l2 = getRelativeLuminance(bgHex);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

export function getAccessiblePalette(
  theme: 'light' | 'dark',
  requestedColor?: string,
  customSurfaceHex?: string
): AccessiblePalette {
  const surfaceBg = customSurfaceHex && parseHex(customSurfaceHex)
    ? customSurfaceHex
    : theme === 'dark'
      ? '#12151e'
      : '#eef2f9';

  const isBgDark = getRelativeLuminance(surfaceBg) < 0.35;

  if (!requestedColor || requestedColor === 'auto') {
    const primary = isBgDark ? '#ffffff' : '#0f1218';
    const ratio = getContrastRatio(primary, surfaceBg);
    return {
      primary,
      secondary: isBgDark ? '#f1f5f9' : '#1e293b',
      tertiary: isBgDark ? '#e2e8f0' : '#334155',
      contrastRatio: Number(ratio.toFixed(2)),
      grade: ratio >= 7 ? 'AAA' : 'AA'
    };
  }

  const ratio = getContrastRatio(requestedColor, surfaceBg);
  // Enforce minimum 4.5:1 WCAG AA contrast on top of the active background
  if (ratio < 4.5) {
    const fallback = isBgDark ? '#ffffff' : '#0f1218';
    const fallbackRatio = getContrastRatio(fallback, surfaceBg);
    return {
      primary: fallback,
      secondary: fallback,
      tertiary: fallback,
      contrastRatio: Number(fallbackRatio.toFixed(2)),
      grade: 'Adjusted'
    };
  }

  return {
    primary: requestedColor,
    secondary: requestedColor,
    tertiary: requestedColor,
    contrastRatio: Number(ratio.toFixed(2)),
    grade: ratio >= 7 ? 'AAA' : 'AA'
  };
}
