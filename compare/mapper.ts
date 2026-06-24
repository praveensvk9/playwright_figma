import { NormalizedColor } from '../types';

export const TOLERANCE = {
  px:    1.0,
  color: 5,
  alpha: 0.05,
  font:  0.5,
};

export function colorDistance(a: NormalizedColor, b: NormalizedColor) {
  const rD = Math.abs(a.r - b.r);
  const gD = Math.abs(a.g - b.g);
  const bD = Math.abs(a.b - b.b);
  const aD = Math.abs(a.a - b.a);
  return {
    rD, gD, bD, aD,
    passes: rD <= TOLERANCE.color && gD <= TOLERANCE.color &&
            bD <= TOLERANCE.color && aD <= TOLERANCE.alpha,
  };
}

export function colorStr(c: NormalizedColor): string {
  return `rgba(${c.r}, ${c.g}, ${c.b}, ${c.a.toFixed(2)})`;
}

export function withinTol(a?: number, b?: number, tol?: number): boolean {
  if (a === undefined && b === undefined) return true;
  if (a === undefined || b === undefined) return false;
  return Math.abs(a - b) <= (tol ?? TOLERANCE.px);
}

export function normFont(s: string): string {
  return s.toLowerCase().replace(/\s+/g, ' ').trim();
}
