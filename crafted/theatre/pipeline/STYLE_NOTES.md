# North Pole Express: layered papercraft theatre, style notes

Our frame is the lead. The user's art pack (artpack_ref/) is a style reference to match, never a
replacement: we don't swap its sprites in (they're upscaled concept-board crops, per its own note).

## Learned from the art pack, now applied
- The gameplay plane (train, station, platform, track, near snow) keeps its full saturated colour and
  warm light; only the far planes (sky, mountains, village, forest) go night-dark navy.
- A sprinkle of tiny glitter-card stars across the sky, between the few big hanging ones.

## Learned, applied when the new artwork arrives
- Felt carries the softness: trees as layered felt or cardstock tiers with white snow caps; snowbanks
  as fuzzy felt and cotton mounds; felt texture on the characters' coats.
- The track is a feature: wide wooden (popsicle-stick) sleepers on a corrugated base, clearly visible.
- Platform dressing: a lantern lamp post with a warm glow, wrapped gifts, a snowy fence, a snow sign.
- Characters are chunky illustrated puppets with a white die-cut border; the conductor waves; two
  children in red and gold coats with knitted hats stand by the station door.
- Snow is white with lavender-grey shadows, not blue.

## Depth (parallax) standard for the game build
sky 0 (locked), mountains 0.12, forest 0.3, station 0.48, track 0.73, train/gameplay 1.0, foreground 1.28.

## Images received (prompt pack)
- 1 loco body, 2 wheels + rod, 3 coach: cut and in the frame. The loco is assembled from separate
  pieces (assemble.py): body, 3 drivers, trailing wheel, pilot wheel (behind the cowcatcher), coupling
  rod lengthened in its plain middle so the holes land on the crank pins, 3 brass pins. parts/ holds
  each piece; parts/loco_rig.json has the wheel centres, crank pin offset, chimney and lamp positions.
- The coach's wheels are part of its picture (they can't spin separately yet).
- 4 conductor, 5 children, 6 felt trees: cut and in. puppets.py pins each arm's brass pin to the body's
  shoulder eyelet (found by colour) and poses it by turning about the pin; parts/puppets.json keeps the
  pivots and angles. The kids each came with one waving arm; the other is the same arm mirrored, so
  both wave. The felt trees frame the left and right edges of the frame.
- 7 felt drifts: cut and in. Six placements of the three drifts (some flipped) in three overlapping rows,
  over a strip of the same felt laid flat as ground; they replace the paper snow and the cotton roll.
- 8 cotton: cut with a soft green-screen key (softkey.py: transparency from how green each pixel is,
  green unmixed out of the colour) so the wisps survive; the hard key clipped them and left green
  fringing. Six tufts make the steam, smallest at the chimney, spaced so each reads as its own piece.
- 9 props: lamp post (lit, with a warm pool on the platform) between the conductor and the kids; the
  presents stacked at the kids' feet; the fence and the bench out in the foreground snow (the platform
  was full: the bench hid behind the kids).
- All nine images in. From the first generation pass (still mine): sky, hanging stars, mountains,
  village, mid-distance trees, station; the far and mid paper snow; the track.

## Depth (after "the layers feel too flat")
- The frame is shot from a camera a little above and to the left (-160, +100). Each piece is placed by
  casting its authored frame position from that camera onto the piece's own depth, so the hero frame
  keeps the composition and the cards really stand apart (left/right views give true parallax).
- Card thickness: each cutout is a stack of darkened copies behind it (2.5 for glitter stars, 4-8 for
  card and puppets, 7-10 for felt drifts and felt trees).
- Raking light (key from upper left): relief taken from the artwork itself, so felt fibres, corrugation,
  glitter and brush strokes catch the light. Kept gentle (cotton, faces and sky lowest).
- Shadows are thrown further and softer the further they fall (offset 5 + 0.4 x gap, blur 4 + 0.11 x gap).
- Folded geometry where it helps: the platform deck (people stand on it, soft contact shadows), the
  station's side wall (red siding, corrugated wainscot, fluted corner) and its roof end.
- Far planes sink slightly into a night haze.

## The ride (one long stage)

- Lettering on a blank board: cut each letter from the piece's own felt (patches of its cream
  pillars, away from the masking tape), set a little crooked, with a thin darker cut edge and a
  small shadow on the board. A font in flat colour reads as a sticker.
- Strips that repeat along the line (ground, far snow, ice, hills, mountains): turn every other copy
  over and cut each one inside its solid part (`trim`), so every join meets its own reflection.
  Plain overlapping copies show a seam where torn or rounded ends cross.
- Far rows follow the line's height a little less than the track (fy 0.85 to 0.95): on the climb
  the valley falls away below the train. Much less than that and the far strips sink until only
  their dark bodies show.
- A row that stops along the line is cut off square (the rails going under the ice); a row of whole
  objects (a tree, a hill) is there or not, never sliced.
- Glow masks on coloured felt need a colour test the felt can't pass: lit vellum is a light yellow
  (green channel high), mustard felt is not.
- Keep people clear of the name board: they stand beside it, not under it.
- Puppet studs: ringed eyelets are found by ring contrast; solid domed studs (the elves') by their
  brass blob, the level pair across the jacket.
- Things set along the line before a station keep clear of its approved frame: anchor them far
  enough back that their pieces sit off screen when the train stands at the platform.
- A whole strip that ends before a scene must end well before it: its square end shows as a
  floating slab against the houses.
- Cars drawn level on the frame are not level in the scene: the hero camera looks a little down
  and to the right, so a frame row is a slightly tilted line at the car's depth. Fit the wheel line
  and turn each car back to the rails (2.4 degrees here), or the far car floats (30 px for the coach).
- When the camera draws back for a reveal, give the stage an apron below the frame (tiled felt, not
  stretched), or the near strips' bottom edges show.
- A crop through a group of hanging pieces cuts one in half: split groups into their pieces and drop
  any that touch the crop's edge.
- White on white disappears at night: the white owl went on a dark pine, not on the birch.
- Animals behind the line stand ahead of the loco's nose, or the train hides them as it arrives.
- Near trees close to the lens: rarely (a long period), or they hide the train every other screen.
- A creek is a gap in the ground rows; hide each cut edge with a snowbound tree and rocks, and put a
  far gorge wall (darker felt) behind the trestle's legs, or the night sky shows through the gorge.
- Translucent cellophane on a coloured backdrop needs a soft key (alpha from how much backdrop colour
  shows through, the colour unmixed): a hard key eats the clear icicles.
- A face-on tunnel portal in a side view: cut it down the middle of the arch; the half the train comes
  from stands behind the train, the other half in front, dark felt behind the opening. Cut the
  portal (stone and opening) out of the mountain, and keep a felt filler behind the mountain over
  the train's band so no notch in the mountain's outline shows the train inside.
- Very tall pieces: crop them to what is ever on screen. A piece is cast from the hero camera at its
  middle row; the camera's slight tilt slides a tall piece's foot sideways.
- A drawn trestle belongs where the line's slope matches its own (the sloped trestle went on the
  plunge, not the gentle climb); bend it to the line's curve rather than shearing it, which skews the
  bracing.
- Budget: a blurred shadow or halo needs a quarter of its pixels; nothing needs more than ~2.2x the
  size it is shown at on the frame. Phones have far less GPU memory than desktops: keep only the
  stretch of line near the camera resident.
