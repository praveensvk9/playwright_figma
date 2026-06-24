import { Locator } from '@playwright/test';
import { PropertyBag, NormalizedColor } from '../types';

export function parseCssColor(css: string): NormalizedColor | undefined {
  if (!css || css === 'transparent' || css === 'none') return undefined;
  const m = css.match(/rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)/);
  if (!m) return undefined;
  return {
    r: parseFloat(m[1]),
    g: parseFloat(m[2]),
    b: parseFloat(m[3]),
    a: m[4] !== undefined ? parseFloat(m[4]) : 1,
  };
}

function px(value: string): number | undefined {
  const n = parseFloat(value);
  return isNaN(n) ? undefined : n;
}

export async function extractBrowserProperties(locator: Locator): Promise<PropertyBag> {
  const bag: PropertyBag = {};

  const bb = await locator.boundingBox();
  if (bb) { bag.x = bb.x; bag.y = bb.y; bag.width = bb.width; bag.height = bb.height; }

  const s = await locator.evaluate((el: Element) => {
    const cs = window.getComputedStyle(el);
    return {
      backgroundColor: cs.backgroundColor,
      color:           cs.color,
      borderColor:     cs.borderColor,
      borderWidth:     cs.borderWidth,
      borderRadius:    cs.borderRadius,
      fontFamily:      cs.fontFamily,
      fontSize:        cs.fontSize,
      fontWeight:      cs.fontWeight,
      lineHeight:      cs.lineHeight,
      letterSpacing:   cs.letterSpacing,
      textAlign:       cs.textAlign,
      paddingTop:      cs.paddingTop,
      paddingRight:    cs.paddingRight,
      paddingBottom:   cs.paddingBottom,
      paddingLeft:     cs.paddingLeft,
      gap:             cs.gap,
      opacity:         cs.opacity,
      boxShadow:       cs.boxShadow,
    };
  });

  bag.fillColor   = parseCssColor(s.backgroundColor);
  bag.textColor   = parseCssColor(s.color);
  bag.strokeColor = parseCssColor(s.borderColor);
  if (s.borderWidth) bag.strokeWeight = px(s.borderWidth);
  if (s.borderRadius) bag.borderRadius = px(s.borderRadius);

  if (s.fontFamily) {
    bag.fontFamily = s.fontFamily.split(',')[0].trim().replace(/^["']|["']$/g, '');
  }
  if (s.fontSize)      bag.fontSize      = px(s.fontSize);
  if (s.fontWeight)    bag.fontWeight    = parseFloat(s.fontWeight);
  if (s.lineHeight && s.lineHeight !== 'normal') bag.lineHeight = px(s.lineHeight);
  if (s.letterSpacing && s.letterSpacing !== 'normal') bag.letterSpacing = px(s.letterSpacing);
  if (s.textAlign)     bag.textAlign     = s.textAlign;

  bag.paddingTop    = px(s.paddingTop);
  bag.paddingRight  = px(s.paddingRight);
  bag.paddingBottom = px(s.paddingBottom);
  bag.paddingLeft   = px(s.paddingLeft);
  if (s.gap && s.gap !== 'normal') bag.gap = px(s.gap);
  if (s.opacity) bag.opacity = parseFloat(s.opacity);
  if (s.boxShadow && s.boxShadow !== 'none') bag.boxShadow = s.boxShadow;

  const text = await locator.textContent();
  if (text?.trim()) bag.textContent = text.trim();

  return bag;
}
