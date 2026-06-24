# Playwright + Figma Design Validation — Implementation Plan

## What This Does
Validates a live web page against its Figma design by comparing every visual property:
- Bounding box (x, y, width, height)
- Fill color, stroke color, text color
- Font family, size, weight, line-height, letter-spacing, text-align
- Border radius, stroke weight, opacity
- Padding, gap (Auto Layout)
- Box shadows (via pixel diff)
- Text content
- Pixel-level screenshot diff (pixelmatch)

---

## Is It Possible?
**Yes.** The Figma REST API returns full design data (colors, typography, spacing, geometry) as JSON for any node. Playwright can extract computed CSS and bounding boxes from any rendered element. We map Figma properties → CSS properties, compare with tolerances, and generate an HTML report.

---

## Project Structure

```
d:/Playwright_figma/
├── config/
│   └── mapping.json          ← Figma nodeId ↔ CSS selector ↔ page URL
├── figma/
│   ├── client.ts             ← Figma REST API calls
│   └── extractor.ts          ← FigmaNode JSON → normalized PropertyBag
├── playwright/
│   └── extractor.ts          ← Locator → normalized PropertyBag (computed CSS)
├── compare/
│   ├── mapper.ts             ← Tolerances + color/number normalizers
│   ├── comparator.ts         ← Diff two PropertyBags → ComparisonResult[]
│   └── reporter.ts           ← HTML report + pixelmatch pixel diff
├── types/
│   └── index.ts              ← Shared TypeScript types
├── tests/
│   └── design-validation.spec.ts  ← Main Playwright test
├── scripts/
│   └── export-figma.ts       ← Pre-test: download Figma frame PNGs
├── snapshots/
│   ├── figma/                ← Figma exported PNGs (baseline)
│   ├── browser/              ← Playwright element screenshots
│   └── diff/                 ← pixelmatch diff images (red = mismatch)
├── reports/
│   └── index.html            ← Generated self-contained HTML report
├── .env                      ← Secrets (not committed)
├── .env.example
├── .gitignore
├── package.json
├── tsconfig.json
└── playwright.config.ts
```

---

## Figma → CSS Property Mapping

| Figma Property | CSS Equivalent | Tolerance |
|---|---|---|
| `absoluteBoundingBox {x,y,width,height}` | `locator.boundingBox()` | ±1px |
| `fills[0].color {r,g,b,a}` (0–1 range) | `background-color` (0–255 RGB) | ±5 per channel |
| `strokes[0].color` | `border-color` | ±5 per channel |
| `strokeWeight` | `border-width` | ±1px |
| `style.fontFamily` | `font-family` (first family, unquoted) | exact |
| `style.fontSize` | `font-size` | ±0.5px |
| `style.fontWeight` | `font-weight` | ±0.5 |
| `style.lineHeightPx` | `line-height` | ±0.5px |
| `style.letterSpacing` | `letter-spacing` | ±0.5px |
| `style.textAlignHorizontal` | `text-align` | exact |
| `cornerRadius` | `border-radius` | ±1px |
| `opacity` | `opacity` | ±0.05 |
| `paddingLeft/Right/Top/Bottom` | `padding-*` | ±1px |
| `itemSpacing` | `gap` | ±1px |
| `effects[DROP_SHADOW]` | `box-shadow` | pixel diff only |
| `characters` | `textContent()` | exact |
| Frame PNG vs element PNG | pixelmatch | < 500 diff pixels |

---

## Dependencies

```json
{
  "name": "playwright-figma-validator",
  "version": "1.0.0",
  "scripts": {
    "export-figma": "npx ts-node scripts/export-figma.ts",
    "test": "npx playwright test",
    "report": "npx playwright show-report reports"
  },
  "dependencies": {
    "axios": "^1.7.0",
    "dotenv": "^16.4.0",
    "pixelmatch": "^6.0.0",
    "pngjs": "^7.0.0"
  },
  "devDependencies": {
    "@playwright/test": "^1.61.1",
    "@types/node": "^22.0.0",
    "@types/pngjs": "^6.0.0",
    "ts-node": "^10.9.0",
    "typescript": "^5.5.0"
  }
}
```

---

## Environment Variables

