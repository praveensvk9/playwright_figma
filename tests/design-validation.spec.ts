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

    const slug = entry.figmaNodeId.replace(':', '-');
    const browserSnapPath = path.join(SNAP_BROWSER, `${slug}.png`);
    await locator.screenshot({ path: browserSnapPath });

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
