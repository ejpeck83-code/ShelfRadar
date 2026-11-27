// Run the whole ride headless (no graphics): title -> board -> arrival -> next journey.
// Checks the story beats fire in order, nothing goes NaN, and how long each part takes.
import { Sim } from '../src/game/sim.js';
const log = [];
let T = 0;
const sim = new Sim((e) => log.push([T.toFixed(1), e, sim.r.toFixed(0), sim.v.toFixed(1)]));
sim.board();
const dt = 1 / 60;
let maxV = 0;
while (T < 900 && !log.some((l) => l[1] === 'restart')) {
  sim.step(dt); T += dt;
  if (!Number.isFinite(sim.r) || !Number.isFinite(sim.v)) { console.log('NaN at', T); process.exit(1); }
  maxV = Math.max(maxV, sim.v);
  const c = sim.crumbs[sim.crumbs.length - 1];
  if (!Number.isFinite(c.y) || !Number.isFinite(c.z)) { console.log('bad crumb', T); process.exit(1); }
  for (const d of [0, 40, 98]) { const p = sim.path(d); if (!Number.isFinite(p.x + p.y + p.z)) { console.log('bad path', d, T); process.exit(1); } }
}
for (const l of log) console.log(l.join('  '));
console.log('max speed', maxV.toFixed(1), 'cm/s; ride', T.toFixed(0), 's');
