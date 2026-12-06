import type { PosterState } from '../poster/state.ts';

export type Fonts = { sans: string; mono: string };
type TypeSpec = Pick<PosterState, 'headline' | 'sub' | 'align' | 'blend'>;

function wrap(ctx: CanvasRenderingContext2D, text: string, maxW: number) {
  const lines: string[] = [];
  for (const para of text.split('\n')) {
    let line = '';
    for (const word of para.split(/\s+/).filter(Boolean)) {
      const test = line ? `${line} ${word}` : word;
      if (line && ctx.measureText(test).width > maxW) {
        lines.push(line);
        line = word;
      } else line = test;
    }
    if (line) lines.push(line);
  }
  return lines;
}

/**
 * The single typography renderer for both the live preview overlay and exports.
 * Layout is in units of min(w, h), so it is identical at any resolution.
 * `composite`: true when drawing over the shader pixels (export) — applies the blend mode here;
 * the preview overlay instead gets the same blend via CSS mix-blend-mode.
 */
export function drawTypography(ctx: CanvasRenderingContext2D, t: TypeSpec, w: number, h: number, fonts: Fonts, composite: boolean) {
  const u = Math.min(w, h);
  const m = u * 0.07;
  const maxW = w - 2 * m;
  const x = t.align === 'left' ? m : t.align === 'right' ? w - m : w / 2;

  ctx.save();
  ctx.globalCompositeOperation = composite && t.blend !== 'normal' ? t.blend : 'source-over';
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = t.align;

  if (t.sub.trim()) {
    const fs = u * 0.026;
    ctx.font = `500 ${fs}px ${fonts.mono}`;
    ctx.letterSpacing = `${fs * 0.14}px`;
    ctx.textBaseline = 'top';
    ctx.fillText(t.sub.toUpperCase(), x, m, maxW);
  }

  if (t.headline.trim()) {
    let fs = u * 0.13;
    let lines: string[] = [];
    // Shrink-to-fit: at most 3 lines, every line within the margins.
    for (;;) {
      ctx.font = `600 ${fs}px ${fonts.sans}`;
      ctx.letterSpacing = `${-fs * 0.035}px`;
      lines = wrap(ctx, t.headline, maxW);
      const fits = lines.length <= 3 && lines.every((l) => ctx.measureText(l).width <= maxW);
      if (fits || fs < u * 0.03) break;
      fs *= 0.92;
    }
    const lh = fs * 0.96;
    ctx.textBaseline = 'alphabetic';
    lines.forEach((l, i) => ctx.fillText(l, x, h - m - (lines.length - 1 - i) * lh, maxW));
  }
  ctx.restore();
}
