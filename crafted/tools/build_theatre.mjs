// Build the papercraft theatre: node tools/build_theatre.mjs
//   dist/theatre.html            the page (loads theatre_art.js beside it: works from disk, file://)
//   dist/theatre_art.js          the scene and the artwork the first stretch of the ride needs (the town,
//                                the train, the sky, the forest's start, the effects): the show can start
//   dist/theatre_art_late.js     the rest of the artwork, streamed in while the travellers board
//   dist/theatre_single.html     everything in one file
//   dist/theatre_artifact.html   the one-file page without the document wrapper (claude.ai artifact)
//   dist/artifact/page.html      the same page loading its art from art_a.js + art_b.js beside it (for
//                                an artifact over the one-file size limit: publish those as its files)
// Run tools/build.mjs first once (it writes src/audio/tune.gen.js from ../tune.h).
import { build } from 'esbuild';
import { readFileSync, writeFileSync, readdirSync, mkdirSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
if (!existsSync(join(root, 'src/audio/tune.gen.js'))) throw new Error('run node tools/build.mjs first (writes src/audio/tune.gen.js)');
const res = await build({ entryPoints: [join(root, 'src/theatre/main.js')], bundle: true, minify: true, format: 'iife', target: 'es2020', write: false, legalComments: 'none' });
const js = res.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
const scene = JSON.parse(readFileSync(join(root, 'theatre/scene.json'), 'utf8'));
const images = {};
for (const f of readdirSync(join(root, 'theatre/art'))) images[f] = 'data:image/webp;base64,' + readFileSync(join(root, 'theatre/art', f)).toString('base64');
// early: what the first stretch of line needs (EARLY_R route cm): the town's sets, the train (but the
// coach's inside), the rows that start there, the sky; plus the effects and the ticket
const { R } = await import(join(root, 'src/world/route.js'));
const at = (v) => (Array.isArray(v) ? R[v[0]] + v[1] : typeof v === 'string' ? R[v] : v);
const EARLY_R = 520;
const setR = Object.fromEntries(Object.entries(scene.meta.sets).map(([k, v]) => [k, at(v)]));
const early = new Set([...scene.meta.puffs, ...Object.values(scene.meta.fx).flat(), ...Object.values(scene.meta.ui).flatMap((v) => (typeof v === 'string' ? [v] : Object.values(v).filter((x) => typeof x === 'string' && x.endsWith('.webp'))))]);
for (const p of scene.pieces) {
  const e = p.set ? setR[p.set] < EARLY_R : p.car ? !(p.cocoa && !['side', 'back'].includes(p.cocoa.role))
    : p.row ? (p.row.from == null || at(p.row.from) < EARLY_R) && !p.row.fly && !p.row.flyby && !p.row.peek : true;
  if (e) early.add(p.img);
}
const imgsEarly = {}, imgsLate = {};
for (const [f, d] of Object.entries(images)) (early.has(f) ? imgsEarly : imgsLate)[f] = d;
const esc = (s) => s.replace(/<\/script/gi, '<\\/script');
const art = esc(`window.THEATRE=${JSON.stringify({ scene, images: imgsEarly })};\n`);
const late = esc(`(function(){var T=window.THEATRE;Object.assign(T.images,${JSON.stringify(imgsLate)});T.late=true;window.dispatchEvent(new Event('theatre-art'));})();\n`);
mkdirSync(join(root, 'dist'), { recursive: true });
const tpl = readFileSync(join(root, 'theatre.html'), 'utf8');
const page = (artTag, lateTag) => tpl.replace('<!--ART-->', () => artTag).replace('<!--ART_LATE-->', () => lateTag).replace('/*APP*/', () => js);
writeFileSync(join(root, 'dist/theatre_art.js'), art);
writeFileSync(join(root, 'dist/theatre_art_late.js'), late);
writeFileSync(join(root, 'dist/theatre.html'), page('<script src="theatre_art.js"></script>', '<script src="theatre_art_late.js" async></script>'));
const single = page('<script>' + art + '</script>', '<script>' + late + '</script>');
writeFileSync(join(root, 'dist/theatre_single.html'), single);
const head = single.match(/<head>([\s\S]*)<\/head>/)[1].replace(/<meta charset[^>]*>\s*/, '').replace(/<meta name="viewport"[^>]*>\s*/, '');
const body = single.match(/<body>([\s\S]*)<\/body>/)[1];
writeFileSync(join(root, 'dist/theatre_artifact.html'), head.trim() + '\n' + body.trim() + '\n');
// the artifact: a small page and its art in two script files beside it (each under the size limit)
mkdirSync(join(root, 'dist/artifact'), { recursive: true });
// (art_a: the early art and the scene; art_b: the rest, loaded after the page has started)
writeFileSync(join(root, 'dist/artifact/art_a.js'), art);
writeFileSync(join(root, 'dist/artifact/art_b.js'), late);
const multi = page('<script src="art_a.js"></script>', '<script src="art_b.js" async></script>');
const mh = multi.match(/<head>([\s\S]*)<\/head>/)[1].replace(/<meta charset[^>]*>\s*/, '').replace(/<meta name="viewport"[^>]*>\s*/, '');
const mb = multi.match(/<body>([\s\S]*)<\/body>/)[1];
writeFileSync(join(root, 'dist/artifact/page.html'), mh.trim() + '\n' + mb.trim() + '\n');
console.log(`theatre: app ${(js.length / 1024).toFixed(0)} KB, art ${(art.length / 1048576).toFixed(1)} MB first + ${(late.length / 1048576).toFixed(1)} MB streamed, ${scene.pieces.length} pieces, single ${(single.length / 1048576).toFixed(1)} MB`);
