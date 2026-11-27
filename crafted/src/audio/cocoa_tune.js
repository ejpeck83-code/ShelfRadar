// The hot cocoa song: our own little swing number for the music box, played while the cocoa is served
// (theatre/cocoa.js; src/theatre/ride.js switches to it and back). In F, about 160 beats a minute,
// swung: a call that climbs and settles, answered by two short "co-coa" hits and a walk up (or down)
// to the next line; a middle that rocks between B flat and C; a tag that winds home.
// Each bar is eight eighth-note slots: a MIDI note, 0 for a rest, '-' to hold the note before.
const F4 = 65, G4 = 67, A4 = 69, Bb4 = 70, B4 = 71, C5 = 72, D5 = 74, Eb5 = 75, E5 = 76, F5 = 77, G5 = 79, Ab4 = 68;
const BARS = [
  [F4, A4, C5, D5, C5, A4, F4, 0],          // the call
  [C5, 0, C5, 0, A4, Bb4, B4, C5],          // co-coa! and a walk up
  [D5, C5, A4, C5, D5, F5, D5, 0],          // the call, higher
  [C5, 0, C5, 0, F5, E5, Eb5, D5],          // co-coa! and a walk down
  [Bb4, D5, F5, D5, Bb4, 0, Ab4, B4],       // the middle: rocking
  [C5, E5, G5, E5, C5, 0, A4, Bb4],
  [Bb4, D5, F5, D5, Bb4, 0, Ab4, B4],
  [C5, '-', G4, A4, Bb4, B4, C5, 0],
  [F4, A4, C5, D5, C5, A4, F4, 0],          // the call again
  [C5, 0, C5, 0, A4, Bb4, B4, C5],
  [F5, 0, D5, C5, A4, C5, A4, G4],          // the tag, home
  [F4, A4, C5, F5, '-', '-', 0, 0],
];
const LONG = 250, SHORT = 125;              // a swung pair of eighths at 160 bpm
export const COCOA_TUNE = [];
for (const bar of BARS) bar.forEach((n, i) => {
  const ms = i % 2 ? SHORT : LONG;
  if (n === '-') COCOA_TUNE[COCOA_TUNE.length - 1][1] += ms;
  else COCOA_TUNE.push([n, ms]);
});
