# The papercraft theatre

The art direction after the 3D-model passes were rejected ("it looks like an early CGI animated
film"): a layered illustrated papercraft theatre. The world is built from separate pieces of
artwork (photographed papercraft: cardstock, corrugated board, felt, cotton, glitter card, craft
sticks) standing on planes at different depths, with their cut edges, overlaps and shadows on show.

The North Pole arrival was approved as a still. The whole ride now plays in this style, one long
stage the camera follows, with the 3D game's story and timing (`src/game/sim.js`).

## Play it

`dist/theatre.html` (keep `dist/theatre_art.js` and `dist/theatre_art_late.js` beside it), or
`dist/theatre_single.html` (one file; built locally, not in the repository). With GitHub Pages on for
the repository, the `index.html` at its root opens the theatre and passes a `?name=` along, so a link
like `.../?name=Nolan` hands a friend's toddler a ticket with their own name on it.
`dist/artifact/` is the published artifact: a small page with its art in two script files beside it
(the whole theatre in one file is over the artifact's size limit).

- The ticket: a papercraft ticket comes up over the town's station, and the conductor punches it the
  way conductors do, over and over: each tap (or Space / Enter, or "All aboard") punches the next
  letter of the child's name through the card as a quick flurry of little round holes, the punch
  clicking, bits of card dropping away. The name comes from the link (`?name=Nolan`) or the "whose
  ticket?" field on the title, and is remembered on the device; with no name he punches a star, a
  heart, a moon, a tree and a bell. When the word is done (or the tapping stops for a few seconds: he
  finishes it), a ding, the ticket flies off, the travellers board, the bell rings, the whistle blows,
  the train leaves. Every train has its ticket: it comes up again at the town after the curtain (and if
  nobody punches it, the conductor does, so the show runs on by itself).
- Who's on the train: only children (and the conductor). At the town the grown-ups see them off and
  wave from the platform as the train pulls out; at the North Pole the platform is empty until the
  train is in, then the conductor steps down from the coach, then the children, cocoa in hand.
- Controls: nothing on the stage but the ticket. A brass rivet in the top corner opens the grown-up
  card (press and hold, so a toddler's tap doesn't): the ride, music, camera, whistle.
- Tap anything: once the show is on, whatever a tap lands on answers. The people hop and wave (the
  elves and children giggle, the conductor rings his bell), the animals call (the owl hoots, the seals
  bark, the bear grumbles, the deer and caribou snort, the fox yips, the rabbit and squirrel squeak),
  the train toots and puffs, gifts jump and jingle, trees shake their snow off, signs and the snowman
  wobble with a boing, houses and the workshop take a knock and their windows brighten, the hanging
  stars and ribbons turn over and chime (each the next note up the scale, so tapping plays a tune),
  the sky sparkles, the mountains echo, the snow puffs up. A tap just beside a character still finds
  it (small fingers, small rabbits).
- The ride: "Ride: bedtime" (the default, about three minutes from boarding to the curtain) or "Ride:
  the long way" (all of it, about six and a quarter minutes). The choice is remembered on the device.
  The bedtime ride is the town, the forest and the first creek; a page turn (a quick dip of the
  curtain) to the tunnel; a page turn to the summit, over the edge, down into the gorge and across
  the cracking lake, back on the rails as the northern lights come down over the camp; a page turn to
  the North Pole town, the workshop, the station and the celebration.
- The test flight (both rides): coming off the lake under the northern lights, the train eases right
  down, and an elf takes Santa's sleigh out for a spin: it rises from behind the trees, wobbling, glides
  over the train, loops the loop ("Loop-the-loop!"), and dashes off; bells, a glitter trail, the train
  whistles. When the train gets in, the sleigh is parked under the giant tree for Santa. Tap it. A
  different elf takes it up each ride.
- Find the elf (both rides): somewhere in the first stretch of the forest an elf hides behind a fir,
  a different one each ride, peeking round it now and then. Tap him: "You found the elf!", and he
  hops out and waves.
- The whistle startles the animals: the train whistles as it comes up on the glade and the rabbit
  bolts (both rides); on the long way the owl flies off over the trees. A tap's toot does it too.
- Hot cocoa (both rides): in the forest the train slows right down, the camera comes in close on the
  coach, and its side folds down like a pop-up book. Inside, the travellers sit on their bench under
  the lamps holding empty cups; the conductor walks along the aisle with the pot, stops at each of them
  in turn, tips it and pours (a stream of cocoa from the spout into the cup), and the cup fills, steam
  and marshmallows. Tap a cup and a marshmallow drops in. Then the side folds back up.
  At the North Pole the two children greet the train with a mug each.
- The end of the line: Santa's sleigh waits under the giant tree, its lantern lit, two caribou
  harnessed to it with bells round their middles, Santa beside it waving. As the town celebrates, the
  toys in the pile by the elves hop one by one into his open sack (each lands on the next note up the
  scale); the sack is tied shut; Santa hops up into his seat, takes the reins and rings his bell
  ("Santa climbs aboard!"); then the whole team takes off, up over the tree and across the moon, glitter
  trailing ("Up and away!"), the fireworks burst, and the curtain comes down. Tap Santa, a toy, the
  sack, the sleigh or the team.
- Goodnight (the bedtime ride's end): after the sleigh has flown, no curtain and no next train. The
  camera rises slowly so the town slides down and leaves the moon and the stars; Santa's sleigh glides
  in and drifts across the moon; the music box slows and fades away; the stage dims; a tag says
  "Goodnight, the next train leaves tomorrow" with a "Ride again" button; and the screen is allowed to
  sleep. The long way keeps looping as before.
- Sound on an iPhone or iPad plays through the ring/silent switch (the page asks for a playback audio
  session on the first tap, Safari 16.4 and later).
- W: whistle. C: camera (the stage, or low beside the train). M: music.
- The long way: the town, the forest (the sign, a deer and a
  hopping rabbit, a fox by a stump, a squirrel on a log, an owl up a pine), the trestle over the
  first creek (the camera dips to look down into it), the corkscrew over the second creek, the
  long climb past cardboard peaks and frozen rocks, into the tunnel under its icicles and out the far
  side, the crawl past the SUMMIT sign and the red flag, the drop down the sloped trestle into the gorge, past the THIN ICE sign, the slide across the frozen lake
  as the ice cracks and breaks up behind the train, the tundra under the aurora, the caribou
  crossing (the train stops and waits for the herd), the North Pole town and Santa's workshop, the
  station, and the celebration at the end of the line: the camera draws back to the giant tree,
  its lights twinkle, the elves cheer, glitter-star fireworks burst. Then the curtain, and the next
  train waits at the town with its ticket.

## How it is built

- `theatre/scene.json` + `theatre/art/*.webp`: every piece with its authored rect on a 1920x1080
  frame, its depth, tint, and what it belongs to. Made by `theatre/pipeline/` (see its README).
- `src/theatre/stage.js`: every piece is cast from the hero camera (a little above and to the left)
  onto its own depth, so the hero view keeps the approved composition while the cards really stand
  apart. Cards: the artwork under a raking key light (relief taken from the artwork: felt fibres,
  corrugation, glitter), a stack of darkened copies behind it for its thickness. A piece is in:
  - a set: a scene at one point of the line, moved there whole (the town's station, the lake's
    shore, skaters and bear, the forest's sign, glade, stump and owl, the creeks with their trestles,
    the tundra's camp, herd and bear, the North Pole town's houses and
    tree, Santa's workshop and its elves, the North Pole marker, and the North Pole station);
  - a car: the loco or the coach, which run along the line and lean on its slopes;
  - a row: repeated along the line (ground, track, drifts, far snow, the forest's treeline, trees,
    logs, stumps and rocks each with its own long period, hills, the lake's ice),
    each copy's columns bent to the line's rise and fall and cut off square where the row stops
    (the rails end where the ice begins); or hung from the theatre's fly (the sky, the moon, the
    stars: they stay in the frame), or slowly scrolling (the mountains). A fly piece can be flown
    in for one act: the painted aurora backdrop and its cellophane ribbons come down from above as
    the train reaches the tundra and go back up before the North Pole town.
- `src/theatre/rideSim.js`: the game's Sim with the stage's two extra beats (the caribou stop, the
  longer stay for the celebration), so the 3D game is untouched.
- `src/theatre/ride.js`: the ride. The line is the 3D game's route (`src/world/route.js`) seen
  from the side: route centimetres to world units (8 to the cm), the height from its rail profile.
  Set pieces can bend to the line too (the plunge's trestle follows the curving drop; its gorge's floor
  and icicled far rim with it). The tunnel's portals are each cut down the arch: at the entry the left
  half stands behind the train and the right half in front, so the train goes in through the arch.
  The cars stand level on the level rails (their artwork is drawn level on the frame, which the hero
  camera's slight angle tilts a little; each car is turned back by its wheel line and set down on
  the rail top). In the corkscrew the track strip turns over about its rail line, one full turn,
  and the cars roll with it on popsicle-stick stilts.
  The wheels turn with the distance, the coupling rod and its pins ride the crank pins, cotton steam
  puffs four times a turn of the drivers. On the lake the loco has lost the rails and rocks as it
  slides. The travellers wave and hop to the coach's door; the conductor and the children greet the
  train at the North Pole; skaters glide, the polar bears plod, the seals bob, the reindeer wander,
  the fox trots; the ribbons sway and turn on their threads; the elves by the workshop wave and hop
  as the train goes by; cotton snow falls.
- `src/theatre/pokes.js`: tap anything. A ray from the tap through the cards, tested against each
  artwork's own alpha (a small copy of it, read once), the top-most drawn piece wins; scenery right
  beside a character gives way to the character. Each kind of piece has its answer (a hop, a wobble
  about its foot, a card turned over, a squash, a flutter; glitter stars or cotton snow thrown out;
  a sound), laid over the ride's own animation for the frame and taken off again before the next.
- `src/theatre/sfx.js`: the taps' sounds and the ticket's punch, synthesized on the game's `Sound`
  (nothing to load; each short and soft, and rate limited for a toddler tapping the same owl).
- `src/theatre/ticket.js` + `theatre/pipeline/ticket.py`: the ticket, made from the stage's own
  photographed materials (the signpost arrows' cream card, the postbox's red felt, the hanging star,
  the workshop's red corrugated card cut into letters), with a blank strip under EXPRESS for the punch.
  The punch is a 5x7 dot font (A to Z) and five 7x7 shapes, cut hole by hole out of a canvas.
  `tools/theatre_ticket.mjs` checks it (a name from the link, the shapes, a typed name).
- `src/theatre/cocoa.js` + `theatre/pipeline/cocoa_cut.py`, `cocoa.py`: the hot cocoa. The coach's
  painted side is cut out of its picture as a flap hinged along its bottom edge (its inner face is the
  folding wall from the cocoa sheet); behind the hole, the far wall (the window strip over planks of
  its own wood), the bench, the travellers sitting down with their arms pinned at their shoulder studs
  (a resting arm, and an empty cup from `cupcut.py` that becomes the full mug once poured), the conductor
  walking the aisle with the pot pinned at his hand (it's tipped so its spout sits over each cup's
  mouth, worked out every frame from the two pieces' own points). Everything
  is a function of the beat's clock (`RideSim.cocoaT`), so `?cocoa=<seconds>` takes a picture of any
  moment of it. The camera comes in close for it, so these pieces keep their art at full size (the
  exporter's shrink rings at a cut edge, and close up a ring is a line) and get a gentle relief (a
  strong one draws the photographed bevel of a die-cut border as a second outline).
- `src/theatre/finale.js` + `theatre/pipeline/santa_cut.py` and `town.py`: the end of the line. Santa is
  a puppet twice over (standing, and sitting in the sleigh), each with his arms pinned at the shoulder
  studs (waving, reaching; the reins, the bell, waving again in the air). Everything in the sleigh and
  its team is parented to the sleigh's body, so the flight moves one group: lifting off, then along a
  curve aimed through the moon (the moon hangs from the fly, so its place in the world is found from
  its place on the frame and the camera), deeper in as it goes so it gets smaller. Like the cocoa, all
  of it is a function of the time since arriving (`?at=arrived&t=<s>` takes a picture of any moment).
  Narrow screens turn from the tree toward the sack while the toys go in.
- The flyover on the tundra (`town.py` glues the same sleigh pieces into one small card, `N68_sky_sleigh`;
  `ride.js` `skyRide`): the card follows the camera like the aurora, in front of the far mountains, so
  its path is drawn on the frame; `RideSim.flyT` is its clock and slows the train, and `?fly=<seconds>`
  takes a picture of any moment of it.
- `src/theatre/floor.js`: the stage floor. Felt snow at rail height behind the line, from just behind
  the track to the far drifts, following the line's rise the way the rows do. It's drawn first and
  writes depth, so whatever a piece has below its own ground line (a trunk cut square, a flat's bottom
  edge) is hidden by the floor in front of it from any camera position, and a gap between two flats
  shows snow. A felt skirt under the track does the same for the ground in front. Both stop where the
  ground does (the creeks keep the floor behind the gorge's far wall; the drop and the lake have none).
- `tools/theatre_sightlines.mjs`: the sight-line check. It rides the whole show and, every few seconds,
  draws every piece as a flat id (and again as its uv) with the real camera, then finds each place a
  piece's own lowest edge sits over the bare backdrop, floats over the floor, or sits over another
  piece's below-ground base; and square-cut ends with something far behind them. It writes the hits by
  piece and time, and pictures of the worst moments (`shots/sightlines/`).
- `src/theatre/main.js`: the page: the camera (the hero view carried along with the train, a little
  ahead of it when it runs; it breathes so the planes slide past each other; narrow screens turn
  toward what matters), controls, sound (the game's `Sound`), captions, the curtain.
- `tools/build_theatre.mjs` builds it; `tools/theatre_shots.mjs`, `tools/theatre_play.mjs` and
  `tools/theatre_video.mjs` take pictures, test the controls and cut a film of the ride's beats;
  `tools/theatre_taps.mjs` punches the ticket and taps fifteen pieces along the line (each must be
  found and answer as its kind); `tools/theatre_soak.mjs --ride bedtime|long` runs the ride twice
  through with a tap somewhere on the screen every second and a half.
  Pictures: `?r=<route cm>` jumps along the line, `?at=boarding|arrived` to the stations.

## The look: a lit miniature

- Soft focus: the train's plane is sharp; the far backdrop and the pieces nearest the lens are a little
  soft, like a miniature photographed close (a mip bias in the card shader, so it costs nothing; a soft
  piece drops its crisp cut edge). The sky, the stars, the moon, the hanging cellophane and the giant
  tree stay crisp. `softOf()` in `src/theatre/stage.js`.
- Stage lighting: a broad warm spot travels with the train (off in the tunnel) and the edges of the frame
  fall away into the dark (`#vignette` in `theatre.html`), so the train is the lit thing on the shelf.

## Budget (checked by `tools/theatre_soak.mjs`: two whole rides through the restart)

- The first load is the page and the art the first stretch of the ride needs (the town, the train, the
  sky, the forest's start, the effects): about 6.8 MB of the 19. The show starts on that; the rest
  (`theatre_art_late.js`, `art_b.js` for the artifact) comes in while the ticket is punched and the
  travellers board, its pieces filling in as their pictures arrive. If it isn't all in by the time the
  train should leave, the train waits at the platform, all aboard, until it is
  (`tools/theatre_load.mjs` holds the late art back and checks).

- Textures: shadows and halos are stored at a quarter size, glow cores at half, the artwork at most
  2.2x the size it is shown on the frame (about what an upright phone shows). The ride keeps only the
  stretch of line round the camera on the GPU: sets and rows are uploaded well before they come into
  view and freed once far behind (140 to 250 textures resident, of about 480).
- Draw calls: each card's thickness is one instanced draw; 240 to 460 draws a frame (the taps' glitter
  and snow add a few).
- The page waits for the art before a tap counts (the title says so), keeps the screen awake while the
  show runs, and with reduced motion the camera stops breathing and the fireworks don't flash.

## What is not done

- No voices: the tap sounds are synthesized. A recorded "All aboard!", "Tickets, please!" and the
  children's "Hooray!" would do more for a toddler than any of the picture work.
- The bedtime ride skips the corkscrew, the climb, the tundra's bear and the caribou crossing (the
  long way has them). Santa's flyover happens on both. `CUTS` in `src/theatre/ride.js` says where it turns the page. With the cocoa it
  is about three minutes twenty from boarding to the curtain.
- No song for the hot cocoa yet (an original one is planned).
- The cocoa scene still has the grown-up travellers and the conductor pouring: it waits for the seated
  children and the penguin waiters (`docs/ART_NEEDED.md`).
- The elves don't throw the toys: the toys hop into the sack by themselves (a little magic; an elf's
  throwing arm would need its own art).

- The lake's cracks are cut from the white roof paper and its floes from the ice strip itself;
  photographed pieces (a torn-paper crack sheet, broken ice floes, dark water) would sit better.
- The celebration's fireworks are the hanging glitter star, tinted; cut-paper bursts would be truer.
- The 3D game (`dist/index.html`) is untouched.
- The coach's wheels are the loco's driving wheel scaled down (the coach art had them painted on).
- Sound is the game's synthesized set (bell, whistle, chuffs, music box), not recorded.