```bash
# .env
FIGMA_API_TOKEN=figd_xxxxxxxxxxxxxxxxxxxx   # Settings → Account → Personal access tokens
FIGMA_FILE_KEY=AbCdEfGhIjKlMnOp            # From figma.com/file/<FILE_KEY>/...
BASE_URL=https://your-app.example.com
```

---

## Node-to-Selector Mapping (config/mapping.json)

The hardest part is linking a Figma node to an HTML element. This is done via a config file you populate manually:

```json
{
  "nodes": [
    {
      "figmaNodeId": "1:23",
      "selector": ".btn-primary",
      "label": "Primary Button",
      "url": "/"
    },
    {
      "figmaNodeId": "1:45",
      "selector": "h1.hero-title",
      "label": "Hero Title",
      "url": "/"
    },
    {
      "figmaNodeId": "2:10",
      "selector": ".nav-bar",
      "label": "Navigation Bar",
      "url": "/"
    }
  ]
}
```

**How to get a Figma node ID:**
1. Open your Figma file
2. Right-click any element → "Copy link to selection"
3. The URL contains `node-id=1%3A23` → URL-decode → `1:23`

---

## Key Implementation Files

### types/index.ts — Shared Types

```typescript
export interface FigmaColor { r: number; g: number; b: number; a: number } // 0–1 range
export interface FigmaRect  { x: number; y: number; width: number; height: number }

export interface FigmaNode {
  id:                   string;
  name:                 string;
  type:                 string;
  absoluteBoundingBox?: FigmaRect;
  fills?:               Array<{ type: string; color?: FigmaColor; opacity?: number }>;
  strokes?:             Array<{ type: string; color?: FigmaColor }>;
  strokeWeight?:        number;
  cornerRadius?:        number;
  opacity?:             number;
  paddingLeft?:         number;
  paddingRight?:        number;
  paddingTop?:          number;
  paddingBottom?:       number;
  itemSpacing?:         number;
  style?: {
    fontFamily?:          string;
    fontSize?:            number;
    fontWeight?:          number;
    lineHeightPx?:        number;
    letterSpacing?:       number;
    textAlignHorizontal?: 'LEFT' | 'CENTER' | 'RIGHT' | 'JUSTIFIED';
  };
  effects?: Array<{
    type: 'DROP_SHADOW' | 'INNER_SHADOW';
    color?: FigmaColor;
    offset?: { x: number; y: number };
    radius?: number;
    spread?: number;
    visible: boolean;
  }>;
  characters?: string;
}

export interface NormalizedColor { r: number; g: number; b: number; a: number } // RGB 0–255, alpha 0–1

export interface PropertyBag {
  x?: number; y?: number; width?: number; height?: number;
  fillColor?: NormalizedColor;
  strokeColor?: NormalizedColor;
  textColor?: NormalizedColor;
  strokeWeight?: number;
  borderRadius?: number;
  fontFamily?: string;
  fontSize?: number;
  fontWeight?: number;
  lineHeight?: number;
  letterSpacing?: number;
  textAlign?: string;
  paddingTop?: number; paddingRight?: number;
  paddingBottom?: number; paddingLeft?: number;
  gap?: number;
  opacity?: number;
  boxShadow?: string;
  textContent?: string;
}

export interface ComparisonResult {
  property: string;
  figmaValue: unknown;
  actualValue: unknown;
  passed: boolean;
  diff?: string;
}

export interface NodeValidationResult {
  figmaNodeId: string;
  selector: string;
  label: string;
  results: ComparisonResult[];
  pixelDiff?: number;
  passed: boolean;
}

export interface MappingEntry {
  figmaNodeId: string;
  selector: string;
  label: string;
  url?: string;
}

export interface MappingConfig { nodes: MappingEntry[] }
```

---

### figma/client.ts — Figma API

