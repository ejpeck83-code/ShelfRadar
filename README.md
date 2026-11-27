# North Pole Express

> **The papercraft theatre** is the main build now: the whole ride as a layered, photographed
> papercraft stage (felt, card, cotton, craft sticks) in the browser, made for a toddler to watch and
> tap. The conductor punches the child's name into the ticket a tap at a time, anything on the stage
> answers a tap, hot cocoa is poured in the coach, Santa flies over the train under the northern
> lights, and his sleigh crosses the moon at the end of the line; a three-minute bedtime ride that ends
> with goodnight, or the long way.
> **Play it:** with GitHub Pages on (Settings, Pages, deploy from the `main` branch, root), the
> repository's own page opens the theatre; add `?name=Nolan` to the link for a named ticket. Or open
> `crafted/dist/theatre.html` from a download of the repository (keep its two `theatre_art` scripts
> beside it). How it is built:
> `crafted/docs/THEATRE.md`; the art pipeline: `crafted/theatre/pipeline/README.md`.
>
> Below it, in this repository: the original ESP32 sketch (this README) and a 3D WebGL take on the
> same ride (`crafted/README.md`).

**A Christmas Eve steam train ride on a 64×64 colour OLED and an ESP32-C3.** A mod of
[Voxel Flight](https://github.com/lewtheegg/voxel-flight) by lewtheegg: same voxel renderer, same
chunky haze-and-lamplight look, with the plane swapped for a steam train and the autopilot swapped
for a camera director that cuts between shots like a film.

The train leaves a little snowbound station, winds through pine forest, labours up a long
mountain climb, crawls over a knife-edge summit, drops down a gorge at a 40° pitch, skids
across a frozen lake (the rails are under the ice) and finds the line again on the far shore, runs
under the northern lights, and pulls into a North Pole city with a giant Christmas tree. Then a
new world and the next journey. A passive buzzer plays the music; a second one (optional) plays the
train: chuffs in time with the wheels, rail clicks, the whistle, the bell, brakes and steam.

The look is a snowy voxel diorama at night, drawn with Voxel Flight's retro pixels: a black loco
with brass trim and a snow-packed cowcatcher, black coaches with warm little windows, chunky voxel
smoke going from white to grey, snow-laden pines, split-rail fences along the line, a frozen blue
creek winding beside it, and a warm yellow headlamp.

It's a fan homage to that train-to-the-North-Pole film, built from generic winter scenery. It
has no characters, names or audio from the film.

| | | |
|:-:|:-:|:-:|
| ![Leaving the station](media/departure.gif) | ![Through the forest](media/forest.gif) | ![On a trestle over the frozen creek](media/creek-trestle.gif) |
| Leaving the station | Pacing the loco through the forest | On a trestle over the frozen creek |
| ![Over the summit and down the gorge](media/the-drop.gif) | ![Sliding across the frozen lake](media/ice-slide.gif) | ![Under the northern lights](media/northern-lights.gif) |
| Over the summit and down the drop | Sliding across the frozen lake | Under the northern lights |
| ![Arriving at the North Pole](media/arrival.gif) | | |
| The great tree at the North Pole | | |

*These GIFs come from the sketch running in the PC preview (`tools/preview`), frame for frame
what it sends to the OLED, shown 5× larger.*

---

## Files

| File | What it is |
|---|---|
| `north-pole-express.ino` | The whole program. A contents list at the top names every section. |
| `train_types.h` | Shared structs and enums (landscapes, story beats, materials, models, camera shots). Must stay in this folder. |
| `tune.h` | The music, as (MIDI note, milliseconds). Make your own with `tools/midi2tune.py`. |
| `tools/midi2tune.py` | Turns any MIDI file into `tune.h`. |
| `tools/tune2wav.py` | Plays `tune.h` into a WAV file so you can hear it before uploading. |
| `tools/capture.ps1`, `tools/frames.py` | From Voxel Flight: record the screen over USB, make GIFs. |
| `tools/preview/` | Runs the sketch on a PC (Linux, macOS or WSL) and records frames and buzzer notes. |
| `media/` | The GIFs above. |

## Hardware

Voxel Flight's two modules and seven wires, plus an optional buzzer.

| Part | Notes |
|---|---|
| **ESP32-C3 SuperMini** | Any ESP32-C3 board should work if you change the pins at the top of the sketch. |
| **0.6" 64×64 RGB OLED, SSD1357** | SPI. Labelled GND, VCC, SCL, SDA, RES, DC, CS. |
| **Passive piezo buzzer** (optional) | For the music. A *passive* one (two pins, no oscillator inside). An active buzzer only beeps at one pitch. |
| **Second passive buzzer** (optional) | For the train sounds, so they play over the music instead of taking turns with it. |

| OLED pin | ESP32-C3 |
|---|---|
| GND | GND |
| VCC | 3V3 |
| SCL (clock) | GPIO4 |
| SDA (data) | GPIO6 |
| CS | GPIO7 |
| DC | GPIO1 |
| RES | GPIO0 |

| Buzzer | ESP32-C3 |
|---|---|
| Music buzzer + | GPIO10 |
| Train buzzer + (optional) | GPIO3, then set `PIN_SFX` to `3` |
| Both − | GND |

No buzzer? It runs the same, just silent. Set `PIN_BUZZER` to `-1` to switch the sound code off.
A small 8 Ω speaker works too if you drive it through a transistor (a GPIO can't drive a speaker
directly).

The SuperMini's **BOOT button** (GPIO9) changes the camera during the ride.

## Library (needs two local patches)

Same as Voxel Flight: the [SparkFun RGB OLED 64x64 library](https://github.com/sparkfun/Sparkfun_RGB_OLED_64x64_Arduino_Library)
from the Library Manager, patched in two places so it builds for the ESP32-C3. **Updating the
library undoes both.**

1. `src/util/font5x7.h`: include `<Arduino.h>` instead of `<avr/pgmspace.h>`.
2. `src/SparkFun_SSD1357_OLED.cpp` line 394: add `return 0;`.

## Building and uploading

Needs the **esp32 by Espressif** boards package. The buzzer code is written for both the 2.x
and 3.x cores (they changed how LEDC works). The folder must be called `north-pole-express`.

**Arduino IDE:** board **ESP32C3 Dev Module**, your port, **USB CDC On Boot: Enabled**, then Upload.

**Command line** (from this folder; change `COM4` to your port):

```
arduino-cli compile --fqbn esp32:esp32:esp32c3:CDCOnBoot=cdc .
arduino-cli upload -p COM4 --fqbn esp32:esp32:esp32c3:CDCOnBoot=cdc .
```

## Sound

**One buzzer** (the default): the music plays through the scenic parts. The whistle and bell
pause it for a moment. For the big moments (the station, the crawl to the summit, the drop, the
slide across the ice and the arrival) the music drops out like a film score and the buzzer plays
the train instead, then the music comes back in from the top.

**Two buzzers** (`PIN_SFX`): the music and the train play together all the way, and the music
still drops out for those big moments.

The train voice plays:
- **chuffs** in time with the driving wheels: slow and heavy at the station and on the climb,
  softer at cruising speed, frantic when the wheels spin on the ice
- the **click of rail joints**, hollow on the trestles
- a **three-chime whistle** (rising as the steam comes on, sagging as it shuts off) at the
  station, the summit and the city, and two toots when the train finds the rails again
- the **bell** at the station and on arrival
- the **rush of air** down the drop
- **brakes** squealing into the North Pole, and **steam** let off at the platform

Each note of the music is struck and then dies away a little, and long notes get a touch of
vibrato. Both voices run from timers in the background, so they keep time whatever the frame
rate.

### Your own music

This copy's `tune.h` plays *The Polar Express*, from lillaassii's arrangement on Online Sequencer
([onlinesequencer.net/2475401](https://onlinesequencer.net/2475401)), folded into one buzzer line:
the piano carries the tune, the violin and horn fill its rests, and the cello's chugging vamp opens
and closes it (163 s, then it loops). The later verses, which the arrangement drops an octave, are
lifted back up where a piezo is louder. The song is under copyright, so this `tune.h` is for your
own build: if you share or publish the sketch, run `python tools/midi2tune.py --default` first,
which puts back the built-in *Jingle Bells* (1857, public domain).

Any MIDI file works, so you can drop in whatever song you have a MIDI of (on Online Sequencer, use
the sequence's *Export MIDI*):

```
python tools/midi2tune.py "my song.mid"        # writes tune.h
python tools/tune2wav.py tune.h check.wav       # listen to it on the PC first
```

then upload again. A buzzer plays one note at a time, so the converter takes the highest note
sounding at each moment from the part that looks most like the melody, and moves it into the
octaves a piezo is loudest in. Arrangements where the tune hops between instruments (like the
Polar Express one, piano then violin) come out best when you pick the part yourself. If it picks
the wrong part:

```
python tools/midi2tune.py "my song.mid" --list          # see the parts
python tools/midi2tune.py "my song.mid" --track 2       # use that one
python tools/midi2tune.py "my song.mid" --channel 4     # or that MIDI channel
python tools/midi2tune.py "my song.mid" --shift -12     # an octave lower
python tools/midi2tune.py "my song.mid" --tempo 1.1     # 10% faster
python tools/midi2tune.py --default                     # back to Jingle Bells
```

Only Python 3 is needed. It copes with damaged files (it keeps what it could read and says so),
skips drum tracks, and handles big files in well under a second.

### Loudness and switches

`MUSIC_DUTY`, `SFX_DUTY` (whistle and bell) and `CHUFF_DUTY` (everything else), out of 1023; a
piezo is loudest at 512. `MUSIC_ON`, `TRAIN_SOUNDS_ON`, `DUCK_FOR_ACTION` and `MUSIC_VIBRATO`
switch parts of it off. If the vibrato sounds rough on your buzzer, turn it off: each pitch change
re-times the PWM.

## The journey

About 5½ minutes, by cells along the line (`R_*` constants):

| Part | What happens | Default camera |
|---|---|---|
| Station | Bell, whistle, steam from the cylinders, away | Beside the platform |
| Forest | Rolling hills under deep snowy pines, villages with lit windows, a split-rail fence along the line, a frozen creek winding beside it and crossing under two timber trestles, heavy snow | Director |
| The climb | A shelf cut into a mountainside, the line winding back and forth, the train slowing and working hard | Director, mostly from the air on the valley side |
| The summit | Crawling to the top at walking pace | From the cab, along the boiler |
| The drop | A knife-edge crest, then down a gorge between ice cliffs, up to about 40°, gathering speed | From the very front of the loco, shaking |
| The ice | Across a frozen lake with the rails under the ice: the loco slides off one way and the other, slewing round, wheels spinning, the train snaking behind it, cracks opening behind it, until it finds the rails on the far shore | Director, then beside the place the rails come out of the ice |
| The tundra | Wide snowfields under the northern lights | Director |
| The city | Down a boulevard between lit buildings to the station, the great tree ahead | From the cab, then behind the train looking at the tree |

The colour grading changes with the landscape: deep blue forest, clear starry summit, icy lake,
green-tinged tundra, warm city glow.

## The cameras

The director picks shots by the part of the journey, with letterbox bars for the big moments:

- **Chase**: behind the observation car, high, the whole train ahead of you.
- **Pace**: alongside the loco: drivers turning, side rods going round, smoke pouring back.
- **Cab**: the engineer's view along the boiler (bands, handrail, stack and dome).
- **Nose**: out in front of the cowcatcher, low, in the headlamp beam.
- **Trackside**: standing beside the line as the train comes at you and rushes past.
- **Aerial**: far off to the side and up, the train sliding through the landscape.
- **Rear**: looking back off the observation car at the line falling away.

**Press BOOT** to lock the camera: director → cab → chase → nose → director. The name shows for
two seconds.

## Things to tweak

All named constants in `north-pole-express.ino`, near the top or at the start of their section.

| Constant | Default | Effect |
|---|---|---|
| `START_AT` | 0 | Start further along, to try a scene: 1650 the climb, 2600 near the summit, 2950 the ice, 3800 the northern lights, 4800 the city |
| `START_VIEW` | 0 | First camera: 0 director, 1 cab, 2 chase, 3 nose |
| `PIN_BUZZER` / `PIN_SFX` | 10 / -1 | Music buzzer (-1 for no sound); train buzzer (-1 to share the music's) |
| `SOUND_ON` / `MUSIC_ON` / `TRAIN_SOUNDS_ON` | true | All sound; the music; chuffs, clicks, air, brakes and steam |
| `DUCK_FOR_ACTION` / `MUSIC_VIBRATO` | true / true | Music drops out for the big moments; vibrato on long notes |
| `MUSIC_DUTY` / `SFX_DUTY` / `CHUFF_DUTY` | 150 / 300 / 170 | Loudness of the music, the whistle and bell, and the rest |
| `GRADE` / `AMP` (the line) | | Rail height along the journey (keyframes and slopes) and how far the line wanders sideways |
| `R_CLIMB`, `R_CREST`, `R_EDGE`, `R_BOTTOM`, `R_ICE_END`, `R_STOP` | | Where each part of the journey starts |
| `GRADES` (moonlight) | | Colour grading per landscape: haze, sky, moonlight, clouds, stars, aurora, snowfall, cloud cover |
| `PAL_FOREST` ... `PAL_CITY` (director) | | Which shots the director picks in each part, how often and for how long |
| `NUM_FLAKES` / `NUM_PUFFS` | 110 / 56 | Snowflakes; smoke, steam and snow-spray puffs (lower them if frames run late) |
| `SMOOTH_DIST` / `ZFAR` | 38 / 100 | How far out terrain is smoothed; view distance |
| `CAPTURE_FRAMES` | false | Send every frame over USB, for recording (see Voxel Flight's README) |

## Speed (please check this on your board)

I couldn't run this on a real ESP32-C3, so the frame times here are estimates. To make them, I ran
the original Voxel Flight and this mod through the same PC preview under Valgrind, counted the
instructions and floating point operations per frame (the C3 has no FPU, so each float operation
costs tens of cycles), and scaled by the original's measured 16-23 ms per frame. That puts this mod
at about 1.3-1.45× the original's work per frame, roughly **22-26 ms against the 33 ms budget**.
The sound timers add about 1-2% on top.
The terrain costs more than in the original because the cameras sit low, so more ground is in
view.

The serial monitor (115200 baud) prints the real numbers every 2 s, like Voxel Flight does. One
report looks like this (`…` = your board's timings in ms):

```
forest r 812 v 0.55 | frame: sim … gen … draw … blit … = … ms avg, … max (budget 33) late 0 | chase view 100
      draw = terrain … + sky … + train/smoke/snow … ms
```

If `late` keeps counting up, lower `NUM_FLAKES`, `SMOOTH_DIST` (30) or `ZFAR` (90), in that order.

RAM: about 75% (Voxel Flight is about 70%). The extra 15 KB is the line cache, smoke, snow and
the train's path.

## How it works

- **The line** is a function of x: the train always heads roughly +x ("north"), and the line's
  sideways position (`lateralAt`) and rail height (`gradeAt`, Hermite curves through keyframes)
  are worked out per map column and cached (`railColumn`). That makes "how far is this cell from
  the track" one subtraction, so the terrain generator can carve the line into every cell
  cheaply.
- **Terrain** keeps Voxel Flight's noise octaves, with seven landscapes along the journey instead
  of a biome map. Near the line the ground is pulled towards the rail height: cuttings,
  embankments, a shelf along the mountainside, ploughed snow banks. Where the ground falls more
  than 22 units below the line, a trestle carries it (drawn as depth-tested 3D, like the original's
  bridges).
- **The rails** are drawn by the renderer from the line's exact sideways position, so they're
  sharper than a map cell, with sleepers up close and a silver line in the distance.
- **The train**: the loco follows the line (or, on the ice, the line plus a skid curve, with the
  loco slewed into a drift). It drops a breadcrumb every half cell; each car rides on two bogies
  placed on the breadcrumb path, so the train snakes when the loco slides.
- **Models** are Voxel Flight's supersampled, depth-buffered drawing, with each point projected in
  fixed point (one combined model-to-camera matrix per car), depth-tested against the terrain so
  hills hide the train, and drawn at screen resolution when a car fills the screen.
- **The headlamp** lights a cone of ground ahead of the loco in the terrain renderer. Seen from in
  front it also glares.
- **Ice cracks** are part of the map along the skid path, hidden until the loco has passed.
- **Smoke** is a puff per chuff (four per turn of the driving wheels), left behind in the air to
  rise and spread, each drawn as a little cluster of blocks lit from above: white at the stack,
  greying as it ages. Steam and snow spray are smaller, whiter blocks.
- **Pines** are 3-cell cones drawn in tiers: rows of snow and its shadow with dark green peeking
  out between, and just snow at a distance.
- **The fence** is real posts and rails (depth-tested lines, snow on the top rail), 6 cells out
  each side through the open country, so the snow shows through it.
- **The creek** winds beside the line through the forest (worked out per map column, like the
  line), between steep icy banks kept clear of trees, and crosses under the line at the trestles. **Snow** falls in a box around the camera and streaks when the camera moves fast.
- **The northern lights** are folded curtains drawn per screen column by compass direction, so they
  stay put in the sky as the camera turns.
- **Sound** is two voices on the LEDC peripheral, each driven by its own `esp_timer`: the music
  note by note (16 ms envelope steps), the train in 2 ms steps (noise for chuffs and air comes from
  a fast-changing pitch). They use LEDC channels 0 and 2, because channels 0 and 1 share a timer
  and so a frequency. With one buzzer, the two take turns as described in Sound.
- **Light**: warm pools of lamplight on the snow beside each coach, snowflakes that glitter as they
  cross the headlamp beam, the moon's path glittering on the frozen lake, and the firebox glowing
  up into the cab view.

## Preview on a PC

`tools/preview` builds the unmodified sketch for Linux or macOS (or WSL) against stand-ins for the
Arduino and ESP-IDF functions, runs it on a simulated clock and records every frame (in the same
format as the USB capture) and every buzzer note.

```
FONTLIB=~/Arduino/libraries/SparkFun_RGB_OLED_64x64_Arduino_Library/src tools/preview/build.sh
tools/preview/preview --frames 1800 --capture ride.bin --tones ride.tones
python tools/frames.py ride.bin --gif ride.gif --start 10 --length 8 --scale 5
python tools/preview/tones2wav.py ride.tones ride.wav
```

`EXTRA_FLAGS="-DSTART_AT=2600" tools/preview/build.sh` starts at the summit, and
`EXTRA_FLAGS="-DPIN_SFX=3"` previews two buzzers (`tones2wav.py` mixes them). `--press 5000,9000`
taps BOOT at those times (ms).

## Credits and license

[Voxel Flight](https://github.com/lewtheegg/voxel-flight) by lewtheegg (MIT), which this is built
on: renderer, terrain, map streaming, clouds, moon, DMA display output and capture tools. The
default tune is *Jingle Bells* by James Lord Pierpont (1857, public domain). This copy's `tune.h`
is *The Polar Express* (Alan Silvestri and Glen Ballard), from lillaassii's Online Sequencer
arrangement, for personal use only and outside the MIT license. MIT license for everything else,
see `LICENSE`.
