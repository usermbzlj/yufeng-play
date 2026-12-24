// Split the raw cockpit GLB into:
//   - cockpit-static-base.glb: everything except independently-driven parts,
//     flattened/paletted/joined for static batching (29-ish meshes)
//   - cockpit-interactive.glb: named screens and flight controls kept as
//     independent nodes so avionics textures and lever/sidestick transforms
//     can be driven per part at runtime.
//
// Usage: node scripts/build_interactive_split.mjs <raw.glb> <out-dir>
import path from 'node:path';
import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
import { NodeIO } from '@gltf-transform/core';
import { KHRONOS_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, prune } from '@gltf-transform/functions';

const [rawPath, outDir] = process.argv.slice(2);
if (!rawPath || !outDir) {
  console.error('Usage: node scripts/build_interactive_split.mjs <raw.glb> <out-dir>');
  process.exit(2);
}
const protoDir = path.resolve(import.meta.dirname, '..');

const SCREENS = [
  'pfd1.screen', 'pfd2.screen', 'ND.screen', 'ND_R.screen',
  'uecam.screen', 'uecam.screen2', 'lecam.screen', 'mcdu1.screen', 'mcdu2.screen',
  'main_panel_screen', 'iesi_screen', 'hud_screen', 'atc_screen',
  'ddrmi_dme1_screen', 'ddrmi_dme2_screen', 'dcduScreenL', 'dcduScreenR',
];
const FLIGHT_CONTROLS = [
  'sidestick_1', 'sidestick_2', 'gear_lever', 'gear_lever_down_arrow',
  'FlapsLever', 'FlapsLever_low',
  'thr_l_body', 'thr_l_button', 'thr_r_body', 'thr_r_button', 'rev_l', 'rev_r',
  'LRudderPedalL', 'LRudderPedalR', 'RRudderPedalL', 'RRudderPedalR',
  'RudderTrim', 'RudderTrimReset', 'LeftWiperKnb', 'RightWiperKnb',
  'master_warning', 'master_caution', 'BatteryBtn1', 'BatteryBtn2', 'ParkBrk',
];
const INTERACTIVE = new Set([...SCREENS, ...FLIGHT_CONTROLS]);
const io = new NodeIO().registerExtensions(KHRONOS_EXTENSIONS);
await mkdir(outDir, { recursive: true });
const tmp = await mkdtemp(path.join(tmpdir(), 'yufeng-split-'));

try {
  // Static counterpart: drop interactive nodes before the normal optimize chain.
  const staticDoc = await io.read(rawPath);
  const found = new Set();
  for (const scene of staticDoc.getRoot().listScenes()) {
    for (const node of [...scene.listChildren()]) {
      if (INTERACTIVE.has(node.getName())) {
        found.add(node.getName());
        scene.removeChild(node);
        node.dispose();
      }
    }
  }
  const missing = [...INTERACTIVE].filter(n => !found.has(n));
  if (missing.length) console.warn('screens/controls not found in raw model:', missing.join(', '));
  const tmpStatic = path.join(tmp, 'static-raw.glb');
  await io.write(tmpStatic, staticDoc);
  const staticBase = path.join(outDir, 'cockpit-static-base.glb');
  const cli = path.join(protoDir, 'node_modules/@gltf-transform/cli/bin/cli.js');
  const res = spawnSync(process.execPath, [
    cli, 'optimize', tmpStatic, staticBase,
    '--compress', 'false', '--texture-compress', 'webp', '--texture-size', '1024',
    '--simplify', 'false', '--join', 'true', '--join-meshes', 'true', '--join-named', 'true',
    '--palette', 'true', '--prune', 'true',
  ], { cwd: protoDir, stdio: 'inherit' });
  if (res.status !== 0) throw new Error(`gltf-transform optimize failed: ${res.status}`);

  // Interactive counterpart: keep only the named nodes (materials/textures pruned).
  const interDoc = await io.read(rawPath);
  const kept = [];
  for (const node of [...interDoc.getRoot().listNodes()]) {
    if (INTERACTIVE.has(node.getName())) kept.push(node.getName());
    else node.dispose();
  }
  await interDoc.transform(dedup(), prune({ keepAttributes: false, keepIndices: false, keepLeaves: false, keepSolidTextures: false }));
  const interOut = path.join(outDir, 'cockpit-interactive.glb');
  await io.write(interOut, interDoc);
  console.log(`interactive nodes kept: ${kept.length} (${kept.join(', ')})`);
  console.log(`static: ${staticBase}`);
  console.log(`interactive: ${interOut}`);
} finally {
  await rm(tmp, { recursive: true, force: true });
}
