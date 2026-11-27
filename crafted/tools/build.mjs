// Build: tune.h -> src/audio/tune.gen.js, bundle src/main.js, inline it into dist/index.html
import { build } from 'esbuild';
import { readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { packGLB } from './packglb.mjs';
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const tuneH = join(root, '..', 'tune.h');
let notes = [[72, 400]], name = 'tune';
if (existsSync(tuneH)) {
  const src = readFileSync(tuneH, 'utf8');
  notes = [...src.matchAll(/\{(\d+),(\d+)\}/g)].map((m) => [+m[1], +m[2]]);
  name = (src.match(/#define TUNE_NAME "([^"]*)"/) || [])[1] || name;
}
writeFileSync(join(root, 'src/audio/tune.gen.js'), `// generated from ../tune.h by tools/build.mjs\nexport const TUNE_NAME = ${JSON.stringify(name)};\nexport const TUNE = ${JSON.stringify(notes)};\n`);
const res = await build({ entryPoints: [join(root, 'src/main.js')], bundle: true, minify: true, format: 'iife', target: 'es2020', write: false, legalComments: 'none' });
const js = res.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
mkdirSync(join(root, 'dist'), { recursive: true });
const html = readFileSync(join(root, 'index.html'), 'utf8').replace('/*APP*/', () => js);
writeFileSync(join(root, 'dist/index.html'), html);
// the Artifact page: same thing without the document wrapper (the host adds doctype/head/body)
const head = html.match(/<head>([\s\S]*)<\/head>/)[1].replace(/<meta charset[^>]*>\s*/, '').replace(/<meta name="viewport"[^>]*>\s*/, '');
const body = html.match(/<body>([\s\S]*)<\/body>/)[1];
writeFileSync(join(root, 'dist/artifact.html'), head.trim() + '\n' + body.trim() + '\n');
console.log(`dist/index.html ${(html.length / 1024).toFixed(0)} KB, tune "${name}" ${notes.length} notes`);

// the authored models beside the page: name.glb, and name.glb.js (base64 in a classic script, which
// a page opened from disk can load where fetch() of a local file is refused)
const models = join(root, 'assets/models'), outModels = join(root, 'dist/assets/models');
mkdirSync(outModels, { recursive: true });
let total = 0;
for (const f of existsSync(models) ? readdirSync(models).filter((f) => f.endsWith('.glb')) : []) {
  const { glb: b } = packGLB(readFileSync(join(models, f)));      // quantized normals/uvs (tools/packglb.mjs)
  writeFileSync(join(outModels, f), b);
  const n = f.replace(/\.glb$/, '');
  writeFileSync(join(outModels, f + '.js'), `(window.__GLB=window.__GLB||{})[${JSON.stringify(n)}]="${b.toString('base64')}";\n`);
  total += b.length;
}
console.log(`dist/assets/models: ${(total / 1048576).toFixed(1)} MB of GLB`);
