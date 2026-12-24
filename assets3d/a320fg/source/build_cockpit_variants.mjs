// Rebuild the two visual-quality tiers from the upstream cockpit GLB and the
// 29-mesh optimized base. Usage:
//   node scripts/build_cockpit_variants.mjs <raw.glb> <cockpit-opt.glb> <out-dir>
import path from 'node:path';
import { mkdir } from 'node:fs/promises';
import { NodeIO } from '@gltf-transform/core';
import { KHRONOS_EXTENSIONS, EXTTextureWebP } from '@gltf-transform/extensions';
import sharp from 'sharp';

const [rawPath, basePath, outDir, prefix = 'cockpit'] = process.argv.slice(2);
if (!rawPath || !basePath || !outDir) {
  console.error('Usage: node scripts/build_cockpit_variants.mjs <raw.glb> <cockpit-opt.glb> <out-dir>');
  process.exit(2);
}

const io = new NodeIO().registerExtensions([...KHRONOS_EXTENSIONS, EXTTextureWebP]);
const rawDoc = await io.read(rawPath);
const rawTextures = new Map();
for (const tex of rawDoc.getRoot().listTextures()) rawTextures.set(tex.getName(), tex);

// The lettering atlases were 4K in the upstream asset. Restore the one that
// actually carries the glare-shield labels (fd_glare.png, RGBA) and use a
// readable half-resolution PNG for the rest. Tiny screens (fcu, inop, ...)
// stay in the optimized 1K WebP set.
const variants = {
  hd: {
    'fd_glare.png': { size: 4096, blend: true },
    'fd_main.png': { size: 4096 },
    'fd_buttons.png': { size: 2048 },
    'fd_other.png': { size: 2048 },
    'Pedestal_low.png': { size: 2048 },
    'fd_leather.png': { size: 2048 },
  },
  mobile: {
    'fd_glare.png': { size: 2048, blend: true },
    'fd_main.png': { size: 3072 },
    'fd_buttons.png': { size: 2048 },
    'fd_other.png': { size: 2048 },
  },
};

const pngCache = new Map();
async function pngFor(rawTex, size) {
  const key = `${rawTex.getName()}@${size}`;
  if (pngCache.has(key)) return pngCache.get(key);
  const image = rawTex.getImage();
  let out = image;
  if (size !== Math.max(rawTex.getSize()[0], rawTex.getSize()[1])) {
    out = await sharp(Buffer.from(image)).resize(size, size, { fit: 'fill' }).png({ compressionLevel: 9 }).toBuffer();
  }
  pngCache.set(key, out);
  return out;
}

await mkdir(outDir, { recursive: true });
for (const [label, config] of Object.entries(variants)) {
  const doc = await io.read(basePath);
  const root = doc.getRoot();
  for (const tex of root.listTextures()) {
    const cfg = config[tex.getName()];
    if (!cfg) continue;
    const rawTex = rawTextures.get(tex.getName());
    if (!rawTex) throw new Error(`Raw texture missing: ${tex.getName()}`);
    const png = await pngFor(rawTex, cfg.size);
    tex.setImage(png);
    tex.setMimeType('image/png');
    // Keep the sampler from the optimized base; only the pixels/encoding change.
  }
  for (const mat of root.listMaterials()) {
    if (mat.getName() === 'fd_glare/fd_glare.png' && config['fd_glare.png'].blend) {
      mat.setAlphaMode('BLEND');
      mat.setAlphaCutoff(0);
    }
  }
  const outPath = path.join(outDir, `${prefix}-${label}.glb`);
  await io.write(outPath, doc);
  console.log(`${label}: ${outPath}`);
}