```typescript
import axios, { AxiosInstance } from 'axios';
import * as fs from 'fs';
import * as path from 'path';
import { FigmaNode } from '../types';

function buildClient(): AxiosInstance {
  const token = process.env.FIGMA_API_TOKEN;
  if (!token) throw new Error('FIGMA_API_TOKEN not set');
  return axios.create({
    baseURL: 'https://api.figma.com',
    headers: { 'X-Figma-Token': token },
    timeout: 30_000,
  });
}

export async function getFileNodes(
  fileKey: string,
  nodeIds: string[]
): Promise<Record<string, FigmaNode>> {
  const { data } = await buildClient().get(`/v1/files/${fileKey}/nodes`, {
    params: { ids: nodeIds.join(',') },
  });
  const result: Record<string, FigmaNode> = {};
  for (const [id, value] of Object.entries(data.nodes as Record<string, any>)) {
    result[id] = value.document as FigmaNode;
  }
  return result;
}

export async function exportFrameImage(
  fileKey: string,
  nodeId: string,
  outDir: string
): Promise<string> {
  const { data } = await buildClient().get(`/v1/images/${fileKey}`, {
    params: { ids: nodeId, format: 'png', scale: 1 },
  });
  const imageUrl: string = data.images[nodeId];
  if (!imageUrl) throw new Error(`No image URL for node ${nodeId}`);

  const res = await axios.get(imageUrl, { responseType: 'arraybuffer' });
  const outPath = path.join(outDir, `${nodeId.replace(':', '-')}.png`);
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(outPath, Buffer.from(res.data));
  return outPath;
}
```

---

### figma/extractor.ts — Figma JSON → PropertyBag

Critical logic: Figma colors are 0–1 floats; CSS uses 0–255 integers for RGB.

```typescript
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
```

---

### playwright/extractor.ts — Browser → PropertyBag

```typescript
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

  // fontFamily: strip quotes, take first family only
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
```

---

### compare/mapper.ts — Tolerances

```typescript
import { NormalizedColor } from '../types';

export const TOLERANCE = {
  px:    1.0,   // dimensions, spacing, border
  color: 5,     // per RGB channel (0-255)
  alpha: 0.05,  // opacity / alpha
  font:  0.5,   // font-size, line-height, letter-spacing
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
```

---

### compare/comparator.ts — Side-by-Side Diff

```typescript
import { PropertyBag, ComparisonResult, NormalizedColor } from '../types';
import { colorDistance, colorStr, withinTol, normFont, TOLERANCE } from './mapper';

export function comparePropertyBags(figma: PropertyBag, actual: PropertyBag): ComparisonResult[] {
  const results: ComparisonResult[] = [];

  // Colors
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

  // Pixel dimensions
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

  // Font metrics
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

  // fontWeight
  if (figma.fontWeight !== undefined || actual.fontWeight !== undefined) {
    const passed = withinTol(figma.fontWeight, actual.fontWeight, TOLERANCE.font);
    results.push({
      property: 'fontWeight', figmaValue: figma.fontWeight ?? 'not set',
      actualValue: actual.fontWeight ?? 'not set', passed,
    });
  }

  // opacity
  if (figma.opacity !== undefined || actual.opacity !== undefined) {
    const passed = withinTol(figma.opacity, actual.opacity, TOLERANCE.alpha);
    results.push({
      property: 'opacity', figmaValue: figma.opacity ?? 'not set',
      actualValue: actual.opacity ?? 'not set', passed,
      diff: passed ? undefined : `Δ=${Math.abs((figma.opacity ?? 0) - (actual.opacity ?? 0)).toFixed(3)}`,
    });
  }

  // fontFamily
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

  // textAlign
  if (figma.textAlign !== undefined || actual.textAlign !== undefined) {
    const passed = (figma.textAlign ?? '') === (actual.textAlign ?? '');
    results.push({
      property: 'textAlign', figmaValue: figma.textAlign ?? 'not set',
      actualValue: actual.textAlign ?? 'not set', passed,
    });
  }

  // textContent
  if (figma.textContent !== undefined) {
    const f = figma.textContent.trim();
    const a = (actual.textContent ?? '').trim();
    const passed = f === a;
    results.push({
      property: 'textContent', figmaValue: f, actualValue: a, passed,
      diff: passed ? undefined : `Expected "${f}", got "${a}"`,
    });
  }

  // boxShadow — visual only
  if (figma.boxShadow !== undefined) {
    results.push({
      property: 'boxShadow', figmaValue: figma.boxShadow,
      actualValue: actual.boxShadow ?? 'none',
      passed: true, diff: 'Validated via pixel diff',
    });
  }

  return results;
}
```

---

### compare/reporter.ts — HTML Report + Pixel Diff

