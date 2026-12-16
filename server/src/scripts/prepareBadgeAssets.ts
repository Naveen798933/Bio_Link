import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const ROOT_DIR = path.resolve(process.cwd(), '..').endsWith('Bio website')
  ? path.resolve(process.cwd(), '..')
  : process.cwd().endsWith('server')
    ? path.resolve(process.cwd(), '..')
    : process.cwd();

const ORIG_DIR = path.join(ROOT_DIR, 'assets', 'certificates', 'badges', 'original');
const TRANS_DIR = path.join(ROOT_DIR, 'assets', 'certificates', 'badges', 'transparent');
const PUBLIC_CERTS_DIR = path.join(ROOT_DIR, 'public', 'assets', 'certificates');
const PUBLIC_BADGES_DIR = path.join(PUBLIC_CERTS_DIR, 'badges');

type BadgeTier = 'bronze' | 'silver' | 'gold' | 'platinum';
const TIERS: BadgeTier[] = ['bronze', 'silver', 'gold', 'platinum'];

function isExteriorBlack(r: number, g: number, b: number, threshold = 24): boolean {
  return r <= threshold && g <= threshold && b <= threshold;
}

/**
 * Removes ONLY the exterior black backdrop using 4-connected flood fill starting
 * from all border pixels so dark inner areas (navy/brown inner shields & text)
 * remain 100% opaque. Applies 2px soft alpha feathering on boundary pixels.
 */
async function removeOuterBlackBackground(inputPath: string, outputPath: string): Promise<{ width: number; height: number }> {
  const { data, info } = await sharp(inputPath)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const width = info.width;
  const height = info.height;
  const totalPixels = width * height;
  const visited = new Uint8Array(totalPixels);
  const isBg = new Uint8Array(totalPixels);
  const queue = new Int32Array(totalPixels);
  let head = 0;
  let tail = 0;

  const enqueue = (idx: number) => {
    if (visited[idx]) return;
    const o = idx * 4;
    if (isExteriorBlack(data[o], data[o + 1], data[o + 2], 26)) {
      visited[idx] = 1;
      isBg[idx] = 1;
      queue[tail++] = idx;
    }
  };

  // Seed flood fill from all 4 image edges
  for (let x = 0; x < width; x++) {
    enqueue(x);
    enqueue((height - 1) * width + x);
  }
  for (let y = 1; y < height - 1; y++) {
    enqueue(y * width);
    enqueue(y * width + (width - 1));
  }

  while (head < tail) {
    const idx = queue[head++];
    const x = idx % width;
    const y = (idx - x) / width;

    if (x > 0) enqueue(idx - 1);
    if (x < width - 1) enqueue(idx + 1);
    if (y > 0) enqueue(idx - width);
    if (y < height - 1) enqueue(idx + width);
  }

  // Zero out alpha for background pixels and softly feather 1-pixel fringe
  for (let i = 0; i < totalPixels; i++) {
    const o = i * 4;
    if (isBg[i]) {
      data[o + 3] = 0;
      continue;
    }

    const x = i % width;
    const y = (i - x) / width;
    let bgNeighbors = 0;
    if (x > 0 && isBg[i - 1]) bgNeighbors++;
    if (x < width - 1 && isBg[i + 1]) bgNeighbors++;
    if (y > 0 && isBg[i - width]) bgNeighbors++;
    if (y < height - 1 && isBg[i + width]) bgNeighbors++;

    if (bgNeighbors > 0) {
      const lum = 0.2126 * data[o] + 0.7152 * data[o + 1] + 0.0722 * data[o + 2];
      if (lum < 48) {
        data[o + 3] = Math.max(0, Math.round(((lum - 12) / 36) * 200));
      } else {
        data[o + 3] = Math.round(255 - bgNeighbors * 24);
      }
    }
  }

  // Trim transparent outer margins lightly with 6px uniform padding for clean contain fit
  await sharp(data, {
    raw: { width, height, channels: 4 },
  })
    .trim({ threshold: 1 })
    .extend({
      top: 8,
      bottom: 8,
      left: 8,
      right: 8,
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    })
    .png({ compressionLevel: 9 })
    .toFile(outputPath);

  const outMeta = await sharp(outputPath).metadata();
  return { width: outMeta.width ?? width, height: outMeta.height ?? height };
}

async function main() {
  await fs.mkdir(TRANS_DIR, { recursive: true });
  await fs.mkdir(PUBLIC_BADGES_DIR, { recursive: true });

  // Copy original template into public/assets/certificates/
  const origTpl = path.join(ROOT_DIR, 'assets', 'certificates', 'original-template.jpeg');
  const pubTpl = path.join(PUBLIC_CERTS_DIR, 'original-template.jpeg');
  await fs.copyFile(origTpl, pubTpl);

  for (const tier of TIERS) {
    const src = path.join(ORIG_DIR, `${tier}.jpeg`);
    const dest = path.join(TRANS_DIR, `${tier}.png`);
    const pubDest = path.join(PUBLIC_BADGES_DIR, `${tier}.png`);
    const dims = await removeOuterBlackBackground(src, dest);
    await fs.copyFile(dest, pubDest);
    console.log(`[badge] ${tier}.png -> ${dims.width}x${dims.height} saved to assets & public`);
  }
}

main().catch((err) => {
  console.error('Failed to prepare badge assets:', err);
  process.exit(1);
});
