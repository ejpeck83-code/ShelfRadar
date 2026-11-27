// Types shared by north-pole-express.ino. They live in a header because the Arduino build inserts
// function prototypes near the top of the .ino, before any struct declared there.
#pragma once
#include <Arduino.h>

// Landscapes, in the order the train meets them. The ground blends from one to the next.
enum Land : uint8_t { L_TOWN, L_FOREST, L_PEAKS, L_GORGE, L_LAKE, L_TUNDRA, L_POLE, NUM_LANDS };

// Story beats: the director, the driver and the sound effects key off these
enum Act : uint8_t { ACT_STATION, ACT_FOREST, ACT_CLIMB, ACT_CREST, ACT_PLUNGE, ACT_ICE, ACT_TUNDRA, ACT_CITY, NUM_ACTS };

// Ground materials. A map cell's colour index is (material << 3) | light (0..7).
enum Material : uint8_t {
  M_ICE, M_CRACK,                 // frozen water; a crack only shows once the train has gone over it
  M_SNOW, M_DRIFT,                // snowfield, wind-packed snow
  M_PINE, M_PINE_DARK,            // snow-laden pines
  M_ROCK, M_GLACIER,              // rock faces, blue ice cliffs
  M_TRACK, M_RAIL,                // ballast and sleepers; M_RAIL is only a palette entry for the rails
  M_PLATFORM, M_ROAD, M_PLAZA,
  M_LAMP, M_LAMP_RED, M_LAMP_GREEN,
  // everything from M_ROOF on is a building: drawn with crisp edges (square tops)
  M_ROOF, M_ROOF_LIT,             // cottage: snowy roof over dark walls (lit windows at night)
  // city walls, in pairs (plain, windows lit); facade kind k = M_STONE + 2k (+1 lit)
  M_STONE, M_STONE_LIT, M_BRICK, M_BRICK_LIT, M_TIMBER, M_TIMBER_LIT, M_IRON, M_IRON_LIT,
  M_SPIRE, M_ROOFTOP,
  M_XMAS,                         // the great tree, covered in twinkling lights
  NUM_MATERIALS                   // at most 32 (colour index = material << 3 | light)
};

// Extra facts terrain() reports about a cell, used to pick its material
enum TerrainFlag : uint8_t { F_TREE = 1, F_FORCED = 2, F_DRIFT = 4 };

struct TerrainInfo {
  uint8_t land;      // dominant landscape
  uint8_t flags;     // TerrainFlag bits
  uint8_t forced;    // material, when F_FORCED (track, towns, the city)
  int16_t raw;       // height before water levelling (below SEA = ice)
  uint8_t treeH;     // how much of the height is a tree (so the line can clear it)
  uint8_t sheen;     // slow noise, for the sheen on the ice
};

// What the line is doing at one world column x (see railColumn)
struct ColInfo {
  int r;             // cells along the journey
  int g;             // rail height (height units)
  int dyc;           // this cell's distance to the left (+) or right (-) of the centre line, cells
  int side;          // which side of a mountain shelf is uphill (-256 .. 256)
  int32_t skid88;    // where the loco slides across the ice (world y, 8.8 cells)
  int creekY, creekW; // a frozen creek beside the line: its centre (cells from the line), width (0 = none)
};

// Noise octaves shared by every landscape's height formula (each 0..255)
struct Octaves { int a, b, c, d, e; };

// A point on the line: grade (rail height) keyframes, joined by Hermite curves
struct GradeKey { int16_t r; int16_t h; float m; };   // cells along the journey, height units, slope
struct AmpKey { int16_t r; int16_t a; };              // how far the line wanders sideways (cells)

// A screen point of a projected model (in supersampled pixels)
struct ScreenPt { int x, y, z; bool ok; };   // z = depth, 1/256 cell

// A projected world point with its distance, for depth-tested 3D objects (trestles)
struct ScreenPtZ { float x, y, z; bool ok; };

// Lighting for the current part of the journey (colours 0..255, factors 0..256)
struct DayLight {
  int skyH[3], skyZ[3];   // sky colour at the horizon (also the haze colour) and overhead
  int ground[3];          // moonlight on the ground
  int glow;               // town lights, 0 .. 256
  int stars;              // star visibility
  int day;                // 0 night .. 256 full day (always night here)
  int warm;               // unused (kept from the original's sunset)
  int cloud[3];           // cloud colour
  int aurora;             // northern lights, 0 .. 256
  int snow;               // snowfall, 0 .. 256
  int clouds;             // cloud layer opacity, 0 .. 256
};

// Colour grading per landscape: blended along the journey
struct Grade { uint8_t haze[3], sky[3], ground[3], cloud[3]; uint8_t stars, aurora, snow, clouds; };

// Models: a list of 3D points and a list of drawing primitives that use them
enum PrimType : uint8_t {
  PR_TRI, PR_QUAD, PR_LINE, PR_DOT,     // a, b, c, d = point indices
  PR_GLOW,                              // a full-bright light at a (headlamp, lanterns)
  PR_LIT,                               // quad a b c d at full brightness (lit windows)
  PR_WHEEL,                             // wheel at hub a, radius c / 40 cells, in the forward/up plane
  PR_ROD                                // side rod between hubs a and b on the cranks (phase c)
};
struct Prim { uint8_t type, a, b, c, d, col; };

struct ModelDef {
  const char *name;
  const float (*verts)[3]; uint8_t nv;  // forward, right, up (cells)
  const Prim *prims; uint8_t np;        // drawn in order (later ones win where they touch)
  const uint8_t (*cols)[3];             // colour slots used by the primitives
  float halfLen;                        // half its length (cells), for coupling cars together
  int16_t (*vq)[3];                     // the same points in fixed point (1/256 cell), made at boot
};

// Where a model is and how it's turned
struct Pose { int32_t x, y; float h, heading, pitch, roll; };   // 8.8 cells, height units, radians

// The loco's path, laid down every half cell; the cars follow it
struct Crumb { int32_t x, y; float h; };

// Smoke and steam
struct Puff { float x, y, h, r, vh; uint16_t age, life; uint8_t kind; bool used; };

// Falling snow (world position, and last screen position for streaks)
struct Flake { int32_t x8, y8, h16; int16_t sx, sy; };   // journey-relative 1/256 cells, 1/16 height units

// One camera shot of the director
struct Shot { uint8_t kind; int16_t len, age; int8_t side; float p0, p1, p2; float fx, fy, fh; };

// A tune for the buzzer: MIDI note (0 = rest) and length (ms)
struct TuneNote { uint8_t note; uint16_t ms; };
