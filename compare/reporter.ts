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
