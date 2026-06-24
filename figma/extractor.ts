import { FigmaNode, PropertyBag, NormalizedColor } from '../types';

export function figmaToNormalizedColor(
  c: { r: number; g: number; b: number; a: number },
  overrideAlpha?: number
): NormalizedColor {
  return {
    r: Math.round(c.r * 255),
    g: Math.round(c.g * 255),
    b: Math.round(c.b * 255),
    a: overrideAlpha ?? c.a,
  };
}

export function extractFigmaProperties(node: FigmaNode): PropertyBag {
  const bag: PropertyBag = {};

  if (node.absoluteBoundingBox) {
    bag.x = node.absoluteBoundingBox.x;
    bag.y = node.absoluteBoundingBox.y;
    bag.width = node.absoluteBoundingBox.width;
    bag.height = node.absoluteBoundingBox.height;
  }

  const solidFill = node.fills?.find(f => f.type === 'SOLID' && f.color);
  if (solidFill?.color) {
    bag.fillColor = figmaToNormalizedColor(solidFill.color, solidFill.opacity ?? 1);
  }

  const solidStroke = node.strokes?.find(s => s.type === 'SOLID' && s.color);
  if (solidStroke?.color) bag.strokeColor = figmaToNormalizedColor(solidStroke.color);
  if (node.strokeWeight !== undefined) bag.strokeWeight = node.strokeWeight;
  if (node.cornerRadius !== undefined) bag.borderRadius = node.cornerRadius;
  if (node.opacity !== undefined) bag.opacity = node.opacity;

  if (node.style) {
    const s = node.style;
    if (s.fontFamily) bag.fontFamily = s.fontFamily;
    if (s.fontSize !== undefined) bag.fontSize = s.fontSize;
    if (s.fontWeight !== undefined) bag.fontWeight = s.fontWeight;
    if (s.lineHeightPx !== undefined) bag.lineHeight = s.lineHeightPx;
    if (s.letterSpacing !== undefined) bag.letterSpacing = s.letterSpacing;
    if (s.textAlignHorizontal) {
      bag.textAlign = s.textAlignHorizontal === 'JUSTIFIED'
        ? 'justify'
        : s.textAlignHorizontal.toLowerCase();
    }
    // Text color comes from fills on TEXT nodes
    const textFill = node.fills?.find(f => f.type === 'SOLID' && f.color);
    if (textFill?.color) bag.textColor = figmaToNormalizedColor(textFill.color);
  }

  if (node.paddingLeft !== undefined) bag.paddingLeft = node.paddingLeft;
  if (node.paddingRight !== undefined) bag.paddingRight = node.paddingRight;
  if (node.paddingTop !== undefined) bag.paddingTop = node.paddingTop;
  if (node.paddingBottom !== undefined) bag.paddingBottom = node.paddingBottom;
  if (node.itemSpacing !== undefined) bag.gap = node.itemSpacing;

  const shadows = node.effects
    ?.filter(e => e.visible && e.color && (e.type === 'DROP_SHADOW' || e.type === 'INNER_SHADOW'))
    .map(e => {
      const { r, g, b, a } = figmaToNormalizedColor(e.color!);
      const prefix = e.type === 'INNER_SHADOW' ? 'inset ' : '';
      return `${prefix}${e.offset!.x}px ${e.offset!.y}px ${e.radius ?? 0}px ${e.spread ?? 0}px rgba(${r},${g},${b},${a})`;
    });
  if (shadows?.length) bag.boxShadow = shadows.join(', ');

  if (node.characters !== undefined) bag.textContent = node.characters;

  return bag;
}
