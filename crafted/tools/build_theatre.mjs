// Build the papercraft theatre: node tools/build_theatre.mjs
//   dist/theatre.html            the page (loads theatre_art.js beside it: works from disk, file://)
//   dist/theatre_art.js          the scene and its artwork (theatre/scene.json + theatre/art/*.webp)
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
const art = `window.THEATRE=${JSON.stringify({ scene, images })};\n`.replace(/<\/script/gi, '<\\/script');
mkdirSync(join(root, 'dist'), { recursive: true });
const tpl = readFileSync(join(root, 'theatre.html'), 'utf8');
const page = (artTag) => tpl.replace('<!--ART-->', () => artTag).replace('/*APP*/', () => js);
writeFileSync(join(root, 'dist/theatre_art.js'), art);
writeFileSync(join(root, 'dist/theatre.html'), page('<script src="theatre_art.js"></script>'));
const single = page('<script>' + art + '</script>');
writeFileSync(join(root, 'dist/theatre_single.html'), single);
const head = single.match(/<head>([\s\S]*)<\/head>/)[1].replace(/<meta charset[^>]*>\s*/, '').replace(/<meta name="viewport"[^>]*>\s*/, '');
const body = single.match(/<body>([\s\S]*)<\/body>/)[1];
writeFileSync(join(root, 'dist/theatre_artifact.html'), head.trim() + '\n' + body.trim() + '\n');
// the artifact: a small page and its art in two script files beside it (each under the size limit)
mkdirSync(join(root, 'dist/artifact'), { recursive: true });
const names = Object.keys(images), half = [{}, {}];
let acc = 0;
const total = names.reduce((a, f) => a + images[f].length, 0);
for (const f of names) { half[acc < total / 2 ? 0 : 1][f] = images[f]; acc += images[f].length; }
writeFileSync(join(root, 'dist/artifact/art_a.js'), `window.THEATRE=${JSON.stringify({ scene, images: half[0] })};\n`);
writeFileSync(join(root, 'dist/artifact/art_b.js'), `Object.assign(window.THEATRE.images,${JSON.stringify(half[1])});\n`);
const multi = page('<script src="art_a.js"></script><script src="art_b.js"></script>');
const mh = multi.match(/<head>([\s\S]*)<\/head>/)[1].replace(/<meta charset[^>]*>\s*/, '').replace(/<meta name="viewport"[^>]*>\s*/, '');
const mb = multi.match(/<body>([\s\S]*)<\/body>/)[1];
writeFileSync(join(root, 'dist/artifact/page.html'), mh.trim() + '\n' + mb.trim() + '\n');
console.log(`theatre: app ${(js.length / 1024).toFixed(0)} KB, art ${(art.length / 1048576).toFixed(1)} MB, ${scene.pieces.length} pieces, single ${(single.length / 1048576).toFixed(1)} MB`);