```typescript
import { PNG } from 'pngjs';
import pixelmatch from 'pixelmatch';
import * as fs from 'fs';
import * as path from 'path';
import { NodeValidationResult } from '../types';

export interface PixelDiffResult { diffCount: number; diffImagePath: string }

export async function runPixelDiff(
  figmaPath: string, browserPath: string, diffPath: string
): Promise<PixelDiffResult> {
  const figmaImg   = PNG.sync.read(fs.readFileSync(figmaPath));
  const browserImg = PNG.sync.read(fs.readFileSync(browserPath));
  const width  = Math.min(figmaImg.width,  browserImg.width);
  const height = Math.min(figmaImg.height, browserImg.height);
  const diff = new PNG({ width, height });

  const diffCount = pixelmatch(figmaImg.data, browserImg.data, diff.data, width, height, {
    threshold: 0.1, includeAA: false, diffColor: [255, 0, 0],
  });

  fs.mkdirSync(path.dirname(diffPath), { recursive: true });
  fs.writeFileSync(diffPath, PNG.sync.write(diff));
  return { diffCount, diffImagePath: diffPath };
}

function b64(filePath: string): string {
  if (!fs.existsSync(filePath)) return '';
  return fs.readFileSync(filePath).toString('base64');
}

function imgTag(filePath: string, alt: string): string {
  const data = b64(filePath);
  if (!data) return `<div class="no-img">${alt}<br/><small>not found</small></div>`;
  return `<img src="data:image/png;base64,${data}" alt="${alt}" />`;
}

function badge(passed: boolean): string {
  return passed ? `<span class="pass">PASS</span>` : `<span class="fail">FAIL</span>`;
}

export function generateHtmlReport(
  validations: NodeValidationResult[],
  snapDirs: { figma: string; browser: string; diff: string },
  outputPath: string
): void {
  const total  = validations.length;
  const passed = validations.filter(v => v.passed).length;

  const sections = validations.map(v => {
    const slug = v.figmaNodeId.replace(':', '-');
    const figmaImg   = path.join(snapDirs.figma,   `${slug}.png`);
    const browserImg = path.join(snapDirs.browser, `${slug}.png`);
    const diffImg    = path.join(snapDirs.diff,    `${slug}-diff.png`);

    const rows = v.results.map(r => `
      <tr class="${r.passed ? 'ok' : 'ng'}">
        <td>${r.property}</td>
        <td><code>${String(r.figmaValue)}</code></td>
        <td><code>${String(r.actualValue)}</code></td>
        <td>${badge(r.passed)}</td>
        <td>${r.diff ?? '—'}</td>
      </tr>`).join('');

    return `
    <section>
      <h2>${v.label} ${badge(v.passed)}</h2>
      <p class="meta">
        Node: <code>${v.figmaNodeId}</code> &nbsp;|&nbsp;
        Selector: <code>${v.selector}</code>
        ${v.pixelDiff !== undefined ? `&nbsp;|&nbsp; Pixel diff: <strong>${v.pixelDiff} px</strong>` : ''}
      </p>
      <div class="imgs">
        <figure><figcaption>Figma Design</figcaption>${imgTag(figmaImg, 'Figma')}</figure>
        <figure><figcaption>Browser</figcaption>${imgTag(browserImg, 'Browser')}</figure>
        <figure><figcaption>Pixel Diff (red = mismatch)</figcaption>${imgTag(diffImg, 'Diff')}</figure>
      </div>
      <table>
        <thead><tr><th>Property</th><th>Figma</th><th>Browser</th><th>Result</th><th>Detail</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>
    </section>`;
  }).join('\n');

  const html = `<!DOCTYPE html>
