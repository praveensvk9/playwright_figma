import { PropertyBag, ComparisonResult, NormalizedColor } from '../types';
import { colorDistance, colorStr, withinTol, normFont, TOLERANCE } from './mapper';

export function comparePropertyBags(figma: PropertyBag, actual: PropertyBag): ComparisonResult[] {
  const results: ComparisonResult[] = [];

  for (const key of ['fillColor', 'strokeColor', 'textColor'] as const) {
    const f = figma[key] as NormalizedColor | undefined;
    const a = actual[key] as NormalizedColor | undefined;
    if (f === undefined && a === undefined) continue;
    if (!f || !a) {
      results.push({ property: key, figmaValue: f ? colorStr(f) : 'not set',
        actualValue: a ? colorStr(a) : 'not set', passed: false, diff: 'One side missing' });
      continue;
    }
    const d = colorDistance(f, a);
    results.push({
      property: key, figmaValue: colorStr(f), actualValue: colorStr(a), passed: d.passes,
      diff: d.passes ? undefined : `ΔR=${d.rD} ΔG=${d.gD} ΔB=${d.bD} Δα=${d.aD.toFixed(3)}`,
    });
  }

  for (const key of ['x','y','width','height','strokeWeight','borderRadius',
                      'paddingTop','paddingRight','paddingBottom','paddingLeft','gap'] as const) {
    const f = figma[key] as number | undefined;
    const a = actual[key] as number | undefined;
    if (f === undefined && a === undefined) continue;
    const passed = withinTol(f, a, TOLERANCE.px);
    results.push({
      property: key, figmaValue: f ?? 'not set', actualValue: a ?? 'not set', passed,
      diff: passed ? undefined : `Δ=${f !== undefined && a !== undefined ? Math.abs(f-a).toFixed(2) : 'N/A'} (±${TOLERANCE.px}px)`,
    });
  }

  for (const key of ['fontSize','lineHeight','letterSpacing'] as const) {
    const f = figma[key] as number | undefined;
    const a = actual[key] as number | undefined;
    if (f === undefined && a === undefined) continue;
    const passed = withinTol(f, a, TOLERANCE.font);
    results.push({
      property: key, figmaValue: f ?? 'not set', actualValue: a ?? 'not set', passed,
      diff: passed ? undefined : `Δ=${f !== undefined && a !== undefined ? Math.abs(f-a).toFixed(2) : 'N/A'} (±${TOLERANCE.font}px)`,
    });
  }

  if (figma.fontWeight !== undefined || actual.fontWeight !== undefined) {
    const passed = withinTol(figma.fontWeight, actual.fontWeight, TOLERANCE.font);
    results.push({
      property: 'fontWeight', figmaValue: figma.fontWeight ?? 'not set',
      actualValue: actual.fontWeight ?? 'not set', passed,
    });
  }

  if (figma.opacity !== undefined || actual.opacity !== undefined) {
    const passed = withinTol(figma.opacity, actual.opacity, TOLERANCE.alpha);
    results.push({
      property: 'opacity', figmaValue: figma.opacity ?? 'not set',
      actualValue: actual.opacity ?? 'not set', passed,
      diff: passed ? undefined : `Δ=${Math.abs((figma.opacity ?? 0) - (actual.opacity ?? 0)).toFixed(3)}`,
    });
  }

  if (figma.fontFamily !== undefined || actual.fontFamily !== undefined) {
    const f = normFont(figma.fontFamily ?? '');
    const a = normFont(actual.fontFamily ?? '');
    const passed = f === a;
    results.push({
      property: 'fontFamily', figmaValue: figma.fontFamily ?? 'not set',
      actualValue: actual.fontFamily ?? 'not set', passed,
      diff: passed ? undefined : `"${f}" ≠ "${a}"`,
    });
  }

  if (figma.textAlign !== undefined || actual.textAlign !== undefined) {
    const passed = (figma.textAlign ?? '') === (actual.textAlign ?? '');
    results.push({
      property: 'textAlign', figmaValue: figma.textAlign ?? 'not set',
      actualValue: actual.textAlign ?? 'not set', passed,
    });
  }

  if (figma.textContent !== undefined) {
    const f = figma.textContent.trim();
    const a = (actual.textContent ?? '').trim();
    const passed = f === a;
    results.push({
      property: 'textContent', figmaValue: f, actualValue: a, passed,
      diff: passed ? undefined : `Expected "${f}", got "${a}"`,
    });
  }

  if (figma.boxShadow !== undefined) {
    results.push({
      property: 'boxShadow', figmaValue: figma.boxShadow,
      actualValue: actual.boxShadow ?? 'none',
      passed: true, diff: 'Validated via pixel diff',
    });
  }

  return results;
}
