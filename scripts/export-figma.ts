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