<html lang="en"><head>
<meta charset="UTF-8"><title>Design Validation Report</title>
<style>
  body { font-family: system-ui; margin: 2rem; background: #f5f5f5; color: #222; }
  h1   { border-bottom: 2px solid #ddd; padding-bottom: .5rem; }
  .summary { background:#fff; border-radius:8px; padding:1rem 2rem; margin-bottom:2rem;
             box-shadow:0 1px 4px rgba(0,0,0,.1); }
  section  { background:#fff; border-radius:8px; padding:1.5rem 2rem; margin-bottom:2rem;
             box-shadow:0 1px 4px rgba(0,0,0,.1); }
  .pass { background:#22c55e; color:#fff; border-radius:4px; padding:2px 8px;
          font-size:.8rem; font-weight:700; }
  .fail { background:#ef4444; color:#fff; border-radius:4px; padding:2px 8px;
          font-size:.8rem; font-weight:700; }
  .imgs { display:flex; gap:1.5rem; margin:1rem 0; }
  .imgs figure { flex:1; text-align:center; }
  .imgs img { max-width:100%; border:1px solid #ddd; border-radius:4px; }
  .no-img { border:1px dashed #bbb; border-radius:4px; padding:2rem; color:#999; text-align:center; }
  table { width:100%; border-collapse:collapse; font-size:.9rem; }
  th,td { padding:.5rem .75rem; border:1px solid #e5e7eb; }
  th { background:#f9fafb; font-weight:600; }
  .ok { background:#f0fdf4; }
  .ng { background:#fef2f2; }
  .meta { color:#555; font-size:.9rem; }
  code { background:#f1f5f9; border-radius:3px; padding:1px 5px; font-size:.85em; }
</style>
</head><body>
<h1>Design Validation Report</h1>
<div class="summary">
  <p>Nodes: <strong>${total}</strong> &nbsp;|&nbsp;
     Passed: <strong style="color:#22c55e">${passed}</strong> &nbsp;|&nbsp;
     Failed: <strong style="color:#ef4444">${total - passed}</strong></p>
</div>
${sections}
</body></html>`;

  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  fs.writeFileSync(outputPath, html, 'utf-8');
  console.log(`Report: ${outputPath}`);
}
```

---

### tests/design-validation.spec.ts — Main Test

```typescript
import { test, expect } from '@playwright/test';
import * as fs from 'fs';
import * as path from 'path';
import * as dotenv from 'dotenv';
dotenv.config();

import { getFileNodes, exportFrameImage } from '../figma/client';
import { extractFigmaProperties } from '../figma/extractor';
import { extractBrowserProperties } from '../playwright/extractor';
import { comparePropertyBags } from '../compare/comparator';
import { runPixelDiff, generateHtmlReport } from '../compare/reporter';
import { MappingConfig, NodeValidationResult } from '../types';

const SNAP_FIGMA   = path.resolve('snapshots/figma');
const SNAP_BROWSER = path.resolve('snapshots/browser');
const SNAP_DIFF    = path.resolve('snapshots/diff');
const REPORT       = path.resolve('reports/index.html');

const mapping: MappingConfig = JSON.parse(
  fs.readFileSync(path.resolve('config/mapping.json'), 'utf-8')
);

const FILE_KEY = process.env.FIGMA_FILE_KEY!;
let figmaNodes: Record<string, any> = {};
const allResults: NodeValidationResult[] = [];

test.beforeAll(async () => {
  fs.mkdirSync(SNAP_BROWSER, { recursive: true });
  fs.mkdirSync(SNAP_DIFF,    { recursive: true });
  figmaNodes = await getFileNodes(FILE_KEY, mapping.nodes.map(n => n.figmaNodeId));
});

for (const entry of mapping.nodes) {
  test(`[${entry.label}] ${entry.selector}`, async ({ page }) => {
    await page.goto(entry.url ?? process.env.BASE_URL!);
    await page.waitForLoadState('networkidle');

    const figmaNode = figmaNodes[entry.figmaNodeId];
    if (!figmaNode) throw new Error(`Node ${entry.figmaNodeId} not in Figma response`);

    const figmaProps  = extractFigmaProperties(figmaNode);
    const locator     = page.locator(entry.selector).first();
    await locator.waitFor({ state: 'visible', timeout: 10_000 });
    const browserProps = await extractBrowserProperties(locator);
    const results      = comparePropertyBags(figmaProps, browserProps);

    // Screenshot this specific element
    const slug = entry.figmaNodeId.replace(':', '-');
    const browserSnapPath = path.join(SNAP_BROWSER, `${slug}.png`);
    await locator.screenshot({ path: browserSnapPath });

    // Pixel diff (requires export-figma to have run first)
    const figmaSnapPath = path.join(SNAP_FIGMA, `${slug}.png`);
    let pixelDiff: number | undefined;
    if (fs.existsSync(figmaSnapPath)) {
      const res = await runPixelDiff(
        figmaSnapPath, browserSnapPath,
        path.join(SNAP_DIFF, `${slug}-diff.png`)
      );
      pixelDiff = res.diffCount;
    }

    const nodeResult: NodeValidationResult = {
      figmaNodeId: entry.figmaNodeId,
      selector: entry.selector,
      label: entry.label,
      results,
      pixelDiff,
      passed: results.every(r => r.passed) && (pixelDiff === undefined || pixelDiff < 500),
    };
    allResults.push(nodeResult);

    // Soft assertions so all failures are reported before the test stops
    const failures = results.filter(r => !r.passed);
    for (const f of failures) {
      expect.soft(false,
        `${f.property}: Figma=${f.figmaValue} | Browser=${f.actualValue}${f.diff ? ' | ' + f.diff : ''}`
      ).toBe(true);
    }
    if (pixelDiff !== undefined && pixelDiff >= 500) {
      expect.soft(false, `Pixel diff too high: ${pixelDiff} pixels differ`).toBe(true);
    }
  });
}

test.afterAll(async () => {
  generateHtmlReport(allResults, { figma: SNAP_FIGMA, browser: SNAP_BROWSER, diff: SNAP_DIFF }, REPORT);
});
```

---

### scripts/export-figma.ts — Download Figma PNGs (run once before tests)

```typescript
import * as dotenv from 'dotenv';
dotenv.config();
import * as path from 'path';
import { exportFrameImage } from '../figma/client';
import mapping from '../config/mapping.json';

const FILE_KEY = process.env.FIGMA_FILE_KEY!;
const OUT_DIR  = path.resolve('snapshots/figma');

async function main() {
  for (const entry of mapping.nodes) {
    console.log(`Exporting "${entry.label}" (${entry.figmaNodeId})...`);
    const p = await exportFrameImage(FILE_KEY, entry.figmaNodeId, OUT_DIR);
    console.log(`  → ${p}`);
  }
  console.log('Done.');
}

main().catch(e => { console.error(e); process.exit(1); });
```

---

### playwright.config.ts

```typescript
import { defineConfig, devices } from '@playwright/test';
import * as dotenv from 'dotenv';
dotenv.config();

export default defineConfig({
  testDir: './tests',
  timeout: 60_000,
  reporter: [['html', { outputFolder: 'reports', open: 'never' }], ['list']],
  use: {
    baseURL: process.env.BASE_URL,
    headless: true,
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 1,   // must match Figma's 1x export scale
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
});
```

---

### tsconfig.json

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "commonjs",
    "lib": ["ES2022"],
    "strict": true,
    "esModuleInterop": true,
    "resolveJsonModule": true,
    "skipLibCheck": true
  }
}
```

---

### .env.example

```
FIGMA_API_TOKEN=figd_xxxxxxxxxxxxxxxxxxxx
FIGMA_FILE_KEY=AbCdEfGhIjKlMnOp
BASE_URL=https://your-app.example.com
```

### .gitignore

```
node_modules/
dist/
.env
snapshots/
reports/
```

---

## Step-by-Step Setup

1. **Install**
   ```bash
   npm install
   npx playwright install chromium
   ```

2. **Configure `.env`** — get `FIGMA_API_TOKEN` from Figma → Settings → Account → Personal access tokens. Get `FIGMA_FILE_KEY` from your Figma file URL.

3. **Populate `config/mapping.json`** — for each element to validate:
   - Right-click element in Figma → "Copy link to selection"
   - Extract `node-id=1%3A23` from URL → URL-decode → `1:23`
   - Find matching CSS selector in your app

4. **Export Figma baselines**
   ```bash
   npm run export-figma
   ```

5. **Run validation**
   ```bash
   npm test
   ```
   Console shows per-property failures with exact values and deltas.

6. **View HTML report**
   ```bash
   npm run report
   ```
   Opens `reports/index.html` — side-by-side images (Figma | Browser | Pixel Diff) + colour-coded property table.

---

## Known Edge Cases

| Issue | Solution |
|---|---|
| Image size mismatch for pixel diff | `deviceScaleFactor: 1` in playwright.config.ts |
| Font family quoted: `"Inter", sans-serif` | Extractor strips quotes, takes first family only |
| `style`/`characters` missing on non-TEXT nodes | Extractor guards with `if (node.style)` |
| Box shadow string format varies | Skipped for string compare; validated via pixel diff |
| Figma free plan rate limit (~10 img exports/min) | `export-figma.ts` runs sequentially |
| Figma `itemSpacing` (gap) only meaningful for flex/grid | Validate layout type before asserting `gap` |
| Figma `absoluteBoundingBox` is canvas-absolute | Browser `boundingBox()` is viewport-relative; use for width/height comparison, not x/y unless page is scrolled to top |
