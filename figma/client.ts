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
