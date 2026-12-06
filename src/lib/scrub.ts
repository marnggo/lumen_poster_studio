// Pure value math shared by every instrument (ruler, meter, dial, numeral).

export type Range = { min: number; max: number; step: number };

export function snap(v: number, { min, max, step }: Range): number {
  const s = Math.round((v - min) / step) * step + min;
  return Math.min(max, Math.max(min, Number(s.toFixed(6))));
}

/** WAI-ARIA slider keys. Returns null for keys a slider doesn't handle. */
export function keyStep(v: number, key: string, r: Range): number | null {
  const big = (r.max - r.min) / 10;
  switch (key) {
    case 'ArrowUp':
    case 'ArrowRight':
      return snap(v + r.step, r);
    case 'ArrowDown':
    case 'ArrowLeft':
      return snap(v - r.step, r);
    case 'PageUp':
      return snap(v + big, r);
    case 'PageDown':
      return snap(v - big, r);
    case 'Home':
      return r.min;
    case 'End':
      return r.max;
    default:
      return null;
  }
}

/** Fraction 0..1 of the range, for drawing fills, arcs and lit bars. */
export const fraction = (v: number, { min, max }: Range) => (v - min) / (max - min);
