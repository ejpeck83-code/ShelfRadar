// North Pole Express: a Christmas Eve steam train ride through endless procedural snow country,
// on the 0.6" 64x64 SSD1357 colour OLED and an ESP32-C3. A mod of Voxel Flight (same voxel
// renderer, same look), turned into a train journey with a camera director.
// Wiring: GND->GND  VCC->3V3  SCL->GPIO4  SDA->GPIO6  CS->GPIO7  DC->GPIO1  RES->GPIO0
//         passive piezo buzzer: + -> GPIO10, - -> GND (optional: the music, and the train if it's
//         the only one); a second one on GPIO3 (set PIN_SFX to 3) plays the train over the music
// The BOOT button (GPIO9 on the SuperMini) changes the camera: director, cab, chase, nose.
// Needs the (patched) SparkFun RGB OLED 64x64 library. See README.md for building and tweaking.
//
// The journey (cells along the line; about 5.5 minutes, then a new world):
//   station .. snowy forest .. the long climb .. the summit .. the drop .. sliding over the
//   frozen lake (and finding the rails again) .. the tundra under the northern lights .. the
//   North Pole city and its great tree. Then the next journey, in a new world.
//
// CONTENTS - search for these section headers ("// ---------- name"):
//   pins and settings ........ right below
//   colour + drawing helpers . rgb(), blending, px(), text, blit()
//   materials ................ snow, ice, pines, track, towns; which ones glow
//   noise .................... hash, smooth value noise
//   the line ................. the route: rail height (grade), curves, the skid on the ice
//   terrain .................. the landscapes along the line, towns, the city, the track bed
//   streaming map ............ the 256x256 ring-buffer map that is regenerated as you go
//   moonlight ................ colour grading per landscape; fog palette
//   train models ............. loco, tender, coaches, observation car
//   the train ................ driving, speed on the climb / the drop / the ice, smoke puffs
//   director ................. camera shots: chase, cab, nose, trackside, aerial, rear
//   sky ...................... gradient, northern lights, stars, moon, clouds
//   terrain renderer ......... voxel ray march with the headlamp, rails, ice cracks, lights
//   trestles ................. timber bridges over frozen creeks (depth-tested 3D)
//   model drawing ............ anti-aliased, depth-tested model drawing
//   smoke and snow ........... puffs from the stack, falling snow
//   sound .................... buzzer music (tune.h) with the whistle and bell
//   title screen ............. the loco under a spotlight
//   setup and main loop ...... startup and the per-frame update / draw / timing report
// Shared structs and enums live in train_types.h; the music is in tune.h.

#include <SPI.h>
#include "SparkFun_RGB_OLED_64x64.h"
#include "util/font5x7.h"
#include "train_types.h"
#include "tune.h"
#include "driver/spi_master.h"
#include "driver/gpio.h"
#include "esp_timer.h"

// ---------- pins and settings ----------
#define PIN_SCK  4
#define PIN_MOSI 6
#define PIN_CS   7
#define PIN_DC   1
#define PIN_RES  0
#define PIN_BTN  9          // BOOT button on the SuperMini (pressed = LOW): changes the camera
#define PIN_BUZZER 10       // passive piezo buzzer for the music (-1 = no sound at all)
#ifndef PIN_SFX
#define PIN_SFX    -1       // optional second passive buzzer for the train sounds (GPIO3 is free on
#endif                      // the SuperMini); -1 = the train shares the music's buzzer
#define SPI_HZ   8000000

// For testing a scene: start further along the line, and/or with a fixed camera
#ifndef START_AT
#define START_AT 0          // cells past the station: 1650 the climb, 2600 near the summit,
#endif                      // 2950 the ice, 3800 the northern lights, 4800 the city
#ifndef START_VIEW
#define START_VIEW 0        // 0 director, 1 cab, 2 chase, 3 nose (BOOT cycles them)
#endif

RGB_OLED_64x64 oled;

const int W = 64, H = 64;
uint16_t fb[W * H];
uint8_t  zb[W * H];          // depth per pixel (2 per cell, 255 = sky)
uint8_t  sin8[256];
uint8_t  smooth32[32];

const uint32_t FRAME_MS = 33;      // ~30 fps target

// Camera / projection. Horizontal: 1 map cell = 1 unit. Vertical: heights 0..255, 2 per cell.
const float TAN_HALF_FOV = 0.75f;              // horizontal half field of view (about 74 deg total)
const float KX = 32.0f / TAN_HALF_FOV;         // pixels per cell at distance 1
const float KY = KX / 2;                       // pixels per height unit at distance 1
const float BASE_HORIZON = 20;                 // horizon row of a level chase camera
float horizonY = BASE_HORIZON;                 // moves up and down: that's how the camera pitches
const float ZFAR = 100;                        // view distance in cells
const float FOG_START = 0.45f;                 // fraction of the view distance where the haze begins
const bool CAPTURE_FRAMES = false;             // true: also send every frame over USB (see README)

// Sound (see the sound section and README)
const bool SOUND_ON = true;
const bool MUSIC_ON = true;                    // false: just the train
const bool TRAIN_SOUNDS_ON = true;             // chuffs, rail clicks, rushing air, brakes, steam
const bool DUCK_FOR_ACTION = true;             // the music drops out for the station, the summit, the
                                               // drop and the ice, and comes back in afterwards
const int MUSIC_DUTY = 150;                    // music loudness, of 1023 (a piezo is loudest at 512)
const bool MUSIC_VIBRATO = true;               // a touch of vibrato on long notes (false if it sounds rough)
const int SFX_DUTY = 300;                      // whistle and bell
const int CHUFF_DUTY = 170;                    // chuffs, clicks, rushing air, brakes, steam
const bool TWO_BUZZERS = PIN_SFX >= 0 && PIN_SFX != PIN_BUZZER;

// World
const int SEA = 40;                            // ice level (height units): every lake is frozen
const int MAP_N = 256;                         // ring-buffer map size (cells); view must stay < MAP_N/2
const int32_t JX0 = 100000, JY0 = 100000;      // world cell where the journey starts; the line
                                               // runs towards +x ("north")

// The journey, in cells along the line from JX0
const int R_START = 60;                        // the station
const int R_CLIMB = 1650;                      // the long climb starts
const int R_CREST = 2700, R_EDGE = 2730;       // the summit, and the lip of the drop
const int R_BOTTOM = 2955;                     // foot of the drop: onto the frozen lake
const int R_ICE_END = 3700;                    // the rails come up out of the ice
const int R_TUNDRA = 3720, R_CITY = 4720;
const int CITY_CX = 5060, CITY_RADIUS = 110;   // the North Pole city, and its great tree
const int R_STOP = 5020;                       // the buffer stop at the North Pole station

const char *LAND_NAME[NUM_LANDS] = { "town", "forest", "peaks", "gorge", "lake", "tundra", "pole" };
const char *ACT_NAME[NUM_ACTS] = { "station", "forest", "climb", "crest", "plunge", "ice", "tundra", "city" };

static inline float clampf(float v, float lo, float hi) { return v < lo ? lo : (v > hi ? hi : v); }
static inline int clampi(int v, int lo, int hi) { return v < lo ? lo : (v > hi ? hi : v); }
static inline float smoothstepf(float a, float b, float x) { float t = clampf((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }
static inline int lerpi(int a, int b, int t) { return a + (((b - a) * t) >> 8); }   // t 0..256
static inline float lerpf(float a, float b, float t) { return a + (b - a) * t; }
static inline int smooth256(int k) { return (k * k * (768 - 2 * k)) >> 16; }        // smoothstep, 0..256
static inline float wrapPi(float a) {
  while (a > PI) a -= TWO_PI;
  while (a < -PI) a += TWO_PI;
  return a;
}

// 4x4 ordered-dither thresholds (0..15)
const uint8_t BAYER[4][4] = { { 0, 8, 2, 10 }, { 12, 4, 14, 6 }, { 3, 11, 1, 9 }, { 15, 7, 13, 5 } };

// ---------- colour + drawing helpers ----------
static inline uint16_t rgb(int r, int g, int b) {
  r = clampi(r, 0, 255); g = clampi(g, 0, 255); b = clampi(b, 0, 255);
  return ((r & 0xF8) << 8) | ((g & 0xFC) << 3) | (b >> 3);
}
static inline uint16_t dim4(uint16_t c) { return (c >> 2) & 0x39E7; }               // x 1/4
static inline uint16_t dim34(uint16_t c) { return c - dim4(c); }                    // x 3/4
static inline uint16_t half565(uint16_t a, uint16_t b) { return ((a >> 1) & 0x7BEF) + ((b >> 1) & 0x7BEF); }
// Blend RGB565 colour c towards (r, g, b) by a (0..256)
static inline uint16_t blend565(uint16_t c, int r, int g, int b, int a) {
  int cr = (c >> 11) << 3, cg = ((c >> 5) & 63) << 2, cb = (c & 31) << 3;
  return rgb(lerpi(cr, r, a), lerpi(cg, g, a), lerpi(cb, b, a));
}

inline void px(int x, int y, uint16_t c) { if ((unsigned)x < W && (unsigned)y < H) fb[y * W + x] = c; }

// 5x7 text from the OLED library's font (6 px per character)
void drawText(int x, int y, const char *s, uint16_t c) {
  for (; *s; s++, x += 6) {
    const unsigned char *g = font5x7 + 6 + (uint8_t)*s * 5;
    for (int col = 0; col < 5; col++) {
      uint8_t bits = pgm_read_byte(g + col);
      for (int row = 0; row < 7; row++) if (bits & (1 << row)) px(x + col, y + row, c);
    }
  }
}
int textWidth(const char *s) { return strlen(s) * 6 - 1; }
// Text with a dark outline, readable over anything
void drawTextOutlined(int x, int y, const char *s, uint16_t c) {
  for (int k = 0; k < 4; k++) drawText(x + (k == 0) - (k == 1), y + (k == 2) - (k == 3), s, rgb(0, 0, 8));
  drawText(x, y, s, c);
}

// Frames go to the display by DMA in the background (as in Voxel Flight). The library starts the
// display up over the Arduino SPI driver; then dmaInit() hands the bus to the ESP-IDF SPI driver.
// blit() converts the frame into one of two byte buffers, waits for the previous frame's transfer
// to finish (normally long done), sends the 3 short window commands, and queues the 8 KB of
// pixels, which then go out by DMA while the next frame is being drawn.
spi_device_handle_t oledDev = nullptr;
DMA_ATTR uint8_t txBuf[2][W * H * 2] __attribute__((aligned(4)));
int txCur = 0;
bool dmaPending = false;
spi_transaction_t dmaTrans;

static void IRAM_ATTR oledPreCb(spi_transaction_t *t) { gpio_set_level((gpio_num_t)PIN_DC, (int)(intptr_t)t->user); }

void dmaInit() {
  SPI.end();
  spi_bus_config_t bus = {};
  bus.mosi_io_num = PIN_MOSI; bus.miso_io_num = -1; bus.sclk_io_num = PIN_SCK;
  bus.quadwp_io_num = -1; bus.quadhd_io_num = -1;
  bus.max_transfer_sz = W * H * 2;
  spi_device_interface_config_t dev = {};
  dev.clock_speed_hz = SPI_HZ;
  dev.mode = 3;                                          // as the library uses
  dev.spics_io_num = PIN_CS;
  dev.queue_size = 2;
  dev.pre_cb = oledPreCb;
  esp_err_t e1 = spi_bus_initialize(SPI2_HOST, &bus, SPI_DMA_CH_AUTO);
  esp_err_t e2 = spi_bus_add_device(SPI2_HOST, &dev, &oledDev);
  pinMode(PIN_DC, OUTPUT);
  Serial.printf("DMA display transfer: %s\n", (e1 == ESP_OK && e2 == ESP_OK) ? "on" : "FAILED");
  if (e2 != ESP_OK) oledDev = nullptr;
}

static void oledSend(const uint8_t *d, int n, int dc) {   // short blocking transfer
  spi_transaction_t t = {};
  t.length = n * 8;
  t.user = (void *)(intptr_t)dc;
  if (n <= 4) { t.flags = SPI_TRANS_USE_TXDATA; memcpy(t.tx_data, d, n); } else t.tx_buffer = d;
  spi_device_polling_transmit(oledDev, &t);
}

void blit() {
  uint8_t *tx = txBuf[txCur];
  for (int i = 0; i < W * H; i++) { tx[2 * i] = fb[i] >> 8; tx[2 * i + 1] = fb[i] & 0xFF; }
  if (CAPTURE_FRAMES) {                                  // copy of the frame to the PC (see tools/)
    Serial.write((const uint8_t *)"VFRM", 4);
    Serial.write(tx, W * H * 2);
  }
  if (!oledDev) {                                        // before dmaInit (or if it failed)
    oled.write_ram(tx, OLED_64x64_START_ROW, OLED_64x64_START_COL,
                   OLED_64x64_STOP_ROW, OLED_64x64_STOP_COL, W * H * 2);
    return;
  }
  if (dmaPending) { spi_transaction_t *r; spi_device_get_trans_result(oledDev, &r, portMAX_DELAY); dmaPending = false; }
  const uint8_t rowCmd = 0x75, rows[2] = { OLED_64x64_START_ROW, OLED_64x64_STOP_ROW };
  const uint8_t colCmd = 0x15, cols[2] = { OLED_64x64_START_COL, OLED_64x64_STOP_COL };
  const uint8_t ramCmd = 0x5C;
  oledSend(&rowCmd, 1, 0); oledSend(rows, 2, 1);
  oledSend(&colCmd, 1, 0); oledSend(cols, 2, 1);
  oledSend(&ramCmd, 1, 0);
  memset(&dmaTrans, 0, sizeof(dmaTrans));
  dmaTrans.length = W * H * 2 * 8;
  dmaTrans.tx_buffer = tx;
  dmaTrans.user = (void *)1;
  if (spi_device_queue_trans(oledDev, &dmaTrans, portMAX_DELAY) == ESP_OK) dmaPending = true;
  txCur ^= 1;                                            // draw the next frame into the other buffer
}

// ---------- materials ----------
// Colour of each material in full light (the moonlight grading dims and tints it). Some also
// glow at night: street lamps and city windows.
const uint8_t MAT_RGB[NUM_MATERIALS][3] = {
  { 105, 172, 232 },   // M_ICE       blue ice
  {  55,  92, 128 },   // M_CRACK
  { 236, 240, 248 },   // M_SNOW
  { 218, 226, 244 },   // M_DRIFT
  {  40,  86,  60 },   // M_PINE      (snow on the branches is drawn in tiers)
  {  28,  64,  46 },   // M_PINE_DARK
  { 100, 100, 112 },   // M_ROCK
  { 140, 200, 238 },   // M_GLACIER
  { 124, 114, 108 },   // M_TRACK     ballast and sleepers, dusted with snow
  { 205, 210, 222 },   // M_RAIL
  { 172, 170, 168 },   // M_PLATFORM
  { 196, 198, 208 },   // M_ROAD      a snowy street
  { 206, 206, 212 },   // M_PLAZA
  { 196, 198, 208 },   // M_LAMP      a street with a lamp
  { 196, 198, 208 },   // M_LAMP_RED
  { 196, 198, 208 },   // M_LAMP_GREEN
  { 228, 232, 242 },   // M_ROOF      cottage: snow on the roof
  { 228, 232, 242 },   // M_ROOF_LIT
  { 168, 160, 150 },   // M_STONE
  { 178, 168, 152 },   // M_STONE_LIT
  { 150,  78,  60 },   // M_BRICK
  { 165,  90,  68 },   // M_BRICK_LIT
  {  98,  72,  52 },   // M_TIMBER
  { 112,  82,  58 },   // M_TIMBER_LIT
  {  72,  80,  95 },   // M_IRON
  {  86,  94, 108 },   // M_IRON_LIT
  { 150, 150, 158 },   // M_SPIRE     clock tower spire (red light on top)
  { 220, 224, 234 },   // M_ROOFTOP   flat roof under snow
  {  30,  88,  48 },   // M_XMAS
};
const uint8_t MAT_GLOW[NUM_MATERIALS][3] = {   // night glow (0 = none)
  {0,0,0},{0,0,0},{0,0,0},{0,0,0},{0,0,0},{0,0,0},{0,0,0},{0,0,0},{0,0,0},{0,0,0},{0,0,0},{0,0,0},{0,0,0},
  { 255, 170,  60 },   // M_LAMP
  { 255,  50,  35 },   // M_LAMP_RED
  {  50, 255,  90 },   // M_LAMP_GREEN
  {0,0,0},{0,0,0},     // cottages: their windows are drawn by the renderer
  {   0,   0,   0 }, { 215, 170,  95 },   // stone: warm gold
  {   0,   0,   0 }, { 220, 140,  70 },   // brick: amber
  {   0,   0,   0 }, { 230, 125,  50 },   // timber: firelight
  {   0,   0,   0 }, { 175, 180, 160 },   // iron: cool white
  {0,0,0},{0,0,0},{0,0,0},
};
static inline bool isTower(int m) { return m >= M_STONE && m <= M_IRON_LIT; }   // floors / windows

uint8_t matLit[256][3];    // material colour x slope light, for every colour index
uint16_t fogPal[16][256];  // [fog level 15 = near][material << 3 | light], rebuilt as the light changes

void buildMatLit() {
  for (int i = 0; i < 256; i++) {
    int m = i >> 3, l = i & 7;
    if (m >= NUM_MATERIALS) { matLit[i][0] = matLit[i][1] = matLit[i][2] = 0; continue; }
    bool snowy = m <= M_DRIFT || m == M_GLACIER || m == M_ROOF || m == M_ROOF_LIT || m == M_ROOFTOP;
    float k = snowy ? 0.3f + 0.7f * l / 7 : 0.45f + 0.55f * l / 7;   // snow shows the slopes more
    for (int ch = 0; ch < 3; ch++) matLit[i][ch] = (uint8_t)min(255.0f, MAT_RGB[m][ch] * k);
  }
}

// ---------- noise ----------
// Everything grows from worldSeed, picked fresh for every journey.
uint32_t worldSeed;
int seedOX[8], seedOY[8];          // per-field offsets so the noise fields are independent

static inline uint32_t hash32(int x, int y) {
  uint32_t h = (uint32_t)x * 374761393u + (uint32_t)y * 668265263u + worldSeed;
  h = (h ^ (h >> 13)) * 1274126177u;
  return h ^ (h >> 16);
}
static inline uint8_t hash2(int x, int y) { return hash32(x, y) >> 24; }

// A noise field with its own seed offset (0..255, lattice spacing 1 << shift, shift <= 5).
// Neighbouring cells usually share the same four lattice corners, so each field remembers the
// last corners it hashed and reuses them.
int cacheIX[8] = { INT32_MIN, INT32_MIN, INT32_MIN, INT32_MIN, INT32_MIN, INT32_MIN, INT32_MIN, INT32_MIN }, cacheIY[8];
uint8_t cacheV[8][4];
static inline int field(int x, int y, int shift, int k) {
  x += seedOX[k]; y += seedOY[k];
  int ix = x >> shift, iy = y >> shift;
  if (ix != cacheIX[k] || iy != cacheIY[k]) {
    cacheIX[k] = ix; cacheIY[k] = iy;
    cacheV[k][0] = hash2(ix, iy);     cacheV[k][1] = hash2(ix + 1, iy);
    cacheV[k][2] = hash2(ix, iy + 1); cacheV[k][3] = hash2(ix + 1, iy + 1);
  }
  int fx = smooth32[(x & ((1 << shift) - 1)) << (5 - shift)];
  int fy = smooth32[(y & ((1 << shift) - 1)) << (5 - shift)];
  const uint8_t *v = cacheV[k];
  int top = v[0] + (((v[1] - v[0]) * fx) >> 8);
  int bot = v[2] + (((v[3] - v[2]) * fx) >> 8);
  return top + (((bot - top) * fy) >> 8);
}

// The same noise for big features (lattice 1 << shift cells, any shift up to 9), evaluated at
// every cell, so it never changes in steps.
static inline int bigField(int x, int y, int shift, int k, int scale) {
  x += seedOX[k] * scale; y += seedOY[k] * scale;
  int ix = x >> shift, iy = y >> shift, m = (1 << shift) - 1;
  if (ix != cacheIX[k] || iy != cacheIY[k]) {
    cacheIX[k] = ix; cacheIY[k] = iy;
    cacheV[k][0] = hash2(ix, iy);     cacheV[k][1] = hash2(ix + 1, iy);
    cacheV[k][2] = hash2(ix, iy + 1); cacheV[k][3] = hash2(ix + 1, iy + 1);
  }
  int fx = (x & m) << (9 - shift), fy = (y & m) << (9 - shift);   // 0..511
  fx = (fx * fx * (1536 - 2 * fx)) >> 19;
  fy = (fy * fy * (1536 - 2 * fy)) >> 19;
  const uint8_t *v = cacheV[k];
  int top = v[0] + (((v[1] - v[0]) * fx) >> 8);
  int bot = v[2] + (((v[3] - v[2]) * fx) >> 8);
  return top + (((bot - top) * fy) >> 8);
}

// ---------- the line ----------
// The route is a function of x: the line runs towards +x and wanders sideways (lateralAt) by an
// amount that changes along the journey (gentle in the forest, winding on the climb, dead
// straight over the summit and down the drop). The rail height (gradeAt) follows keyframes
// joined by smooth curves: flat through the forest, the long climb, the summit, the drop (at
// its steepest about 40 degrees on screen), level across the lake. Everything a cell needs to
// know about the line at its x is worked out once per map column (railColumn).
const GradeKey GRADE[] = {
  { -2000, 50, 0 }, { 300, 50, 0 }, { 900, 56, 0.012f }, { 1550, 62, 0 }, { 1650, 64, 0.04f },
  { 2660, 222, 0.13f }, { R_CREST, 228, 0 }, { R_EDGE, 228, 0 }, { 2900, 48, -0.9f }, { 2960, 40, 0 },
  { R_ICE_END, 40, 0 }, { 3840, 50, 0.05f }, { 4040, 54, 0 }, { 9000, 54, 0 },
};
const AmpKey AMP[] = {
  { -2000, 0 }, { 250, 0 }, { 600, 22 }, { 1500, 24 }, { 1700, 30 }, { 2560, 30 }, { 2680, 0 },
  { 3720, 0 }, { 3900, 12 }, { 4500, 12 }, { 4650, 0 }, { 9000, 0 },
};
const int CREEK_R[2] = { 880, 1250 };          // frozen creeks the forest line crosses on trestles
float trackPh1, trackPh2, sidePh, skidPh;      // per journey

float gradeAt(float r) {
  const int n = sizeof(GRADE) / sizeof(GRADE[0]);
  if (r <= GRADE[0].r) return GRADE[0].h;
  for (int i = 0; i < n - 1; i++) {
    const GradeKey &a = GRADE[i], &b = GRADE[i + 1];
    if (r > b.r) continue;
    float dx = b.r - a.r, t = (r - a.r) / dx, t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * a.h + (t3 - 2 * t2 + t) * a.m * dx + (-2 * t3 + 3 * t2) * b.h + (t3 - t2) * b.m * dx;
  }
  return GRADE[n - 1].h;
}
float ampAt(float r) {
  const int n = sizeof(AMP) / sizeof(AMP[0]);
  for (int i = 0; i < n - 1; i++) {
    if (r > AMP[i + 1].r) continue;
    if (r <= AMP[i].r) return AMP[i].a;
    float t = smoothstepf(AMP[i].r, AMP[i + 1].r, r);
    return AMP[i].a + (AMP[i + 1].a - AMP[i].a) * t;
  }
  return 0;
}
// Sideways position of the line (cells from JY0, + = left of the direction of travel)
float lateralAt(float r) {
  float a = ampAt(r);
  if (a == 0) return 0;
  return a * (0.65f * sinf(r * 0.019f + trackPh1) + 0.35f * sinf(r * 0.0335f + trackPh2));
}
// On the ice the loco loses the rails: it slides off to one side and the other, and finds the
// line again where the rails come up out of the ice
float skidAt(float r) {
  const float a = R_BOTTOM + 12, b = R_ICE_END - 14;
  if (r <= a || r >= b) return 0;
  float u = (r - a) / (b - a), env = sinf(u * (float)PI);
  return 30 * env * env * sinf(u * 2.5f * (float)TWO_PI + skidPh);
}
float pathAt(float r) { return lateralAt(r) + skidAt(r); }
// Which side of a mountain shelf is uphill (-256 .. 256)
int sideAt(float r) { return (int)clampf(sinf(r * 0.0045f + sidePh) * 360, -256, 256); }

Act actAt(float r) {
  if (r < 120) return ACT_STATION;
  if (r < R_CLIMB) return ACT_FOREST;
  if (r < R_CREST - 10) return ACT_CLIMB;
  if (r < R_EDGE) return ACT_CREST;
  if (r < R_BOTTOM) return ACT_PLUNGE;
  if (r < R_TUNDRA) return ACT_ICE;
  if (r < R_CITY) return ACT_TUNDRA;
  return ACT_CITY;
}

// Landscapes along the journey, with soft borders (half-widths in cells)
const int16_t LAND_START[NUM_LANDS] = { -32000, 330, 1600, 2735, 2935, 3720, 4720 };
const int16_t LAND_BLEND[NUM_LANDS] = { 0, 120, 150, 30, 40, 100, 120 };
// The landscape at r, the neighbouring one blended in (or -1) and how much (0 .. 128)
void landAt(int r, int &a, int &b, int &w) {
  int i = NUM_LANDS - 1;
  while (i > 0 && r < LAND_START[i]) i--;
  a = i; b = -1; w = 0;
  int d0 = r - LAND_START[i];
  if (i > 0 && d0 < LAND_BLEND[i]) { b = i - 1; w = (LAND_BLEND[i] - d0) * 128 / LAND_BLEND[i]; }
  else if (i < NUM_LANDS - 1 && LAND_START[i + 1] - r <= LAND_BLEND[i + 1]) {
    b = i + 1; w = (LAND_BLEND[i + 1] - (LAND_START[i + 1] - r)) * 128 / LAND_BLEND[i + 1];
  }
  if (b >= 0) w = (w * w * (768 - 2 * w)) >> 16;         // smoothstep across the border zone
}

// Per map column: where the line is (a 512-column cache keyed by world x, which covers the
// 256-cell map window with room to spare). The renderer reads it for the rails.
const int RC_N = 512;
enum RailFlag : uint8_t { RF_BED = 1, RF_TRESTLE = 2, RF_LAKE = 4 };
int32_t rcTag[RC_N];          // world x held in this slot
int32_t rcY[RC_N];            // centre line, world y in 8.8 cells
int32_t rcSkid[RC_N];         // the loco's slide across the ice, world y in 8.8 cells
int16_t rcG[RC_N];            // rail height, 1/16 height units
int16_t rcSide[RC_N];         // uphill side of a shelf
int8_t rcCreekY[RC_N];        // the frozen creek beside the line (cells from it), and its width
uint8_t rcCreekW[RC_N];
uint8_t rcCos[RC_N];          // cos of the line's angle (/256), for distances across it
uint8_t rcFlag[RC_N];         // RailFlag bits
int landHeight(int land, int x, int y, const Octaves &o, TerrainInfo &t, bool primary, const ColInfo &c);

static inline void octavesAt(int x, int y, Octaves &o) {
  o.a = bigField(x, y, 6, 0, 2);
  o.b = field(x, y, 5, 1);
  o.c = field(x, y, 4, 2);
  o.d = field(x, y, 3, 3);
  o.e = field(x, y, 2, 4);
}

// The ground as nature made it (no line, no towns), for deciding where the line needs a trestle
int naturalHeight(int x, int y, const ColInfo &c) {
  Octaves o;
  octavesAt(x, y, o);
  int a, b, w;
  landAt(c.r, a, b, w);
  TerrainInfo t = {};
  int h = landHeight(a, x, y, o, t, false, c);
  if (b >= 0 && w > 0) h = (h * (256 - w) + landHeight(b, x, y, o, t, false, c) * w) >> 8;
  return h;
}

int railColumn(int x) {
  int s = x & (RC_N - 1);
  if (rcTag[s] == x) return s;
  rcTag[s] = x;
  float r = x - JX0 + 0.5f;                              // cell centre
  float y = lateralAt(r), sl = lateralAt(r + 0.5f) - lateralAt(r - 0.5f);
  float g = gradeAt(r);
  rcY[s] = (JY0 << 8) + (int32_t)(y * 256);
  rcSkid[s] = (JY0 << 8) + (int32_t)((y + skidAt(r)) * 256);
  rcG[s] = (int16_t)(g * 16);
  rcSide[s] = sideAt(r);
  // a frozen creek winds along beside the line through the forest, crossing under it at the trestles
  rcCreekY[s] = 0; rcCreekW[s] = 0;
  if (r > CREEK_R[0] - 330 && r < CREEK_R[1] + 330) {
    rcCreekY[s] = (int8_t)(19 * sinf((r - CREEK_R[0]) * (float)PI / (CREEK_R[1] - CREEK_R[0])));
    rcCreekW[s] = (uint8_t)(3 + 1.5f * (1 + sinf(r * 0.021f)));
  }
  rcCos[s] = (uint8_t)min(255.0f, 256 / sqrtf(1 + sl * sl));
  uint8_t f = 0;
  if (r < R_BOTTOM - 4 || (r >= R_ICE_END && r < R_STOP + 6)) f |= RF_BED;   // (under the ice between)
  if (r >= R_BOTTOM - 20 && r < R_ICE_END + 20) f |= RF_LAKE;
  if (f & RF_BED) {
    ColInfo c = { (int)r, (int)g, 0, rcSide[s], rcSkid[s], rcCreekY[s], rcCreekW[s] };
    if (g - naturalHeight(x, (rcY[s] + 128) >> 8, c) > 22) f |= RF_TRESTLE;
  }
  rcFlag[s] = f;
  return s;
}

// ---------- terrain ----------
// One height formula per landscape, all built from the same five noise octaves (64, 32, 16, 8
// and 4 cell features) so blending two landscapes at a border costs little. Near the line the
// ground is pulled towards the rail height, so the line runs through cuttings and along shelves
// rather than through walls. All integer maths.
static inline int ridge(int n) { return 255 - abs(2 * n - 255); }   // 255 along the noise's mid-line

// Snowy pines: little cones 3 cells across (a tall centre, shorter branches around it), one per
// 3x3 block where the density says so
static inline int pineAt(int x, int y, int density, TerrainInfo &t, bool primary) {
  int bx = x / 3, by = y / 3;
  uint32_t r = hash32(bx * 3 + 17, by * 5 + 3);
  if ((int)(r & 255) >= density) return 0;
  int dx = abs(x - (bx * 3 + 1)), dy = abs(y - (by * 3 + 1));
  int th = 8 + ((r >> 8) & 7) + ((r >> 11) & 1) * 6;
  int h = (dx | dy) == 0 ? th : (dx + dy == 1 ? th * 5 / 8 : th / 4);
  if (primary) { t.flags |= F_TREE; t.treeH = h; t.forced = (dx | dy) == 0 || ((r >> 12) & 1) ? M_PINE : M_PINE_DARK; }
  return h;
}

int landHeight(int land, int x, int y, const Octaves &o, TerrainInfo &t, bool primary, const ColInfo &c) {
  int base = (o.a * 4 + o.b * 2 + o.c) / 7;
  int g = c.g, ad = abs(c.dyc);
  switch (land) {
    case L_TOWN: {       // gentle open ground around the station
      int h = 46 + (base >> 3) + (o.d >> 5);
      if (o.c > 185) h += pineAt(x, y, (o.c - 185) * 3, t, primary);
      return h;
    }
    case L_FOREST: {     // rolling hills under deep pine forest, flatter near the line
      int nat = g - 34 + (base >> 1) + (o.d >> 4);
      int k = clampi((ad - 6) * 256 / 40, 70, 256);
      int h = g + (((nat - g) * k) >> 8) + (o.e >> 5);
      if (c.creekW) {                                    // the creek beside the line: a frozen bed
        int dd = abs(c.dyc - c.creekY), bed = SEA - 8;   // between steep icy banks
        if (dd <= c.creekW) h = min(h, bed);
        else if (dd < c.creekW + 3) h = min(h, bed + (h - bed) * (dd - c.creekW) / 3);
      }
      for (int i = 0; i < 2; i++) {                      // frozen creeks across the line
        int d = abs(c.r - CREEK_R[i] + ((o.b - 128) >> 3));
        if (d < 34) { int q = 34 - d; h -= q * q * 52 / (34 * 34); }
      }
      bool creekBank = c.creekW && abs(c.dyc - c.creekY) < c.creekW + 6;   // (the creek's banks stay clear)
      if (h > SEA + 2 && o.c > 96 && !creekBank) h += pineAt(x, y, min(230, (o.c - 96) * 2), t, primary);
      return h;
    }
    case L_PEAKS: {      // big ridged mountains; near the line, a shelf cut into the mountainside
      int r1 = ridge(o.a), r2 = ridge(o.b);
      int m = 30 + (o.a >> 1) + ((r1 * r1) >> 9) + ((r2 * r2) >> 11) + (o.c >> 3) + (o.e >> 5);
      int ledge = g + ((c.dyc * c.side * 5) >> 10) + (ad >> 2) - 4;   // one side climbs, the other falls away
      int k = smooth256(clampi((ad - 14) * 256 / 70, 0, 256));
      int h = ledge + (((m - ledge) * k) >> 8) + (o.d >> 4);
      if (h < 120 && o.c > 110) h += pineAt(x, y, (o.c - 110) * 2, t, primary);
      return h;
    }
    case L_GORGE: {      // the drop: over a knife-edge summit and down into a gorge cut through
      // the mountain. The mountains stay where they are while the line falls, so at the top the
      // ground falls away on both sides and further down the line runs between ice cliffs.
      int r1 = ridge(o.a), r2 = ridge(o.b);
      int m = 70 + (o.a >> 2) + ((r1 * r1) >> 10) + ((r2 * r2) >> 11) + (o.c >> 3) + (o.e >> 5);
      int k = smooth256(clampi((ad - 3) * 256 / 22, 0, 256));
      return g + (((m - g) * k) >> 8) + (o.d >> 5);
    }
    case L_LAKE: {       // a frozen lake, rocky islands away from where the train slides
      int h = SEA - 12 + (o.b >> 5);
      int sk = abs(y - (c.skid88 >> 8));
      if (o.b > 196 && sk > 22) h = SEA - 2 + ((o.b - 196) >> 1) + (o.d >> 4);
      if (ad > 110) h = max(h, SEA - 6 + (ad - 110) * 3 / 4 + (o.c >> 3));   // the shores
      if (h > SEA + 4 && o.c > 150) h += pineAt(x, y, (o.c - 150) * 2, t, primary);
      return h;
    }
    case L_TUNDRA: {     // wide snowfields, the odd lonely pine
      int h = g - 5 + ((o.a - 128) >> 3) + ((o.b - 128) >> 4) + (o.d >> 5);
      if (o.c > 212) h += pineAt(x, y, (o.c - 212) * 4, t, primary);
      return h;
    }
    case L_POLE: {       // level ground for the city
      return g - 1 + ((o.a - 128) >> 4) + (o.d >> 6);
    }
  }
  return SEA;
}

// The ground under a settlement (radius R, blended over the outer `edge` cells). Returns true
// if the cell is fully flattened (somewhere to build); otherwise it has blended the natural
// height towards the flat ground and the caller leaves it as countryside. Frozen water is
// carved down to the ice so the shore is smooth.
bool settleGround(int &h, TerrainInfo &t, int flat, int d2, int R, int edge) {
  bool water = flat < SEA - 2;
  int target = water ? SEA - 3 : max(flat, SEA + 2);
  int core = R - edge, w = 256;
  if (d2 >= core * core) { w = (R * R - d2) * 256 / (R * R - core * core); w = (w * w) >> 8; }
  if (w >= 256 && !water) return true;
  h = (h * (256 - w) + target * w) >> 8;
  if (h < t.raw) t.raw = h;
  return false;
}

static inline void forceMat(TerrainInfo &t, uint8_t m) { t.flags = (t.flags & ~F_TREE) | F_FORCED; t.forced = m; t.treeH = 0; }

// Villages: lanes every 8 cells with the odd lamp; snowy cottages (most with lit windows) in big
// gardens with a pine or two. Some along the forest and tundra, two by the station.
const uint8_t VILLAGE_CHANCE[NUM_LANDS] = { 0, 70, 0, 0, 0, 50, 0 };   // out of 256 per 64-block

void applyVillageAt(int x, int y, int &h, TerrainInfo &t, int cx, int cy, int R, int flat, int salt) {
  int dx = x - cx, dy = y - cy, d2 = dx * dx + dy * dy;
  if (d2 >= R * R) return;
  if (!settleGround(h, t, flat, d2, R, 6)) return;
  h = max(flat, SEA + 2);
  t.raw = h;
  int lx = dx + 64, ly = dy + 64;
  if ((lx & 7) == 0 || (ly & 7) == 0) { forceMat(t, ((lx * 3 + ly * 5) % 23 == 0) ? M_LAMP : M_ROAD); return; }
  int ix = (lx & 7) - 1, iy = (ly & 7) - 1;              // 0..6 inside the square
  uint32_t sq = hash32((lx >> 3) * 7 + salt * 131, (ly >> 3) * 11 + salt * 71);
  forceMat(t, M_SNOW);
  for (int k = 0; k < 2; k++) {
    uint32_t hk = sq >> (k * 12);
    if ((hk & 1) == 0) continue;                         // half the plots are empty
    int hx = (hk >> 1) % 5, hy = (hk >> 4) % 5;          // a 2x2 cottage at (hx..hx+1, hy..hy+1)
    if (ix >= hx && ix <= hx + 1 && iy >= hy && iy <= hy + 1) {
      h += 4 + ((hk >> 7) & 1);
      t.forced = ((hk >> 8) % 4) == 0 ? M_ROOF : M_ROOF_LIT;   // most have lit windows
      return;
    }
  }
  if ((hash32(x, y) % 15) == 0) { h += 5; t.forced = M_PINE; }   // garden pines
}

bool villageParams(int gx, int gy, int &cx, int &cy, int &R, int &flat) {
  static int lx = INT32_MIN, ly, lcx, lcy, lR, lflat; static bool lok; static uint32_t lseed;
  if (gx != lx || gy != ly || lseed != worldSeed) {
    lx = gx; ly = gy; lseed = worldSeed;
    uint32_t r = hash32(gx * 31 + 7, gy * 17 + 3);
    lcx = (gx << 6) + 29 + ((r >> 19) & 3);
    lcy = (gy << 6) + 29 + ((r >> 22) & 3);
    lR = 10 + ((r >> 16) & 7);
    int a, b, w;
    landAt(lcx - JX0, a, b, w);
    int s = railColumn(lcx);
    int dyc = lcy - (rcY[s] >> 8);
    lok = (int)(r & 255) < VILLAGE_CHANCE[a] && b < 0 && abs(dyc) > lR + 8;   // not astride the line
    lflat = 0;
    if (lok) {                                           // level ground: the landscape's broadest shape
      Octaves o = { bigField(lcx, lcy, 6, 0, 2), 128, 128, 128, 128 };
      ColInfo c = { (int)(lcx - JX0), rcG[s] >> 4, dyc, rcSide[s], rcSkid[s], rcCreekY[s], rcCreekW[s] };
      TerrainInfo t = {};
      lflat = landHeight(a, lcx, lcy, o, t, false, c);
    }
  }
  cx = lcx; cy = lcy; R = lR; flat = lflat;
  return lok;
}

// The North Pole city: one big city at the end of the line, sized to the train. 24-cell blocks
// with 2-cell streets; the line comes in down a boulevard (an open corridor between the
// buildings) to the station, and the great tree stands in the square at the centre. Each block
// holds one, two or four lots, each lot one building with its own height, walls (stone, brick,
// timber, iron) and shape (box, setback, tower on a podium, the odd clock-tower spire); nearly
// every window is lit.
const int CITY_BLOCK = 24, CITY_STREET = 2, AVENUE_HALF = 1, BOULEVARD_HALF = 9;

bool applyCity(int x, int y, int &h, TerrainInfo &t, int g) {
  int cx = JX0 + CITY_CX, cy = JY0, R = CITY_RADIUS;
  int dx = x - cx, dy = y - cy;
  if (abs(dx) > R + 24 || abs(dy) > R + 24) return false;
  int d2 = dx * dx + dy * dy;
  if (d2 >= R * R) {                                     // the cross avenue carries on as a lane
    if (dx == 0 && h > SEA) forceMat(t, M_ROAD);
    return d2 < (R + 24) * (R + 24);
  }
  int flat = g - 1;
  if (!settleGround(h, t, flat, d2, R, 14)) {            // outskirts
    if (dx == 0 && h > SEA) forceMat(t, M_ROAD);
    return true;
  }
  h = max(flat, SEA + 2);
  t.flags = (t.flags & ~F_TREE) | F_FORCED;
  t.raw = h;
  t.treeH = 0;
  // the great tree in the square at the centre, ringed by red and green lamps
  if (d2 < 20 * 20) {
    if (d2 < 9 * 9) {
      int d16 = (int)(sqrtf((float)d2) * 16);
      h += 3 + (144 - d16) * 72 / 144 + (((d16 + 6) & 31) < 10 ? 2 : 0);   // tiers of branches
      t.forced = M_XMAS;
    } else {
      t.forced = M_PLAZA;
      if (abs(d2 - 289) < 18 && ((dx + dy) & 3) == 0) t.forced = ((dx ^ dy) & 4) ? M_LAMP_RED : M_LAMP_GREEN;
    }
    return true;
  }
  int ad = min(abs(dx), abs(dy));
  // station platforms either side of the line, before the buffer stop
  int pr = x - JX0;
  if (abs(dy) >= 2 && abs(dy) <= 4 && pr >= R_STOP - 60 && pr <= R_STOP + 3) {
    h += 3;
    t.forced = (abs(dy) == 4 && (pr & 7) == 0) ? ((pr & 8) ? M_LAMP_RED : M_LAMP_GREEN) : M_PLATFORM;
    return true;
  }
  int lx = dx + 7 * CITY_BLOCK, ly = dy + 7 * CITY_BLOCK;   // a whole number of blocks: avenues on block lines
  int bx = lx % CITY_BLOCK, by = ly % CITY_BLOCK;
  if (ad <= AVENUE_HALF) {                               // avenues, festive lamps along the kerbs
    bool kerb = abs(dx) == AVENUE_HALF || abs(dy) == AVENUE_HALF;
    t.forced = (kerb && ((dx + dy) % 5 == 0)) ? (((dx + dy) / 5) % 3 == 0 ? M_LAMP : (((dx + dy) / 5) & 1 ? M_LAMP_RED : M_LAMP_GREEN)) : M_ROAD;
    return true;
  }
  if (bx < CITY_STREET || by < CITY_STREET) {            // street
    bool kerb = bx == 0 || bx == CITY_STREET - 1 || by == 0 || by == CITY_STREET - 1;
    t.forced = (kerb && ((lx + ly) % 6 == 0)) ? M_LAMP : M_ROAD;
    return true;
  }
  if (ad <= BOULEVARD_HALF) {                            // the boulevard: paving, snow, a row of pines
    t.forced = ad <= AVENUE_HALF + 2 ? M_PLAZA : M_SNOW;
    if (ad == AVENUE_HALF + 4 && ((dx + dy) & 3) == 0) { h += 6; t.forced = M_PINE; }
    return true;
  }
  int sgx = 3, sgy = 5;
  int ix = bx - CITY_STREET, iy = by - CITY_STREET, n = CITY_BLOCK - CITY_STREET;   // 0..20 inside the block
  uint32_t b = hash32(lx / CITY_BLOCK + sgx * 101, ly / CITY_BLOCK + sgy * 37);
  int q = d2 * 256 / (R * R);                            // 0 at the centre .. 256 at the edge
  t.forced = M_PLAZA;
  if (((b >> 12) & 15) < (q < 100 ? 1 : 2)) {            // a little park
    t.forced = M_SNOW;
    if ((hash32(x, y) & 7) == 0) { h += 6; t.forced = M_PINE; }
    return true;
  }
  int split = (b >> 4) & 3;
  if (q < 100 && split == 0) split = 3;
  int lot0x = 0, lot1x = n, lot0y = 0, lot1y = n, part = 0, mid = n / 2;
  if (split & 1) { if (ix < mid) lot1x = mid; else { lot0x = mid; part |= 1; } }
  if (split & 2) { if (iy < mid) lot1y = mid; else { lot0y = mid; part |= 2; } }
  uint32_t bt = hash32(b & 0xFFFF, (b >> 16) + part * 977);
  if (((bt >> 20) & 15) < 2) {                           // an empty lot: a snowy square
    t.forced = M_SNOW;
    if ((hash32(x, y) & 7) == 0) { h += 6; t.forced = M_PINE; }
    return true;
  }
  int fx0 = lot0x + 2 + (bt & 3) % 3, fx1 = lot1x - 3 - ((bt >> 2) & 3) % 3;
  int fy0 = lot0y + 2 + ((bt >> 4) & 3) % 3, fy1 = lot1y - 3 - ((bt >> 6) & 3) % 3;
  if (fx1 - fx0 < 3) { fx0 = (lot0x + lot1x) / 2 - 2; fx1 = fx0 + 3; }
  if (fy1 - fy0 < 3) { fy0 = (lot0y + lot1y) / 2 - 2; fy1 = fy0 + 3; }
  if (ix < fx0 || ix > fx1 || iy < fy0 || iy > fy1) {
    if (((bt >> 25) & 3) == 0) t.forced = M_SNOW;
    return true;
  }
  int inset = min(min(ix - fx0, fx1 - ix), min(iy - fy0, fy1 - iy));
  inset = min(inset, ad - BOULEVARD_HALF - 1);
  int small = min(fx1 - fx0, fy1 - fy0) + 1;
  int r8 = (bt >> 8) & 255, rr = ((r8 * r8 >> 8) + r8) >> 1;
  int lo, hi;
  if (q < 100)      { lo = 24; hi = 60 + (100 - q) / 2; }  // downtown: up to ~110
  else if (q < 180) { lo = 16; hi = 45; }
  else              { lo = 10; hi = 20; }
  int tall = lo + ((hi - lo) * rr >> 8);
  int kind = (bt >> 16) & 3;
  bool lit = ((bt >> 26) & 7) != 0;
  uint8_t wall = M_STONE + kind * 2 + lit;
  uint8_t roof = q >= 180 && kind == 2 ? (lit ? M_ROOF_LIT : M_ROOF) : M_ROOFTOP;
  int shape = (bt >> 28) & 3;
  int coreIn = 0, baseH = tall;
  if (shape == 2 && small >= 5 && tall >= 30) { coreIn = max(1, small / 4); baseH = tall * 3 / 5; }
  if (shape == 3 && small >= 7 && tall >= 30) { coreIn = small / 3; baseH = max(10, tall / 4); }
  bool spire = tall > 60 && ((bt >> 30) & 1) && ix == (fx0 + fx1) / 2 && iy == (fy0 + fy1) / 2;
  if (coreIn && inset >= coreIn) {
    h += tall;
    t.forced = inset == coreIn ? wall : roof;
    if (spire) { h += 16; t.forced = M_SPIRE; }
    return true;
  }
  h += baseH;
  t.forced = inset == 0 ? wall : roof;
  if (!coreIn && spire) { h += 16; t.forced = M_SPIRE; }
  return true;
}

// The station: a platform on the left of the line and a little station house with lit windows,
// with the village behind
void applyStation(int x, int y, int &h, TerrainInfo &t, int r, int dyc, int g) {
  if (r < R_START - 50 || r > R_START + 46) return;
  if (dyc >= 2 && dyc <= 4) { h = g + 3; t.raw = h; forceMat(t, (dyc == 4 && (r & 7) == 0) ? M_LAMP : M_PLATFORM); return; }
  if (dyc >= 6 && dyc <= 11 && r >= R_START - 12 && r <= R_START + 6) { h = g + 11; t.raw = h; forceMat(t, (dyc == 6 || r == R_START + 6) ? M_ROOF_LIT : M_ROOFTOP); }
}

void applyTown(int x, int y, int &h, TerrainInfo &t, const ColInfo &c) {
  if (c.r > R_CITY - 200 && applyCity(x, y, h, t, c.g)) return;
  if (c.r < R_START + 200) {
    applyStation(x, y, h, t, c.r, c.dyc, c.g);
    applyVillageAt(x, y, h, t, JX0 + 150, JY0 + 38, 24, 50, 1);
    applyVillageAt(x, y, h, t, JX0 + 10, JY0 - 32, 18, 49, 2);
    return;
  }
  int vx, vy, vR, flat;
  if (villageParams(x >> 6, y >> 6, vx, vy, vR, flat)) applyVillageAt(x, y, h, t, vx, vy, vR, flat, (x >> 6) * 7 + (y >> 6));
}

// The track bed: 3 cells of ballast at the rail height, with the ground eased towards it over
// the next few cells (cuttings and embankments; steeper in the mountains) and low banks of
// ploughed snow either side. Where the ground falls far below the line (a frozen creek), the
// line crosses on a trestle instead of an embankment, and the ground underneath is left alone.
void applyTrack(int x, int y, int &h, TerrainInfo &t, int s) {
  uint8_t fl = rcFlag[s];
  if (!(fl & RF_BED)) return;
  int32_t off = (y << 8) + 128 - rcY[s];                 // 8.8 cells from the centre line
  int d = (int)(((int64_t)abs(off) * rcCos[s]) >> 8);    // straight across the line
  const int BED = 384;                                   // 1.5 cells
  int Wd = (t.land == L_PEAKS || t.land == L_GORGE) ? 7 : 11;
  if (d >= BED + (Wd << 8)) return;
  int g = rcG[s] >> 4;
  bool trestle = fl & RF_TRESTLE;
  if (d < BED) {
    if (trestle && h < g - 4) { if (h - t.treeH > g - 8) h = g - 8; return; }   // under the deck
    h = g; t.raw = h;
    forceMat(t, M_TRACK);
    if (x - JX0 >= R_STOP + 4) { h = g + 4; t.raw = h; t.forced = M_LAMP_RED; }   // the buffer stop
    return;
  }
  if (t.flags & F_FORCED) return;                        // platforms, houses: leave them be
  if (trestle && h < g) return;                          // no embankment under a trestle
  if (t.flags & F_TREE && d < BED + 1408) { h -= t.treeH; t.flags &= ~F_TREE; t.treeH = 0; }   // the right of way
  int k = smooth256(clampi((d - BED) * 256 / (Wd << 8), 0, 256));
  int nh = g + (((h - g) * k) >> 8);
  if (d < BED + 420) nh += 2;                            // ploughed snow banks
  h = nh;
  if (h >= SEA && t.raw < SEA) t.raw = h;                // an embankment across a frozen pond
}

// Height (0..250) of world cell (x, y), ice already levelled to SEA. Fills info if given.
int terrain(int x, int y, TerrainInfo *info) {
  int s = railColumn(x);
  ColInfo c;
  c.r = x - JX0;
  c.g = rcG[s] >> 4;
  c.dyc = y - ((rcY[s] + 128) >> 8);
  c.side = rcSide[s];
  c.skid88 = rcSkid[s];
  c.creekY = rcCreekY[s];
  c.creekW = rcCreekW[s];
  Octaves o;
  octavesAt(x, y, o);
  // landscape borders wobble a little away from the line
  int rr = c.r + (((bigField(x, y, 8, 5, 1) - 128) * min(abs(c.dyc), 64)) >> 8);
  int la, lb, w;
  landAt(rr, la, lb, w);
  TerrainInfo t = { (uint8_t)la, 0, 0, 0, 0, (uint8_t)o.c };
  int h = landHeight(la, x, y, o, t, true, c);
  if (lb >= 0 && w > 0) {                              // blend with the neighbouring landscape (its
    TerrainInfo t2 = t;                                  // trees count as trees too, so the line can
    t2.flags = 0; t2.treeH = 0;                          // clear them)
    h = (h * (256 - w) + landHeight(lb, x, y, o, t2, true, c) * w) >> 8;
    int th = ((t.flags & F_TREE ? t.treeH : 0) * (256 - w) + (t2.flags & F_TREE ? t2.treeH : 0) * w) >> 8;
    if ((t2.flags & F_TREE) && !(t.flags & F_TREE)) { t.flags |= F_TREE; t.forced = t2.forced; }
    t.treeH = th;
  }
  if ((o.d + (o.e >> 1)) > 200) t.flags |= F_DRIFT;
  t.raw = h;
  applyTown(x, y, h, t, c);
  applyTrack(x, y, h, t, s);
  // cracks in the ice along where the loco slides (they only show once it has gone over them)
  if ((rcFlag[s] & RF_LAKE) && t.raw < SEA && !(t.flags & F_FORCED)) {
    int sk = abs((y << 8) + 128 - c.skid88) >> 8;
    if (sk < 8 && (ridge(field(x, y, 2, 6)) > 226 + sk * 3 || ridge(field(x, y, 3, 7)) > 238 + sk * 2)) {
      t.flags |= F_FORCED; t.forced = M_CRACK;
    }
  }
  h = clampi(h, 0, 250);
  if (!(t.flags & F_FORCED) && t.raw >= SEA) t.raw = h;
  if (h < SEA) h = SEA;
  if (info) *info = t;
  return h;
}

uint8_t materialFor(int h, int slope, const TerrainInfo &t) {
  if (t.raw < SEA) return ((t.flags & F_FORCED) && t.forced == M_CRACK) ? M_CRACK : M_ICE;
  if (t.flags & (F_FORCED | F_TREE)) return t.forced;
  switch (t.land) {
    case L_PEAKS: if (slope > 6 || (slope > 4 && h > 150)) return M_ROCK; break;
    case L_GORGE: if (slope > 5) return M_GLACIER; break;
    case L_LAKE:  if (slope > 5) return M_ROCK; break;
    default:      if (slope > 8) return M_ROCK; break;
  }
  return (t.flags & F_DRIFT) ? M_DRIFT : M_SNOW;
}

// ---------- streaming map ----------
// A 256x256 ring buffer: world cell (x, y) lives at [y & 255][x & 255]. The window
// [mapOX, mapOX+256) x [mapOY, mapOY+256) follows a point ahead of the train; as it moves,
// the rows/columns falling off the back are regenerated as new ground in front.
uint8_t hmap[MAP_N * MAP_N];     // height
uint8_t cmap[MAP_N * MAP_N];     // colour index (material << 3 | light)
int mapOX, mapOY;

// Light comes from the north-west, so each cell needs the height of (x-1, y-1). When that cell
// is already in the map (growing towards +x or +y) it's read back instead of recomputed.
void genCell(int x, int y, bool nbInMap) {
  TerrainInfo t;
  int h = terrain(x, y, &t);
  int hn = nbInMap ? hmap[(((y - 1) & 255) << 8) | ((x - 1) & 255)] : terrain(x - 1, y - 1, nullptr);
  int light = t.raw < SEA ? 3 + (t.sheen >> 6) : clampi(4 + (h - hn) * 3 / 4, 0, 7);   // ice: a slow sheen
  int idx = ((y & 255) << 8) | (x & 255);
  hmap[idx] = h;
  cmap[idx] = (materialFor(h, abs(h - hn), t) << 3) | light;
}
void genRow(int y, bool grow) { for (int x = mapOX; x < mapOX + MAP_N; x++) genCell(x, y, grow && x > mapOX); }
void genCol(int x, bool grow) { for (int y = mapOY; y < mapOY + MAP_N; y++) genCell(x, y, grow && y > mapOY); }

// Move the window towards (targetOX, targetOY), a few lines per call
void streamMap(int targetOX, int targetOY, int maxLines) {
  int n = 0;
  while (mapOX < targetOX && n < maxLines) { genCol(mapOX + MAP_N, true); mapOX++; n++; }
  while (mapOX > targetOX && n < maxLines) { genCol(mapOX - 1, false); mapOX--; n++; }
  while (mapOY < targetOY && n < maxLines) { genRow(mapOY + MAP_N, true); mapOY++; n++; }
  while (mapOY > targetOY && n < maxLines) { genRow(mapOY - 1, false); mapOY--; n++; }
}

static inline int groundAt(int32_t x88, int32_t y88) {
  return hmap[(((y88 >> 8) & 255) << 8) | ((x88 >> 8) & 255)];
}
static inline bool inMap(int x, int y) { return x >= mapOX && x < mapOX + MAP_N && y >= mapOY && y < mapOY + MAP_N; }

// ---------- moonlight ----------
// It's always night. Each landscape has its own colour grade (haze, sky, moonlight on the
// snow, clouds, how many stars, the northern lights, how hard it snows) and the grade eases from
// one to the next as the train goes. The fog palette is rebuilt one level per frame to follow.
const Grade GRADES[NUM_LANDS] = {
  //  haze           sky           moonlight        clouds        stars aurora snow clouds
  { { 30, 36, 66 }, { 5, 7, 24 },  { 172, 182, 214 }, { 46, 52, 78 }, 150,   0, 150, 150 },   // town
  { { 24, 32, 60 }, { 4, 7, 22 },  { 162, 174, 210 }, { 44, 50, 74 }, 110,   0, 230, 190 },   // forest
  { { 30, 38, 72 }, { 5, 8, 28 },  { 170, 180, 218 }, { 50, 56, 82 }, 180,   0, 110, 150 },   // peaks
  { { 28, 44, 78 }, { 4, 8, 26 },  { 150, 172, 218 }, { 50, 56, 82 }, 230,  30,  30,  40 },   // gorge
  { { 22, 42, 66 }, { 3, 8, 22 },  { 150, 174, 214 }, { 40, 50, 70 }, 255, 120,   0,  20 },   // lake
  { { 16, 46, 54 }, { 3, 10, 20 }, { 150, 176, 196 }, { 36, 48, 60 }, 230, 255,  30,   0 },   // tundra
  { { 60, 46, 44 }, { 9, 8, 24 },  { 172, 170, 202 }, { 60, 52, 62 }, 140,  40, 110,  90 },   // pole
};
float gradeNow[16];
void gradeBytes(const Grade &g, uint8_t *out) {
  for (int c = 0; c < 3; c++) { out[c] = g.haze[c]; out[3 + c] = g.sky[c]; out[6 + c] = g.ground[c]; out[9 + c] = g.cloud[c]; }
  out[12] = g.stars; out[13] = g.aurora; out[14] = g.snow; out[15] = g.clouds;
}
DayLight dl;
int fogLevelNext = 0;
const int SKY_STEPS = 256;      // sky gradient, in quarter rows above the horizon (64 rows)
const float SKY_GRAD_ROWS = 40; // rows over which the sky goes from the horizon colour to overhead
uint8_t skyGrad[SKY_STEPS][3];  // sky colour (8-bit RGB) by quarter rows above the horizon
int trainShade = 256;           // moonlight on the train
float moonPhase = 0.45f;        // 0 new .. 0.5 full .. 1
const float MOON_AZ = 0.5f;     // the moon hangs ahead and to the left of the line
float locoR = R_START;          // (the train's position along the journey, see the train)

void updateLight(bool snap) {
  int a, b, w;
  landAt((int)locoR, a, b, w);
  uint8_t ga[16], gb[16];
  gradeBytes(GRADES[a], ga);
  gradeBytes(GRADES[b >= 0 ? b : a], gb);
  for (int k = 0; k < 16; k++) {
    float want = ga[k] + (gb[k] - ga[k]) * w / 256.0f;
    gradeNow[k] = snap ? want : gradeNow[k] + (want - gradeNow[k]) * 0.02f;
  }
  for (int c = 0; c < 3; c++) {
    dl.skyH[c] = (int)gradeNow[c];
    dl.skyZ[c] = (int)gradeNow[3 + c];
    dl.ground[c] = (int)gradeNow[6 + c];
    dl.cloud[c] = (int)gradeNow[9 + c];
  }
  dl.stars = (int)gradeNow[12];
  dl.aurora = (int)gradeNow[13];
  dl.snow = (int)gradeNow[14];
  dl.clouds = (int)gradeNow[15];
  dl.glow = 256; dl.day = 0; dl.warm = 0;
  static uint16_t skyT[SKY_STEPS];
  if (!skyT[SKY_STEPS - 1])
    for (int k = 0; k < SKY_STEPS; k++) skyT[k] = (uint16_t)(256 * smoothstepf(0, SKY_GRAD_ROWS, k / 4.0f));
  for (int k = 0; k < SKY_STEPS; k++)
    for (int c = 0; c < 3; c++) skyGrad[k][c] = lerpi(dl.skyH[c], dl.skyZ[c], skyT[k]);
  trainShade = min(256, dl.ground[1] + 70);
}

// One fog level of the palette: lit ground colour faded towards the haze colour, plus lights,
// which fade more slowly with distance so far-off towns twinkle.
uint8_t litNow[256][3];   // matLit x the current moonlight (refreshed once per palette cycle)

void buildFogLevel(int f) {
  if (f == 0)
    for (int i = 0; i < 256; i++)
      for (int c = 0; c < 3; c++) litNow[i][c] = (matLit[i][c] * dl.ground[c]) >> 8;
  int glowF = f == 0 ? 0 : (dl.glow * (4 + f)) / 19;
  // how much of the ground colour survives at this distance (0..65535): eased, so the middle
  // distance stays clear and only the far edge goes fully into the haze
  int kf = 65535 - (15 - f) * (15 - f) * 291, kh = 65535 - kf;
  int hr = dl.skyH[0] * kh, hg = dl.skyH[1] * kh, hb = dl.skyH[2] * kh;
  uint16_t *out = fogPal[f];
  for (int i = 0; i < 256; i++) {
    int r = (litNow[i][0] * kf + hr) >> 16;
    int g = (litNow[i][1] * kf + hg) >> 16;
    int b = (litNow[i][2] * kf + hb) >> 16;
    int m = i >> 3;
    if (m < NUM_MATERIALS && MAT_GLOW[m][0] && glowF) {
      r += (MAT_GLOW[m][0] * glowF) >> 8;
      g += (MAT_GLOW[m][1] * glowF) >> 8;
      b += (MAT_GLOW[m][2] * glowF) >> 8;
    }
    out[i] = rgb(r, g, b);
  }
}

// Colour of a 3D object part (trestle timbers, rails): moonlit, faded by distance like the ground
float viewDist = ZFAR;           // how far the camera can see this frame (see safeView)
uint16_t worldCol(int r, int g, int b, float z) {
  r = (r * dl.ground[0]) >> 8; g = (g * dl.ground[1]) >> 8; b = (b * dl.ground[2]) >> 8;
  int f = (int)(256 * clampf((1 - z / viewDist) / (1 - FOG_START), 0, 1));
  return rgb(lerpi(dl.skyH[0], r, f), lerpi(dl.skyH[1], g, f), lerpi(dl.skyH[2], b, f));
}

// ---------- train models ----------
// Each car is a list of 3D points (forward, right, up, in cells; up 0 = top of the rail) and a
// list of primitives. A 2-8-4-ish steam loco, black with brass trim and snow packed on its
// cowcatcher, its tender, three black coaches with warm lit windows, and an observation car with a
// red lantern on the back.
const float LOCO_V[][3] = {
  // boiler: a six-sided barrel, ring 0-5 at the cab, ring 6-11 at the smokebox front
  { -1.3f,  0.0f,  2.17f }, { -1.3f,  0.54f, 1.86f }, { -1.3f,  0.54f, 1.24f },
  { -1.3f,  0.0f,  0.93f }, { -1.3f, -0.54f, 1.24f }, { -1.3f, -0.54f, 1.86f },
  {  2.55f, 0.0f,  2.17f }, {  2.55f, 0.54f, 1.86f }, {  2.55f, 0.54f, 1.24f },
  {  2.55f, 0.0f,  0.93f }, {  2.55f,-0.54f, 1.24f }, {  2.55f,-0.54f, 1.86f },
  // cab: front face 12-15, back face 16-19, roof 20-23
  { -1.3f, -0.85f, 0.85f }, { -1.3f,  0.85f, 0.85f }, { -1.3f,  0.85f, 2.75f }, { -1.3f, -0.85f, 2.75f },
  { -3.4f, -0.85f, 0.85f }, { -3.4f,  0.85f, 0.85f }, { -3.4f,  0.85f, 2.75f }, { -3.4f, -0.85f, 2.75f },
  { -1.15f,-0.95f, 2.95f }, { -1.15f, 0.95f, 2.95f }, { -3.55f, 0.95f, 2.95f }, { -3.55f,-0.95f, 2.95f },
  // cab windows, lit by the firebox: left 24-27, right 28-31
  { -1.7f, -0.87f, 1.85f }, { -2.35f,-0.87f, 1.85f }, { -2.35f,-0.87f, 2.4f  }, { -1.7f, -0.87f, 2.4f  },
  { -1.7f,  0.87f, 1.85f }, { -2.35f, 0.87f, 1.85f }, { -2.35f, 0.87f, 2.4f  }, { -1.7f,  0.87f, 2.4f  },
  // running boards: top edges 32-35, bottom edges 36-39
  {  2.9f, -0.82f, 0.85f }, { -1.3f, -0.82f, 0.85f }, {  2.9f,  0.82f, 0.85f }, { -1.3f,  0.82f, 0.85f },
  {  2.9f, -0.82f, 0.6f  }, { -1.3f, -0.82f, 0.6f  }, {  2.9f,  0.82f, 0.6f  }, { -1.3f,  0.82f, 0.6f  },
  // smokestack: base 40-43, flared top 44-47
  {  2.27f,-0.22f, 2.05f }, {  2.27f, 0.22f, 2.05f }, {  1.83f, 0.22f, 2.05f }, {  1.83f,-0.22f, 2.05f },
  {  2.35f,-0.3f,  3.25f }, {  2.35f, 0.3f,  3.25f }, {  1.75f, 0.3f,  3.25f }, {  1.75f,-0.3f,  3.25f },
  // steam dome: base 48-51, top 52-55
  {  0.9f, -0.3f,  2.1f  }, {  0.9f,  0.3f,  2.1f  }, {  0.3f,  0.3f,  2.1f  }, {  0.3f, -0.3f,  2.1f  },
  {  0.8f, -0.2f,  2.55f }, {  0.8f,  0.2f,  2.55f }, {  0.4f,  0.2f,  2.55f }, {  0.4f, -0.2f,  2.55f },
  {  2.62f, 0.0f,  2.45f },                                                             // 56 headlamp
  // pilot (cowcatcher) 57-61
  {  2.9f, -0.8f,  0.75f }, {  2.9f,  0.8f,  0.75f }, {  3.85f, 0.0f,  0.12f }, {  2.9f, -0.8f,  0.08f }, { 2.9f, 0.8f, 0.08f },
  // driving wheel hubs: left 62-64, right 65-67; pony truck 68-69
  { -0.85f,-0.8f,  0.55f }, {  0.35f,-0.8f,  0.55f }, {  1.55f,-0.8f,  0.55f },
  { -0.85f, 0.8f,  0.55f }, {  0.35f, 0.8f,  0.55f }, {  1.55f, 0.8f,  0.55f },
  {  2.5f, -0.75f, 0.32f }, {  2.5f,  0.75f, 0.32f },
  // cylinders: left 70-73, right 74-77
  {  2.85f,-1.0f,  0.95f }, {  2.1f, -1.0f,  0.95f }, {  2.1f, -1.0f,  0.45f }, {  2.85f,-1.0f,  0.45f },
  {  2.85f, 1.0f,  0.95f }, {  2.1f,  1.0f,  0.95f }, {  2.1f,  1.0f,  0.45f }, {  2.85f, 1.0f,  0.45f },
  {  1.25f, 0.0f,  2.45f }, {  2.57f, 0.0f,  1.55f },                                 // 78 bell, 79 number plate
  { -0.1f, -0.55f, 1.87f }, { -0.1f,  0.0f,  2.19f }, { -0.1f,  0.55f, 1.87f },        // 80-82 boiler band
  {  1.6f, -0.55f, 1.87f }, {  1.6f,  0.0f,  2.19f }, {  1.6f,  0.55f, 1.87f },        // 83-85 boiler band
  { -1.2f, -0.6f,  1.6f  }, {  2.4f, -0.6f,  1.6f  }, { -1.2f,  0.6f,  1.6f  }, {  2.4f,  0.6f,  1.6f  },   // 86-89 handrails
};
const uint8_t LOCO_C[][3] = {     // black all over, the top of the boiler catching the moon
  { 30, 32, 38 }, { 96, 102, 118 }, { 36, 37, 42 }, { 30, 32, 38 }, { 50, 52, 60 }, { 44, 45, 50 },
  { 176, 178, 188 }, { 255, 150, 60 }, { 255, 230, 160 }, { 22, 23, 27 }, { 222, 178, 74 }, { 222, 228, 240 },
};
const Prim LOCO_P[] = {
  {PR_WHEEL,62,0,22,0,5}, {PR_WHEEL,63,0,22,0,5}, {PR_WHEEL,64,0,22,0,5},
  {PR_WHEEL,65,0,22,0,5}, {PR_WHEEL,66,0,22,0,5}, {PR_WHEEL,67,0,22,0,5},
  {PR_WHEEL,68,0,13,0,9}, {PR_WHEEL,69,0,13,0,9},
  {PR_ROD,62,64,0,0,6}, {PR_ROD,65,67,1,0,6},
  {PR_QUAD,70,71,72,73,9}, {PR_QUAD,74,75,76,77,9},
  {PR_QUAD,32,33,37,36,2}, {PR_QUAD,34,35,39,38,2}, {PR_QUAD,32,34,38,36,2},
  {PR_TRI,57,58,59,0,11}, {PR_TRI,57,59,60,0,2}, {PR_TRI,58,61,59,0,2},   // (snow packed on the cowcatcher)
  {PR_QUAD,2,3,9,8,0}, {PR_QUAD,3,4,10,9,0}, {PR_QUAD,1,2,8,7,0}, {PR_QUAD,4,5,11,10,0},
  {PR_QUAD,0,1,7,6,1}, {PR_QUAD,5,0,6,11,1},
  {PR_TRI,6,7,8,0,9}, {PR_TRI,6,8,9,0,9}, {PR_TRI,6,9,10,0,9}, {PR_TRI,6,10,11,0,9},
  {PR_LINE,80,81,0,0,10}, {PR_LINE,81,82,0,0,10}, {PR_LINE,83,84,0,0,10}, {PR_LINE,84,85,0,0,10},
  {PR_LINE,86,87,0,0,6}, {PR_LINE,88,89,0,0,6},
  {PR_DOT,79,0,0,0,10},
  {PR_QUAD,40,41,45,44,9}, {PR_QUAD,41,42,46,45,9}, {PR_QUAD,42,43,47,46,9}, {PR_QUAD,43,40,44,47,9}, {PR_QUAD,44,45,46,47,9},
  {PR_QUAD,48,49,53,52,0}, {PR_QUAD,49,50,54,53,0}, {PR_QUAD,50,51,55,54,0}, {PR_QUAD,51,48,52,55,0}, {PR_QUAD,52,53,54,55,10},
  {PR_DOT,78,0,0,0,10},
  {PR_QUAD,12,13,14,15,3}, {PR_QUAD,16,17,18,19,3}, {PR_QUAD,12,16,19,15,3}, {PR_QUAD,13,17,18,14,3},
  {PR_QUAD,20,21,22,23,4},
  {PR_LIT,24,25,26,27,7}, {PR_LIT,28,29,30,31,7},
  {PR_GLOW,56,0,0,0,8},
};

const float TENDER_V[][3] = {
  {  2.1f, -0.85f, 0.55f }, {  2.1f,  0.85f, 0.55f }, {  2.1f,  0.85f, 1.95f }, {  2.1f, -0.85f, 1.95f },
  { -2.1f, -0.85f, 0.55f }, { -2.1f,  0.85f, 0.55f }, { -2.1f,  0.85f, 1.95f }, { -2.1f, -0.85f, 1.95f },
  {  1.5f,  0.0f,  2.35f }, { -1.0f,  0.0f,  2.3f  },                                 // 8-9 coal heap
  {  1.3f, -0.78f, 0.32f }, {  0.0f, -0.78f, 0.32f }, { -1.3f, -0.78f, 0.32f },        // 10-15 wheels
  {  1.3f,  0.78f, 0.32f }, {  0.0f,  0.78f, 0.32f }, { -1.3f,  0.78f, 0.32f },
  {  1.6f, -0.86f, 1.45f }, { -1.6f, -0.86f, 1.45f }, {  1.6f,  0.86f, 1.45f }, { -1.6f,  0.86f, 1.45f },   // 16-19 gold lines
};
const uint8_t TENDER_C[][3] = { { 32, 34, 40 }, { 26, 26, 30 }, { 210, 168, 70 }, { 44, 45, 50 }, { 28, 30, 36 } };
const Prim TENDER_P[] = {
  {PR_WHEEL,10,0,12,0,3}, {PR_WHEEL,11,0,12,0,3}, {PR_WHEEL,12,0,12,0,3},
  {PR_WHEEL,13,0,12,0,3}, {PR_WHEEL,14,0,12,0,3}, {PR_WHEEL,15,0,12,0,3},
  {PR_QUAD,0,4,7,3,0}, {PR_QUAD,1,5,6,2,0}, {PR_QUAD,0,1,2,3,4}, {PR_QUAD,4,5,6,7,4},
  {PR_TRI,3,2,8,0,1}, {PR_TRI,7,6,9,0,1}, {PR_QUAD,3,8,9,7,1}, {PR_QUAD,8,2,6,9,1},
  {PR_LINE,16,17,0,0,2}, {PR_LINE,18,19,0,0,2},
};

// coaches (the observation car uses the extra points 46-55)
const float COACH_V[][3] = {
  {  3.3f, -0.82f, 0.55f }, {  3.3f,  0.82f, 0.55f }, {  3.3f,  0.82f, 2.45f }, {  3.3f, -0.82f, 2.45f },   // 0-3 front
  { -3.3f, -0.82f, 0.55f }, { -3.3f,  0.82f, 0.55f }, { -3.3f,  0.82f, 2.45f }, { -3.3f, -0.82f, 2.45f },   // 4-7 back
  {  3.4f, -0.92f, 2.45f }, {  3.4f,  0.92f, 2.45f }, {  3.4f,  0.0f,  2.85f },                              // 8-13 roof
  { -3.4f, -0.92f, 2.45f }, { -3.4f,  0.92f, 2.45f }, { -3.4f,  0.0f,  2.85f },
  {  2.7f, -0.83f, 1.35f }, { -2.7f, -0.83f, 1.35f }, { -2.7f, -0.83f, 2.05f }, {  2.7f, -0.83f, 2.05f },   // 14-17 windows L
  {  2.7f,  0.83f, 1.35f }, { -2.7f,  0.83f, 1.35f }, { -2.7f,  0.83f, 2.05f }, {  2.7f,  0.83f, 2.05f },   // 18-21 windows R
  {  1.35f,-0.85f, 1.35f }, {  1.35f,-0.85f, 2.05f }, {  0.0f, -0.85f, 1.35f }, {  0.0f, -0.85f, 2.05f },   // 22-27 pillars L
  { -1.35f,-0.85f, 1.35f }, { -1.35f,-0.85f, 2.05f },
  {  1.35f, 0.85f, 1.35f }, {  1.35f, 0.85f, 2.05f }, {  0.0f,  0.85f, 1.35f }, {  0.0f,  0.85f, 2.05f },   // 28-33 pillars R
  { -1.35f, 0.85f, 1.35f }, { -1.35f, 0.85f, 2.05f },
  {  2.95f,-0.84f, 1.18f }, { -2.95f,-0.84f, 1.18f }, {  2.95f, 0.84f, 1.18f }, { -2.95f, 0.84f, 1.18f },   // 34-37 gold lines
  {  2.6f, -0.72f, 0.3f  }, {  2.0f, -0.72f, 0.3f  }, { -2.0f, -0.72f, 0.3f  }, { -2.6f, -0.72f, 0.3f  },   // 38-45 wheels
  {  2.6f,  0.72f, 0.3f  }, {  2.0f,  0.72f, 0.3f  }, { -2.0f,  0.72f, 0.3f  }, { -2.6f,  0.72f, 0.3f  },
  { -3.3f, -0.8f,  0.55f }, { -3.3f,  0.8f,  0.55f }, { -3.95f, 0.8f,  0.55f }, { -3.95f,-0.8f,  0.55f },   // 46-49 platform
  { -3.95f,-0.8f,  1.2f  }, { -3.95f, 0.8f,  1.2f  }, { -3.3f, -0.8f,  1.2f  }, { -3.3f,  0.8f,  1.2f  },   // 50-53 railing
  { -3.97f, 0.62f, 1.95f }, { -3.31f, 0.0f,  1.5f  },                                                        // 54 lantern, 55 lit door
};
const uint8_t COACH_C[][3] = {    // black coaches, warm windows, a thin brass line, dark roofs
  { 34, 36, 44 }, { 26, 28, 34 }, { 70, 74, 86 }, { 255, 190, 100 }, { 200, 160, 72 },
  { 40, 40, 46 }, { 18, 19, 23 }, { 255, 50, 36 }, { 170, 170, 178 },
};
#define COACH_PRIMS \
  {PR_WHEEL,38,0,11,0,5}, {PR_WHEEL,39,0,11,0,5}, {PR_WHEEL,40,0,11,0,5}, {PR_WHEEL,41,0,11,0,5}, \
  {PR_WHEEL,42,0,11,0,5}, {PR_WHEEL,43,0,11,0,5}, {PR_WHEEL,44,0,11,0,5}, {PR_WHEEL,45,0,11,0,5}, \
  {PR_QUAD,0,4,7,3,0}, {PR_QUAD,1,5,6,2,0}, {PR_QUAD,0,1,2,3,1}, {PR_QUAD,4,5,6,7,1}, \
  {PR_TRI,8,9,10,0,1}, {PR_TRI,11,12,13,0,1}, {PR_QUAD,8,10,13,11,2}, {PR_QUAD,9,10,13,12,2}, \
  {PR_LIT,14,15,16,17,3}, {PR_LIT,18,19,20,21,3}, \
  {PR_LINE,22,23,0,0,6}, {PR_LINE,24,25,0,0,6}, {PR_LINE,26,27,0,0,6}, \
  {PR_LINE,28,29,0,0,6}, {PR_LINE,30,31,0,0,6}, {PR_LINE,32,33,0,0,6}, \
  {PR_LINE,34,35,0,0,4}, {PR_LINE,36,37,0,0,4}
const Prim COACH_P[] = { COACH_PRIMS };
const Prim OBS_P[] = {
  COACH_PRIMS,
  {PR_QUAD,46,47,48,49,5}, {PR_LINE,50,51,0,0,8}, {PR_LINE,50,52,0,0,8}, {PR_LINE,51,53,0,0,8},
  {PR_LIT,55,55,55,55,3}, {PR_GLOW,54,0,0,0,7},
};

#define NPTS(a) (uint8_t)(sizeof(a) / sizeof(a[0]))
int16_t LOCO_Q[NPTS(LOCO_V)][3], TENDER_Q[NPTS(TENDER_V)][3], COACH_Q[NPTS(COACH_V)][3];
const ModelDef LOCO = { "LOCO", LOCO_V, NPTS(LOCO_V), LOCO_P, NPTS(LOCO_P), LOCO_C, 3.7f, LOCO_Q };
const ModelDef TENDER = { "TENDER", TENDER_V, NPTS(TENDER_V), TENDER_P, NPTS(TENDER_P), TENDER_C, 2.1f, TENDER_Q };
const ModelDef COACH = { "COACH", COACH_V, NPTS(COACH_V), COACH_P, NPTS(COACH_P), COACH_C, 3.3f, COACH_Q };
const ModelDef OBS = { "OBS", COACH_V, NPTS(COACH_V), OBS_P, NPTS(OBS_P), COACH_C, 3.6f, COACH_Q };
void buildModelQ(const ModelDef &m) {
  for (int v = 0; v < m.nv; v++)
    for (int k = 0; k < 3; k++) m.vq[v][k] = (int16_t)lroundf(m.verts[v][k] * 256);
}
const int NUM_CARS = 6;
const ModelDef *const TRAIN[NUM_CARS] = { &LOCO, &TENDER, &COACH, &COACH, &COACH, &OBS };
float carOffset[NUM_CARS];      // centre of each car, cells back along the path from the loco's centre
Pose carPose[NUM_CARS];

// Model attitude: roll about its own axis, then pitch, then heading (set up once per model)
Pose MP;
float mbCos = 1, mbSin = 0, mpCos = 1, mpSin = 0, mFX = 1, mFY = 0;
void modelBasis(const Pose &p) {
  MP = p;
  mbCos = cosf(p.roll); mbSin = sinf(p.roll);
  mpCos = cosf(p.pitch); mpSin = sinf(p.pitch);
  mFX = cosf(p.heading); mFY = sinf(p.heading);
}
// World position of a model point (f, r, u in cells)
void modelPoint(float f, float r, float u, int32_t &wx, int32_t &wy, float &wh) {
  float r2 = r * mbCos + u * mbSin;          // lean: right side goes down when roll > 0
  float u2 = u * mbCos - r * mbSin;
  float f3 = f * mpCos - u2 * mpSin;         // pitch: nose up when pitch > 0
  float u3 = f * mpSin + u2 * mpCos;
  wx = MP.x + (int32_t)((mFX * f3 + mFY * r2) * 256);   // right vector is (sin, -cos)
  wy = MP.y + (int32_t)((mFY * f3 - mFX * r2) * 256);
  wh = MP.h + u3 * 2;                        // 2 height units per cell
}

// ---------- the train ----------
// The loco runs along the line at locoR (cells along the journey); its speed depends on where it
// is: steady through the forest, slowing on the climb, crawling over the summit, gathering speed
// down the drop, sliding over the ice. It lays a breadcrumb every half cell, and the cars follow
// the breadcrumbs, so when the loco slides about on the ice the train snakes behind it.
enum TrainState : uint8_t { TS_WAIT, TS_RUN, TS_ARRIVED, TS_FADE };
TrainState trainState = TS_WAIT;
int stateFrames = 0;
float locoV = 0;                 // speed along the line, cells per frame
float locoHeading = 0, locoPitch = 0, locoRoll = 0, locoDrift = 0;
int32_t locoX, locoY;            // 8.8 world cells
float locoH;                     // height of the rail top under the loco
float wheelAng = 0;
float chuffAcc = 0;
int sinceChuff = 0;
uint32_t tick = 0;
uint8_t eventsDone = 0;          // whistle cues already played this journey
enum { EV_CREST = 1, EV_DROP = 2, EV_TRACK = 4, EV_CITY = 8, EV_BRAKES = 16 };
uint8_t whistleSteam = 0;        // frames of steam from the whistle still to come
enum Sfx : uint8_t { SFX_NONE, SFX_BELL, SFX_WHISTLE, SFX_TOOT, SFX_SQUEAL, SFX_HISS };
const int CRUMBS = 128;          // 64 cells of path
Crumb crumbs[CRUMBS];
int crumbHead = 0;
float crumbAcc = 0;              // distance since the last crumb
float windX = 0.02f, windY = 0.01f;

static inline int32_t wx88(float rx) { return (JX0 << 8) + (int32_t)(rx * 256); }   // journey-relative
static inline int32_t wy88(float ry) { return (JY0 << 8) + (int32_t)(ry * 256); }   // cells to world 8.8
static inline float relX(int32_t x88) { return (x88 - (JX0 << 8)) / 256.0f; }
static inline float relY(int32_t y88) { return (y88 - (JY0 << 8)) / 256.0f; }

// A point d cells back along the path the loco has taken (journey-relative cells)
void pathBehind(float d, float &x, float &y, float &h) {
  const Crumb &c0 = crumbs[crumbHead];
  if (d <= crumbAcc) {
    float t = crumbAcc > 0.001f ? d / crumbAcc : 0;
    x = lerpf(relX(locoX), relX(c0.x), t); y = lerpf(relY(locoY), relY(c0.y), t); h = lerpf(locoH, c0.h, t);
    return;
  }
  float k = (d - crumbAcc) * 2;
  int i = (int)k;
  float f = k - i;
  if (i > CRUMBS - 2) { i = CRUMBS - 2; f = 1; }
  const Crumb &a = crumbs[(crumbHead - i + CRUMBS) % CRUMBS], &b = crumbs[(crumbHead - i - 1 + CRUMBS) % CRUMBS];
  x = lerpf(relX(a.x), relX(b.x), f); y = lerpf(relY(a.y), relY(b.y), f); h = lerpf(a.h, b.h, f);
}

float locoSlope = 0;             // sideways slope of the path where the loco is
void placeLoco() {
  float y = pathAt(locoR), sl = pathAt(locoR + 0.5f) - pathAt(locoR - 0.5f);
  locoSlope = sl;
  locoX = wx88(locoR); locoY = wy88(y);
  locoH = gradeAt(locoR) + 1;
  locoHeading = atan2f(sl, 1);
  float gs = (gradeAt(locoR + 1) - gradeAt(locoR - 1)) * 0.5f;   // height units per cell of x
  locoPitch = atanf(gs * 0.5f / sqrtf(1 + sl * sl));
}

void prefillCrumbs() {
  crumbAcc = 0;
  crumbHead = CRUMBS - 1;
  float r = locoR;
  for (int i = 0; i < CRUMBS; i++) {
    crumbs[crumbHead - i] = { wx88(r), wy88(pathAt(r)), gradeAt(r) + 1 };
    float sl = pathAt(r + 0.5f) - pathAt(r - 0.5f);
    r -= 0.5f / sqrtf(1 + sl * sl);
  }
}

// Each car sits on two bogies on the path behind the loco
void placeCars() {
  carPose[0] = { locoX, locoY, locoH, locoHeading + locoDrift, locoPitch, locoRoll };
  for (int k = 1; k < NUM_CARS; k++) {
    float half = TRAIN[k]->halfLen * 0.72f, c = carOffset[k];
    float fx, fy, fh, bx, by, bh;
    pathBehind(c - half, fx, fy, fh);
    pathBehind(c + half, bx, by, bh);
    float dx = fx - bx, dy = fy - by, L = sqrtf(dx * dx + dy * dy) + 1e-4f;
    carPose[k] = { wx88((fx + bx) * 0.5f), wy88((fy + by) * 0.5f), (fh + bh) * 0.5f, atan2f(dy, dx),
                   atanf((fh - bh) * 0.5f / L), locoRoll * 0.6f };
  }
}

float targetSpeed(float r, float slopeG) {
  float t;
  if (r < R_CLIMB) t = 0.55f;
  else if (r < R_CREST - 20) t = max(0.27f, 0.58f - max(0.0f, slopeG) * 1.6f);   // labouring uphill
  else if (r < R_EDGE) t = 0.13f;                                               // the crawl over the top
  else if (r < R_CITY + 150) t = 0.78f;
  else t = 0.6f;
  return min(t, sqrtf(max(0.0f, 2 * 0.0016f * (R_STOP - r))));                // braking for the station
}

void emitPuff(float x, float y, float h, float vh, float r, uint16_t life, uint8_t kind);
void playSfx(uint8_t kind);

void updateTrain() {
  stateFrames++;
  float slopeG = (gradeAt(locoR + 1) - gradeAt(locoR - 1)) * 0.5f;
  switch (trainState) {
    case TS_WAIT:                                        // at the station: bell, whistle, away
      locoV = 0;
      if (stateFrames == 30) playSfx(SFX_BELL);
      if (stateFrames == 115) playSfx(SFX_WHISTLE);
      if (stateFrames >= 160) { trainState = TS_RUN; stateFrames = 0; Serial.println(">> all aboard"); }
      break;
    case TS_RUN:
      if (locoR >= R_EDGE && locoR < R_BOTTOM) locoV = min(1.45f, locoV + max(0.004f, -slopeG * 0.03f));   // falling
      else if (locoR >= R_BOTTOM && locoR < R_ICE_END) locoV += (0.8f - locoV) * 0.004f;                     // sliding
      else locoV += clampf(targetSpeed(locoR, slopeG) - locoV, -0.006f, 0.003f);
      if (!(eventsDone & EV_BRAKES) && locoR > R_STOP - 22 && locoV < 0.35f) { eventsDone |= EV_BRAKES; playSfx(SFX_SQUEAL); }
      if (locoR > R_STOP - 0.3f && locoV < 0.02f) {
        locoV = 0; trainState = TS_ARRIVED; stateFrames = 0;
        playSfx(SFX_HISS);
        Serial.println(">> North Pole!");
      }
      break;
    case TS_ARRIVED:
      locoV = 0;
      if (stateFrames == 120) playSfx(SFX_BELL);
      if (stateFrames > 330) { trainState = TS_FADE; stateFrames = 0; }
      break;
    case TS_FADE:
      locoV = 0;
      break;
  }
  // the score drops out for the big moments (the train's own sounds take over) and comes back after
  bool action = trainState == TS_WAIT || (trainState == TS_RUN && (locoR < R_START + 35 || locoR > R_STOP - 45))
             || (locoR > R_CREST - 70 && locoR < R_ICE_END + 30) || (trainState == TS_ARRIVED && stateFrames < 150);
  duckMusic(DUCK_FOR_ACTION && action);
  // along the path
  float px0 = relX(locoX), py0 = relY(locoY), ph0 = locoH, hd0 = locoHeading;
  locoR += locoV / sqrtf(1 + locoSlope * locoSlope);
  placeLoco();
  crumbAcc += locoV;
  while (crumbAcc >= 0.5f) {
    crumbAcc -= 0.5f;
    float t = locoV > 0 ? 1 - crumbAcc / locoV : 1;
    crumbHead = (crumbHead + 1) % CRUMBS;
    crumbs[crumbHead] = { wx88(lerpf(px0, relX(locoX), t)), wy88(lerpf(py0, relY(locoY), t)), lerpf(ph0, locoH, t) };
  }
  // on the ice the loco slews round as it slides; elsewhere it leans a little into the curves
  static float curve = 0;                               // turning, radians per cell (smoothed)
  if (locoV > 0.02f) curve += (wrapPi(locoHeading - hd0) / locoV - curve) * 0.2f;
  bool onIce = locoR > R_BOTTOM && locoR < R_ICE_END;
  locoDrift += ((onIce ? clampf(curve * 70, -0.7f, 0.7f) : 0) - locoDrift) * 0.05f;
  float rollWant = -clampf(curve * locoV * 30, -0.1f, 0.1f) + (onIce ? 0.06f * locoV * (sin8[(uint8_t)(tick * 9)] - 128) / 128.0f : 0);
  locoRoll += (rollWant - locoRoll) * 0.1f;
  wheelAng += locoV / 0.55f * (onIce ? 1.7f : 1.0f);    // on the ice the wheels spin faster than it goes
  placeCars();

  // smoke: a puff every chuff (and more of a column when working hard); a slow simmer when
  // standing; just a wisp when coasting down the drop
  chuffAcc += locoV * (onIce ? 1.7f : 1.0f);              // (spinning on the ice: chuffing fast)
  sinceChuff++;
  bool coasting = locoR >= R_EDGE && locoR < R_BOTTOM + 60;
  bool hard = locoR > R_CLIMB && locoR < R_EDGE;
  float every = coasting ? 5.0f : 0.86f;
  if ((chuffAcc >= every && sinceChuff >= 3) || (locoV < 0.05f && sinceChuff >= 14)) {
    chuffAcc = 0; sinceChuff = 0;
    modelBasis(carPose[0]);
    int32_t sx, sy; float sh;
    modelPoint(2.05f, 0, 3.35f, sx, sy, sh);
    emitPuff(relX(sx), relY(sy), sh, 0.5f + locoV * 0.5f + (hard ? 0.3f : 0), 0.6f, 60 + esp_random() % 30, 0);
    // working hard (the climb) or spinning (the ice): every beat, loud; cruising: softer, and at
    // speed only every other beat, so it sits under the music
    static uint8_t beat = 0;
    beat++;
    if (!coasting && locoV >= 0.05f && (hard || onIce || locoV < 0.45f || (beat & 1)))
      chuffSound(hard ? 235 : (onIce ? 220 : 115), false);
  }
  // steam from the cylinders while starting off and on the hard climb
  if ((trainState == TS_WAIT && stateFrames > 100) || (hard && locoV < 0.3f) || (trainState == TS_RUN && locoR < R_START + 12)) {
    if ((tick % 9) == 0) {
      modelBasis(carPose[0]);
      int32_t sx, sy; float sh;
      float side = (tick / 9) & 1 ? 1.15f : -1.15f;
      modelPoint(2.6f, side, 0.5f, sx, sy, sh);
      emitPuff(relX(sx), relY(sy), sh, 0.15f, 0.3f, 26, 1);
      chuffSound(110, true);
    }
  }
  // steam from the whistle while it blows
  if (whistleSteam) {
    whistleSteam--;
    if (tick & 1) {
      modelBasis(carPose[0]);
      int32_t sx, sy; float sh;
      modelPoint(-0.95f, 0.25f, 2.55f, sx, sy, sh);
      emitPuff(relX(sx), relY(sy), sh, 0.45f, 0.25f, 22, 1);
    }
  }
  // snow thrown up by the cowcatcher at speed; ice spray from the wheels while sliding
  if (trainState == TS_RUN && ((!onIce && locoV > 0.45f && (tick & 1)) || (onIce && locoV > 0.3f && (tick % 3) == 0))) {
    modelBasis(carPose[0]);
    int32_t sx, sy; float sh;
    float side = (tick & 2) ? 1.0f : -1.0f;
    if (onIce) modelPoint(-0.3f + (int)(esp_random() % 3) - 1, side * 1.1f, 0.2f, sx, sy, sh);
    else modelPoint(3.7f, side * 0.9f, 0.35f, sx, sy, sh);
    emitPuff(relX(sx), relY(sy), sh, 0.25f + locoV * 0.15f, 0.3f, 16, 2);
  }
  // rail joints click under the wheels (hollow on a trestle); air rushes past on the drop
  static float clickAcc = 0;
  if (trainState == TS_RUN && !onIce && locoV > 0.12f && (clickAcc += locoV) >= 11) {
    clickAcc -= 11;
    railClicks((int)(2.6f / locoV * 33), rcFlag[railColumn(locoX >> 8)] & RF_TRESTLE);
  }
  setWind(locoR > R_EDGE && locoR < R_BOTTOM + 30 ? clampi((int)((locoV - 0.35f) * 230), 0, 255) : 0);
  // whistle cues
  if (!(eventsDone & EV_CREST) && locoR > R_CREST - 8) { eventsDone |= EV_CREST; playSfx(SFX_WHISTLE); Serial.println(">> the summit"); }
  if (!(eventsDone & EV_DROP) && locoR > R_EDGE + 1) { eventsDone |= EV_DROP; Serial.println(">> over the edge"); }
  if (!(eventsDone & EV_TRACK) && locoR > R_ICE_END) { eventsDone |= EV_TRACK; playSfx(SFX_TOOT); Serial.println(">> back on the rails"); }
  if (!(eventsDone & EV_CITY) && locoR > R_CITY + 160) { eventsDone |= EV_CITY; playSfx(SFX_WHISTLE); Serial.println(">> the North Pole"); }
}

// ---------- director ----------
// The camera cuts between shots like a film: a chase camera behind the train, the view from the
// cab along the boiler, the view from the very front of the loco, a camera beside the line that
// the train rushes past, a helicopter shot from far off to the side (the climb), and the view
// back from the observation car. Some moments always get the same shot: the station (trackside),
// the crawl to the summit (cab), the drop (nose), finding the rails again (trackside) and the
// arrival (behind the train, looking at the great tree). BOOT locks the camera to cab, chase or
// nose, and back to the director.
enum ShotKind : uint8_t { SH_CHASE, SH_CAB, SH_NOSE, SH_SIDE, SH_AERIAL, SH_REAR, SH_FINALE, SH_PACE, SH_NONE = 255 };
const char *SHOT_NAME[] = { "chase", "cab", "nose", "trackside", "aerial", "rear", "finale", "pace" };
const char *VIEW_LABEL[4] = { "AUTO", "CAB", "CHASE", "NOSE" };
// shot palettes: kind, weight, shortest and longest (seconds)
const uint8_t PAL_FOREST[] = { SH_CHASE, 3, 7, 10, SH_SIDE, 3, 6, 7, SH_PACE, 3, 6, 8, SH_CAB, 1, 6, 8, SH_AERIAL, 2, 7, 9, SH_REAR, 1, 5, 7 };
const uint8_t PAL_CLIMB[] = { SH_AERIAL, 4, 8, 10, SH_SIDE, 3, 6, 7, SH_PACE, 2, 6, 8, SH_CHASE, 2, 6, 9, SH_CAB, 1, 6, 8 };
const uint8_t PAL_ICE[] = { SH_CHASE, 3, 5, 7, SH_AERIAL, 3, 6, 8, SH_PACE, 3, 5, 6, SH_NOSE, 1, 4, 5 };
const uint8_t PAL_TUNDRA[] = { SH_CHASE, 3, 7, 9, SH_PACE, 3, 6, 8, SH_CAB, 1, 6, 8, SH_AERIAL, 2, 7, 9, SH_REAR, 2, 6, 8, SH_SIDE, 2, 6, 7 };
const uint8_t PAL_CITY[] = { SH_CAB, 2, 6, 8, SH_SIDE, 3, 6, 7, SH_PACE, 2, 6, 8 };

uint8_t viewMode = START_VIEW;
Shot shot = {};
bool shotCut = true, cutThisFrame = true;
uint8_t beats = 0;               // story shots already used this journey
enum { BEAT_STATION = 1, BEAT_TRACKS = 2, BEAT_FINALE = 4, BEAT_CITYCAB = 8 };
float letterbox = 0, letterboxWant = 0;
int labelFrames = 0;
float starH = 150;               // top of the great tree (height units)

// Camera
int32_t camX, camY;              // 8.8 world cells
float camPX = 0, camPY = 0;      // the same, journey-relative (floats stay precise)
float camH, camA, camRoll;
float camFX, camFY, camRX, camRY;    // forward and right unit vectors
float shear;                     // horizon slope from camera roll (pixels per pixel)
float nearZ = 1.0f;              // nearest distance drawn (models get closer)

void updateCamera() {
  camFX = cosf(camA); camFY = sinf(camA);
  camRX = sinf(camA); camRY = -cosf(camA);
}

// The same camera in fixed point, for the many points of the train, smoke and snow (the C3 has
// no floating point unit, so per-point maths is integer): Q14 axes, Q8 pixels
const int32_t KX8 = (int32_t)(KX * 256);
int32_t cfFX, cfFY, cfRX, cfRY, cfHz8, cfShear14, cfH16;
void cameraFix() {
  cfFX = (int32_t)(camFX * 16384); cfFY = (int32_t)(camFY * 16384);
  cfRX = (int32_t)(camRX * 16384); cfRY = (int32_t)(camRY * 16384);
  cfHz8 = (int32_t)(horizonY * 256); cfShear14 = (int32_t)(shear * 16384); cfH16 = (int32_t)(camH * 16);
}
// Camera space (right, up, forward; 1/256 cell) to the screen (1/256 px)
static inline bool camToScreen(int32_t x8, int32_t y8, int32_t z8, int32_t near8, int32_t &sx8, int32_t &sy8) {
  if (z8 < near8) return false;
  sx8 = 8192 + x8 * KX8 / z8;
  sy8 = cfHz8 - y8 * KX8 / z8 + (int32_t)(((int64_t)(sx8 - 8192) * cfShear14) >> 14);
  return true;
}
// A world point (8.8 cells, 1/16 height units) to the screen (1/256 px), with its distance (8.8)
static inline bool projectI(int32_t wx, int32_t wy, int32_t h16, int32_t &sx8, int32_t &sy8, int32_t &z8) {
  int32_t rx = wx - camX, ry = wy - camY;
  if (rx > 32000 || rx < -32000 || ry > 32000 || ry < -32000) return false;
  z8 = (rx * cfFX + ry * cfFY) >> 14;
  return camToScreen((rx * cfRX + ry * cfRY) >> 14, (h16 - cfH16) * 8, z8, 256, sx8, sy8);
}

// Project a world point (8.8 cells, height units) to the screen, with camera roll and pitch
bool project(int32_t wx, int32_t wy, float h, float &sx, float &sy, float &zc) {
  float rx = (wx - camX) / 256.0f, ry = (wy - camY) / 256.0f;
  zc = rx * camFX + ry * camFY;
  if (zc < nearZ) return false;
  float xc = rx * camRX + ry * camRY;
  sx = 32 + xc * KX / zc;
  sy = horizonY + (camH - h) * KY / zc + (sx - 32) * shear;
  return true;
}

// Is the straight line from a to b (journey-relative cells, height units) clear of the ground?
bool clearView(float ax, float ay, float ah, float bx, float by, float bh) {
  static const float T[12] = { 0.02f, 0.04f, 0.07f, 0.1f, 0.15f, 0.2f, 0.3f, 0.4f, 0.5f, 0.6f, 0.75f, 0.9f };   // close to the camera too
  for (int k = 0; k < 12; k++) {
    float t = T[k];
    float x = lerpf(ax, bx, t), y = lerpf(ay, by, t);
    if (!inMap(JX0 + (int)x, JY0 + (int)y)) continue;
    if (groundAt(wx88(x), wy88(y)) > lerpf(ah, bh, t) - 1) return false;
  }
  return true;
}

// A camera beside the line rt cells along, off cells to one side, up above the ground
void placeSide(float rt, int sideWant, float off, float up) {
  int side = sideWant ? sideWant : ((esp_random() & 1) ? 1 : -1);
  for (int tries = 0; tries < 2; tries++) {
    float py = pathAt(rt) + side * off;
    int gnd = terrain(JX0 + (int)rt, JY0 + (int)floorf(py), nullptr);
    float g = gradeAt(rt);
    float h = max((float)gnd, g) + up;
    bool seen = clearView(rt, py, h, relX(locoX), relY(locoY), locoH + 3);
    if ((gnd > g + 20 || !seen) && tries == 0) { side = -side; continue; }   // a hill in the way: the other side
    shot.fx = rt; shot.fy = py; shot.fh = h + (seen ? 0 : 14); shot.side = side;
    return;
  }
}

void startShot(uint8_t kind, int len) {
  shot = {};
  shot.kind = kind; shot.len = len;
  shot.side = (esp_random() & 1) ? 1 : -1;
  shotCut = true;
  switch (kind) {
    case SH_CHASE: shot.p0 = 6 + esp_random() % 6; shot.p1 = 12 + esp_random() % 8; break;
    case SH_PACE: shot.p0 = 4.5f + (esp_random() % 5) * 0.5f; shot.p1 = 3 + esp_random() % 4; shot.p2 = -2 + (int)(esp_random() % 7); break;
    case SH_SIDE: placeSide(locoR + clampf(locoV * 80, 24, 52), 0, 6 + esp_random() % 5, 4 + esp_random() % 8); break;
    case SH_AERIAL:
      shot.p0 = 38 + esp_random() % 18; shot.p1 = 30 + esp_random() % 28; shot.p2 = 8 + esp_random() % 16;
      if (actAt(locoR) == ACT_CLIMB) shot.side = sideAt(locoR) > 0 ? 1 : -1;   // from the valley side
      for (int tries = 0; tries < 3; tries++) {                // somewhere the train can be seen from
        float lx = relX(locoX), ly = relY(locoY), fx = cosf(locoHeading), fy = sinf(locoHeading);
        float cx = lx + fy * shot.side * shot.p0 + fx * shot.p2, cy = ly - fx * shot.side * shot.p0 + fy * shot.p2;
        if (clearView(cx, cy, locoH + shot.p1, lx, ly, locoH + 2)) break;
        if (tries == 0) shot.p1 += 30; else shot.side = -shot.side;
      }
      break;
  }
  if (kind < SH_NONE) Serial.printf(">> shot: %s\n", SHOT_NAME[kind]);
}

void pickShot(const uint8_t *pal, int n) {
  int total = 0;
  for (int k = 0; k < n; k++) if (pal[4 * k] != shot.kind) total += pal[4 * k + 1];
  int r = esp_random() % max(1, total);
  for (int k = 0; k < n; k++) {
    if (pal[4 * k] == shot.kind) continue;
    if ((r -= pal[4 * k + 1]) < 0) {
      startShot(pal[4 * k], 30 * (pal[4 * k + 2] + esp_random() % (pal[4 * k + 3] - pal[4 * k + 2] + 1)));
      return;
    }
  }
  startShot(SH_CHASE, 240);
}

void director() {
  if (viewMode) {                                        // locked by the BOOT button
    uint8_t want = viewMode == 1 ? SH_CAB : viewMode == 2 ? SH_CHASE : SH_NOSE;
    if (shot.kind != want) startShot(want, 30000);
    letterboxWant = 0;
    return;
  }
  Act a = actAt(locoR);
  letterboxWant = 0;
  if (trainState == TS_ARRIVED || trainState == TS_FADE) {
    if (!(beats & BEAT_FINALE)) { beats |= BEAT_FINALE; startShot(SH_FINALE, 30000); }
    letterboxWant = 5;
    return;
  }
  if (!(beats & BEAT_STATION)) {                         // the station, from beside the line
    beats |= BEAT_STATION;
    if (trainState == TS_WAIT) { startShot(SH_SIDE, 290); placeSide(R_START + 24, -1, 6, 5); letterboxWant = 5; return; }
  }
  if (shot.kind == SH_SIDE && trainState == TS_WAIT) { letterboxWant = 5; return; }
  if (locoR > R_CREST - 70 && locoR < R_EDGE - 9) {      // the crawl to the summit, from the cab
    if (shot.kind != SH_CAB) startShot(SH_CAB, 30000);
    letterboxWant = 5;
    return;
  }
  if (locoR >= R_EDGE - 9 && locoR < R_BOTTOM + 30) {    // over the edge and down, from the very front
    if (shot.kind != SH_NOSE) startShot(SH_NOSE, 30000);
    letterboxWant = 5;
    return;
  }
  if (locoR > R_ICE_END - 85 && locoR < R_ICE_END && !(beats & BEAT_TRACKS)) {   // finding the rails
    beats |= BEAT_TRACKS;
    startShot(SH_SIDE, 210);
    placeSide(R_ICE_END + 10, 0, 8, 5);
  }
  if (shot.kind == SH_SIDE && (beats & BEAT_TRACKS) && locoR < R_ICE_END + 70 && shot.age < shot.len) { letterboxWant = 5; return; }
  if (locoR > R_STOP - 120 && !(beats & BEAT_CITYCAB)) { beats |= BEAT_CITYCAB; startShot(SH_CAB, 30000); }
  if (beats & BEAT_CITYCAB) { letterboxWant = 3; return; }
  // a scripted moment coming up in the next couple of seconds: hold this shot until it arrives
  // (rather than cutting to something new for an instant)
  float soon = locoR + locoV * 75;
  bool beatSoon = (locoR < R_CREST - 70 && soon >= R_CREST - 70) || (locoR < R_STOP - 120 && soon >= R_STOP - 120)
               || (!(beats & BEAT_TRACKS) && locoR < R_ICE_END - 85 && soon >= R_ICE_END - 85);
  if (beatSoon && shot.kind != SH_NONE && shot.len < 30000) { if (shot.age >= shot.len) shot.len = shot.age + 1; }
  else if (shot.age >= shot.len || shot.len >= 30000 || shot.kind == SH_NONE) {
    switch (a) {
      case ACT_STATION: case ACT_FOREST: pickShot(PAL_FOREST, sizeof(PAL_FOREST) / 4); break;
      case ACT_CLIMB: pickShot(PAL_CLIMB, sizeof(PAL_CLIMB) / 4); break;
      case ACT_ICE: pickShot(PAL_ICE, sizeof(PAL_ICE) / 4); break;
      case ACT_TUNDRA: pickShot(PAL_TUNDRA, sizeof(PAL_TUNDRA) / 4); break;
      default: pickShot(PAL_CITY, sizeof(PAL_CITY) / 4); break;
    }
  }
  if (a == ACT_ICE || (a == ACT_CLIMB && shot.kind == SH_AERIAL)) letterboxWant = 3;
}

void lookAt(float cx, float cy, float ch, float tx, float ty, float th, float row, float &yaw, float &hz) {
  float dx = tx - cx, dy = ty - cy, d = sqrtf(dx * dx + dy * dy) + 0.01f;
  yaw = atan2f(dy, dx);
  hz = clampf(row - (ch - th) * KY / d, -45, 60);
}

// Where this frame's shot puts the camera
void shotCamera() {
  shot.age++;
  cutThisFrame = shotCut;
  float lx = relX(locoX), ly = relY(locoY), lh = locoH;
  float hd = locoHeading, fx = cosf(hd), fy = sinf(hd), rx = fy, ry = -fx;
  float wx = camPX, wy = camPY, wh = camH, wa = camA, whz = horizonY, wroll = 0, ease = 1;
  bool rigid = false;
  switch (shot.kind) {
    case SH_CHASE: {                                     // behind the last car and up: the whole train ahead
      float bx, by, bh, mx, my, mh;
      pathBehind(carOffset[NUM_CARS - 1] + shot.p0, bx, by, bh);
      pathBehind(carOffset[2], mx, my, mh);
      wx = bx; wy = by; wh = bh + shot.p1;
      float ta, th;
      lookAt(wx, wy, wh, (mx + lx) * 0.5f, (my + ly) * 0.5f, (mh + lh) * 0.5f + 2, 30, ta, th);
      wa = shotCut ? ta : camA + wrapPi(ta - camA) * 0.15f;
      whz = shotCut ? th : horizonY + (th - horizonY) * 0.15f;
      ease = 0.3f;
      break;
    }
    case SH_PACE: {                                      // running alongside the loco
      wx = lx + rx * shot.side * shot.p0 - fx * shot.p2;
      wy = ly + ry * shot.side * shot.p0 - fy * shot.p2;
      wh = lh + shot.p1;
      float ta, th;
      lookAt(wx, wy, wh, lx + fx * 2.5f, ly + fy * 2.5f, lh + 3, 34, ta, th);
      wa = ta; whz = th; ease = 0.5f;
      break;
    }
    case SH_CAB: case SH_NOSE: {                         // riding the loco
      const Pose &p = carPose[0];
      modelBasis(p);
      int32_t cx, cy; float ch;
      if (shot.kind == SH_CAB) modelPoint(-1.85f, -0.62f, 2.7f, cx, cy, ch);   // engineer's window
      else modelPoint(4.35f, 0, 1.7f, cx, cy, ch);                         // out in front of the pilot
      wx = relX(cx); wy = relY(cy); wh = ch;
      wa = p.heading - (shot.kind == SH_CAB ? 0.07f : 0);
      whz = (shot.kind == SH_CAB ? 27 : 24) + tanf(p.pitch * (shot.kind == SH_CAB ? 0.7f : 0.6f)) * KX;
      wroll = p.roll; rigid = true;
      break;
    }
    case SH_REAR: {                                      // looking back off the observation car
      const Pose &p = carPose[NUM_CARS - 1];
      modelBasis(p);
      int32_t cx, cy; float ch;
      modelPoint(-4.3f, 0, 2.6f, cx, cy, ch);
      wx = relX(cx); wy = relY(cy); wh = ch;
      wa = p.heading + (float)PI; whz = 24 - tanf(p.pitch) * KX; wroll = -p.roll; rigid = true;
      break;
    }
    case SH_SIDE: {                                      // standing beside the line, panning
      wx = shot.fx; wy = shot.fy; wh = shot.fh;
      float ta, th;
      lookAt(wx, wy, wh, lx + fx * 1.5f, ly + fy * 1.5f, lh + 3, 37, ta, th);
      wa = shotCut ? ta : camA + wrapPi(ta - camA) * 0.3f;
      whz = shotCut ? th : horizonY + (th - horizonY) * 0.3f;
      rigid = true;
      break;
    }
    case SH_AERIAL: {                                    // far off to the side, the train sliding through
      if (shotCut) shot.fh = hd; else shot.fh += wrapPi(hd - shot.fh) * 0.02f;   // (a calm heading)
      float sfx = cosf(shot.fh), sfy = sinf(shot.fh);
      shot.p2 -= locoV * 0.3f;
      if ((shot.age & 7) == 0) {                         // a hill in the way: rise, and if that
        if (clearView(camPX, camPY, camH, lx, ly, lh + 2)) shot.p0 = fabsf(shot.p0);   // doesn't clear it
        else {                                           // soon, cut to another shot
          shot.p1 += 12;
          if (shot.p0 > 0) shot.p0 = -shot.p0;           // (p0's sign counts a blocked check)
          else if (shot.age > 24 && shot.age < shot.len - 2) shot.len = shot.age + 1;
        }
      }
      wx = lx + sfy * shot.side * fabsf(shot.p0) + sfx * shot.p2;
      wy = ly - sfx * shot.side * fabsf(shot.p0) + sfy * shot.p2;
      wh = lh + shot.p1;
      float ta, th;
      lookAt(shotCut ? wx : camPX, shotCut ? wy : camPY, shotCut ? wh : camH, lx - fx * 10, ly - fy * 10, lh + 2, 33, ta, th);
      wa = shotCut ? ta : camA + wrapPi(ta - camA) * 0.2f;
      whz = shotCut ? th : horizonY + (th - horizonY) * 0.2f;
      ease = 0.1f;
      break;
    }
    case SH_FINALE: {                                    // behind the train, the great tree ahead
      wx = lx - fx * 15 + rx * 7; wy = ly - fy * 15 + ry * 7; wh = lh + 15;
      float ta, th;
      lookAt(camPX, camPY, camH, CITY_CX, 0, starH - 40, 30, ta, th);
      wa = shotCut ? ta : camA + wrapPi(ta - camA) * 0.05f;
      whz = shotCut ? th : horizonY + (th - horizonY) * 0.05f;
      ease = 0.04f;
      break;
    }
  }
  if (shotCut || rigid) { camPX = wx; camPY = wy; camH = wh; }
  else { camPX += (wx - camPX) * ease; camPY += (wy - camPY) * ease; camH += (wh - camH) * ease; }
  camA = wa; horizonY = whz; camRoll = wroll;
  camX = wx88(camPX); camY = wy88(camPY);
  if (shot.kind != SH_CAB && shot.kind != SH_NOSE && shot.kind != SH_REAR) {   // stay above the ground
    static float floorF = 0;                             // (rises quickly, settles slowly: no bobbing over pines)
    int gnd = groundAt(camX, camY);
    if (shotCut) floorF = gnd; else floorF += (gnd - floorF) * (gnd > floorF ? 0.25f : 0.04f);
    float minH = floorF + 5;
    if (camH < minH) camH = shotCut ? minH : camH + (minH - camH) * 0.3f;
  }
  // shake: riding the loco, hard on the drop and the ice
  if (rigid && shot.kind != SH_SIDE && locoV > 0.05f) {
    float k = locoV * (locoR > R_EDGE && locoR < R_ICE_END ? 1.1f : 0.25f);
    camH += k * 0.7f * (sin8[(uint8_t)(tick * 23)] - 128) / 128.0f;
    camRoll += k * 0.02f * (sin8[(uint8_t)(tick * 17 + 64)] - 128) / 128.0f;
  }
  updateCamera();
  shotCut = false;
}

// Where the map window should be: centred a little way ahead of the loco
void mapTarget(int &ox, int &oy) {
  ox = (locoX >> 8) + (int)(cosf(locoHeading) * 40) - MAP_N / 2;
  oy = (locoY >> 8) + (int)(sinf(locoHeading) * 40) - MAP_N / 2;
}

// How far this camera can see before it runs off the edge of the map window (cells)
float safeView() {
  float lx = (camX - (mapOX << 8)) / 256.0f, ly = (camY - (mapOY << 8)) / 256.0f;
  float best = ZFAR;
  for (int k = -1; k <= 1; k++) {
    float dx = camFX + camRX * TAN_HALF_FOV * k, dy = camFY + camRY * TAN_HALF_FOV * k;
    if (dx > 0.001f) best = min(best, (MAP_N - 3 - lx) / dx); else if (dx < -0.001f) best = min(best, (2 - lx) / dx);
    if (dy > 0.001f) best = min(best, (MAP_N - 3 - ly) / dy); else if (dy < -0.001f) best = min(best, (2 - ly) / dy);
  }
  return clampf(best, 30, ZFAR);
}

// ---------- sky ----------
// Night sky gradient above the terrain, the northern lights, stars, the moon and the cloud layer.
// Everything is drawn only on sky pixels, so hills hide it properly, and is fixed to the world
// (it stays put as the camera turns).
const int NUM_STARS = 120;
float starAz[NUM_STARS];
uint8_t starEl[NUM_STARS], starTw[NUM_STARS], starHue[NUM_STARS];
int16_t ybuf[W];                 // top of the terrain per column (filled by renderTerrain)
int32_t hz[W];                   // horizon row per column, 1/256 px

// Screen position (float) of a sky direction (azimuth, pixels above the horizon)
bool skyPos(float az, float elPx, float &sx, float &sy) {
  float d = wrapPi(az - camA);
  if (fabsf(d) > 1.0f) return false;
  sx = 32 - d * KX;
  sy = horizonY - elPx + (sx - 32) * shear;
  return true;
}

// Soft-edged ellipse blended into the sky. Centre and radii in 1/16 px; colour goes from (top)
// to (bottom) down the blob; maxA is the opacity in the middle (0..256).
int blobFloor16 = 1 << 20, blobGradY0 = 0, blobGradY1 = 0;
void skyBlob(int cx16, int cy16, int rx16, int ry16, const int *top, const int *bot, int maxA) {
  if (rx16 < 24) rx16 = 24;
  if (ry16 < 24) ry16 = 24;
  int kx = (256 << 16) / (rx16 * rx16), ky = (256 << 16) / (ry16 * ry16);
  int x0 = max(0, (cx16 - rx16) >> 4), x1 = min(W - 1, (cx16 + rx16) >> 4);
  int y0 = max(0, (cy16 - ry16) >> 4), y1 = min(H - 1, (cy16 + ry16) >> 4);
  for (int y = y0; y <= y1; y++) {
    int dy = y * 16 + 8 - cy16;
    int qy = (dy * dy * ky) >> 16;
    if (qy >= 256 || y * 16 + 8 > blobFloor16) continue;
    int t = blobGradY1 > blobGradY0 ? clampi((y * 16 + 8 - blobGradY0) * 256 / (blobGradY1 - blobGradY0), 0, 256)
                                    : clampi(128 + dy * 128 / ry16, 0, 256);
    int r = lerpi(top[0], bot[0], t), g = lerpi(top[1], bot[1], t), b = lerpi(top[2], bot[2], t);
    for (int x = x0; x <= x1; x++) {
      if (y >= ybuf[x]) continue;
      int dx = x * 16 + 8 - cx16;
      int q = qy + ((dx * dx * kx) >> 16);
      if (q >= 256) continue;
      int a = min(256, (256 - q) * 3) * maxA >> 8;
      uint16_t &c = fb[y * W + x];
      c = blend565(c, r, g, b, a);
    }
  }
}

// The moon: a white disc lit according to moonPhase, the dark part showing the sky, with a glow
void drawMoon(float cx, float cy) {
  const float R = 4.2f;
  float cp = cosf(moonPhase * 6.2831853f);
  bool waxing = moonPhase < 0.5f;
  float lit = 0.5f - 0.5f * cp;
  if (lit > 0.05f) {
    int g[3] = { 150, 160, 195 };
    skyBlob((int)(cx * 16), (int)(cy * 16), (int)(R * 16 * 2.4f), (int)(R * 16 * 2.4f), g, g, (int)(80 * lit));
  }
  for (int y = (int)(cy - R) - 1; y <= (int)(cy + R) + 1; y++)
    for (int x = (int)(cx - R) - 1; x <= (int)(cx + R) + 1; x++) {
      if ((unsigned)x >= W || y < 0 || y >= ybuf[x]) continue;
      float u = (x + 0.5f - cx) / R, v = (y + 0.5f - cy) / R;
      float d = sqrtf(u * u + v * v);
      float aEdge = clampf((1 - d) * R + 0.5f, 0, 1);
      if (aEdge <= 0) continue;
      float half = sqrtf(max(0.0f, 1 - v * v));
      float s = waxing ? (u - cp * half) : (-cp * half - u);
      float aLit = clampf(s * R + 0.5f, 0, 1);
      int a = (int)(256 * aEdge * aLit);
      if (a <= 0) continue;
      fb[y * W + x] = blend565(fb[y * W + x], 242, 240, 228, a);
    }
}

// The northern lights: folded curtains, green at their lower edge fading up into violet, with
// fine vertical rays, slowly rippling. Strongest to the north (ahead of the train).
void drawAurora() {
  if (dl.aurora < 6) return;
  int t = tick;
  for (int i = 0; i < W; i++) {
    float az = camA + (31.5f - i) / KX;
    int a = (int)(wrapPi(az) * 162.97f);                 // 1024 per turn, 0 = north
    int north = 256 - clampi((abs(a) - 180) * 2, 0, 256);
    if (north <= 0) continue;
    int c = sin8[(uint8_t)(a * 3 + (t >> 1))] + sin8[(uint8_t)(a * 7 - t + 60)] - 180;
    if (c <= 0) continue;
    int amp = ((min(256, c * 2) * dl.aurora >> 8) * north) >> 8;
    int rays = 140 + (sin8[(uint8_t)(a * 37 + t * 2)] * 116 >> 8);
    amp = amp * rays >> 8;
    int base = 5 + (sin8[(uint8_t)(a * 5 + t / 3)] >> 6);
    int top = base + 12 + (sin8[(uint8_t)(a * 2 + 90 + (t >> 2))] >> 4);
    int hzr = hz[i] >> 8;
    int y0 = max(0, hzr - top), y1 = min((int)ybuf[i] - 1, hzr - base);
    for (int y = y0; y <= y1; y++) {
      int f = (hzr - y - base) * 256 / (top - base);    // 0 at the lower edge .. 256 at the top
      int al = f < 40 ? 150 + f * 106 / 40 : 256 - (f - 40) * 256 / 216;
      al = (al * amp) >> 8;
      fb[y * W + i] = blend565(fb[y * W + i], lerpi(70, 170, f), lerpi(255, 60, f), lerpi(150, 215, f), al * 3 / 4);
    }
  }
}

// Clouds: a 3D layer of blocky clouds overhead (from Voxel Flight): a repeating 64x64 map of
// blocks drawn with an upside-down version of the terrain ray march, undersides and side faces
// in perspective. Thinner or gone in the clear parts of the journey.
const int CLOUD_N = 64, CLOUD_SHIFT = 3;
const int CLOUD_BOT = 292, CLOUD_TOP = 300;
const float CLOUD_NEAR = 200, CLOUD_FAR = 640;
const int CLOUD_MAX_STEPS = 120;
uint64_t cloudBits[CLOUD_N];
uint8_t cloudSoft[CLOUD_N * CLOUD_N];
float cloudZ[CLOUD_MAX_STEPS];
int32_t cloudInv[CLOUD_MAX_STEPS];
int cloudSteps = 0;

static int cloudNoise(int x, int y, int shift, int salt) {
  int P = CLOUD_N >> shift, ix = x >> shift, iy = y >> shift, m = (1 << shift) - 1;
  int fx = smooth32[(x & m) << (5 - shift)], fy = smooth32[(y & m) << (5 - shift)];
  int a = hash2(ix % P + salt, iy % P), b = hash2((ix + 1) % P + salt, iy % P);
  int c = hash2(ix % P + salt, (iy + 1) % P), d = hash2((ix + 1) % P + salt, (iy + 1) % P);
  int top = a + (((b - a) * fx) >> 8), bot = c + (((d - c) * fx) >> 8);
  return top + (((bot - top) * fy) >> 8);
}

void makeClouds() {
  for (int y = 0; y < CLOUD_N; y++) {
    cloudBits[y] = 0;
    for (int x = 0; x < CLOUD_N; x++) {
      int n = (cloudNoise(x, y, 4, 911) * 5 + cloudNoise(x, y, 3, 517) * 3 + cloudNoise(x, y, 2, 233) * 2) / 10;
      if (n > 150) cloudBits[y] |= 1ULL << x;
    }
  }
  for (int y = 0; y < CLOUD_N; y++)
    for (int x = 0; x < CLOUD_N; x++) {
      int s = 0;
      for (int dy = -1; dy <= 1; dy++)
        for (int dx = -1; dx <= 1; dx++) s += (cloudBits[(y + dy) & 63] >> ((x + dx) & 63)) & 1;
      cloudSoft[y * CLOUD_N + x] = s * 28;
    }
  cloudSteps = 0;
  for (float z = 10; z < CLOUD_FAR && cloudSteps < CLOUD_MAX_STEPS; z = z * (z < CLOUD_NEAR ? 1.04f : 1.07f) + 0.4f) {
    cloudZ[cloudSteps] = z;
    cloudInv[cloudSteps] = (int32_t)(KY * 256 / z);
    cloudSteps++;
  }
}

static void cloudSpan(int i, int32_t a, int32_t b, int r, int g, int bl, int alpha) {
  if (b <= a || alpha <= 0) return;
  int y0 = a >> 8, y1 = b >> 8, lim = ybuf[i];
  for (int y = max(0, y0); y <= y1 && y < lim; y++) {
    int cov = 256;
    if (y == y0) cov -= a & 255;
    if (y == y1) cov -= 256 - (b & 255);
    if (cov <= 0) continue;
    uint16_t &d = fb[y * W + i];
    d = blend565(d, r, g, bl, (alpha * cov) >> 8);
  }
}

void drawCloudLayer() {
  int opacity = (190 * dl.clouds) >> 8;
  if (camH > CLOUD_BOT - 4 || !cloudSteps || opacity < 8) return;
  int under[3] = { dl.cloud[0] * 3 / 4, dl.cloud[1] * 3 / 4, dl.cloud[2] * 4 / 5 };
  int sideX[3] = { dl.cloud[0], dl.cloud[1], dl.cloud[2] };
  int sideY[3] = { dl.cloud[0] * 7 / 8, dl.cloud[1] * 7 / 8, dl.cloud[2] * 9 / 10 };
  int32_t ct[W];
  int16_t prevBx[W];
  bool prevOcc[W], done[W];
  for (int i = 0; i < W; i++) { ct[i] = INT32_MIN / 2; prevBx[i] = -1; prevOcc[i] = false; done[i] = ybuf[i] <= 0; }
  int32_t drift = tick * 6;
  int32_t camH16 = (int32_t)(camH * 16);
  int32_t hzMax = INT32_MIN;
  for (int i = 0; i < W; i++) hzMax = max(hzMax, hz[i]);
  for (int s = 0; s < cloudSteps; s++) {
    float z = cloudZ[s];
    int32_t inv = cloudInv[s];
    int32_t yB = ((camH16 - CLOUD_BOT * 16) * inv) >> 4;
    int32_t yT = ((camH16 - CLOUD_TOP * 16) * inv) >> 4;
    if (hzMax + yB < 0) continue;
    bool near = z < CLOUD_NEAR;
    int fade = z < 300 ? 256 : (int)(256 * (CLOUD_FAR - z) / (CLOUD_FAR - 300));
    int alpha = (opacity * fade) >> 8;
    float lw = z * TAN_HALF_FOV;
    int32_t ox = camX + (int32_t)(camFX * z * 256) + drift, oy = camY + (int32_t)(camFY * z * 256);
    int32_t hx = (int32_t)(camRX * lw * 256), hy = (int32_t)(camRY * lw * 256);
    int32_t dX = hx / 32, dY = hy / 32;
    int32_t X = ox - hx + dX / 2, Y = oy - hy + dY / 2;
    for (int i = 0; i < W; i++, X += dX, Y += dY) {
      if (done[i]) continue;
      int bx = (X >> (8 + CLOUD_SHIFT)) & 63, by = (Y >> (8 + CLOUD_SHIFT)) & 63;
      int32_t b = hz[i] + yB, t = hz[i] + yT;
      if (near) {
        bool occ = (cloudBits[by] >> bx) & 1;
        if (occ) {
          if (prevOcc[i]) cloudSpan(i, ct[i], b, under[0], under[1], under[2], alpha);
          else {
            const int *sc = bx != prevBx[i] ? sideX : sideY;
            cloudSpan(i, max(ct[i], t), b, sc[0], sc[1], sc[2], alpha);
          }
          if (b > ct[i]) ct[i] = b;
        }
        prevOcc[i] = occ;
        prevBx[i] = bx;
      } else {
        int cov = cloudSoft[by * CLOUD_N + bx];
        if (cov) cloudSpan(i, max(ct[i], t), b, under[0], under[1], under[2], (alpha * cov) >> 8);
        if (b > ct[i]) ct[i] = b;
      }
      if ((ct[i] >> 8) >= ybuf[i]) done[i] = true;
    }
  }
}

void drawSky() {
  for (int i = 0; i < W; i++) {
    for (int y = 0; y < ybuf[i]; y++) {
      int k = clampi((hz[i] - (y << 8) - 128) >> 6, 0, SKY_STEPS - 1);
      const uint8_t *s = skyGrad[k];
      int d = BAYER[y & 3][i & 3];
      fb[y * W + i] = rgb(min(255, s[0] + (d >> 1)), min(255, s[1] + (d >> 2)), min(255, s[2] + (d >> 1)));
    }
  }
  drawAurora();
  if (dl.stars > 0)
    for (int i = 0; i < NUM_STARS; i++) {
      float sx, sy;
      if (!skyPos(starAz[i], 3 + starEl[i], sx, sy)) continue;
      int b = ((110 + (sin8[(uint8_t)(tick + starTw[i])] >> 2) + (starTw[i] & 63)) * dl.stars) >> 8;
      int x = (int)floorf(sx + 0.5f), y = (int)floorf(sy + 0.5f);
      if ((unsigned)x >= W || y < 0 || y >= ybuf[x]) continue;
      uint16_t &c = fb[y * W + x];
      if (starHue[i] == 0) c = blend565(c, 255, 255, 255, b);
      else if (starHue[i] == 1) c = blend565(c, 190, 200, 255, b);
      else c = blend565(c, 255, 225, 170, b);
    }
  float sx, sy;
  if (skyPos(MOON_AZ, 15, sx, sy)) drawMoon(sx, sy);
  drawCloudLayer();
}

// ---------- terrain renderer ----------
// Voxel-space ray march (from Voxel Flight): step outwards from the camera; at each distance take
// one map sample per screen column and draw only the part of the column that pokes above
// everything nearer. Heights, shading and material edges are smoothed near the camera. On top of
// that: the rails (drawn to a fraction of a cell from the line's exact position), sleepers, the
// loco's headlamp beam on the ground ahead, ice cracks that open up behind the loco, glints on
// the snow, lit windows in cottages and city walls, and the great tree's lights.
const int MAX_STEPS = 200;
int numSteps = 0, viewSteps = 0;
int32_t zTab[MAX_STEPS];      // distance, 8.8 cells
int32_t invTab[MAX_STEPS];    // KY * 256 / z
uint8_t fogTab[MAX_STEPS];    // 0..15, for this frame's view distance
uint8_t zbTab[MAX_STEPS];     // depth for the z-buffer (2 per cell)
int revealSteps = 0;          // grows at the start so the world fades in from the train outwards
const int CRISP_STEP = 16;    // height steps between neighbouring cells bigger than this stay sharp
const int SMOOTH_DIST = 38;   // smooth heights / shading / material edges out to this many cells
const uint16_t XMAS_LIGHTS[4] = { 0xF904, 0xFE47, 0x3C7F, 0xFFDC };   // red, gold, blue, white

void buildRenderTables() {
  float z = 2.0f;
  numSteps = 0;
  while (z < ZFAR && numSteps < MAX_STEPS) {
    zTab[numSteps] = (int32_t)(z * 256);
    invTab[numSteps] = (int32_t)(KY * 256 / z);
    zbTab[numSteps] = (uint8_t)min(254, (int)(z * 2));
    numSteps++;
    z += 0.13f + z * 0.022f;
  }
}

// Fog levels for this frame's view distance (only redone when it changes)
void buildFogTab() {
  static float builtFor = -1;
  if (fabsf(viewDist - builtFor) < 1) return;
  builtFor = viewDist;
  viewSteps = 0;
  for (int s = 0; s < numSteps; s++) {
    float t = zTab[s] / 256.0f / viewDist;
    fogTab[s] = (uint8_t)clampi((int)((1 - t) / (1 - FOG_START) * 15 + 0.5f), 0, 15);
    if (t < 1) viewSteps = s + 1;
  }
}

// The headlamp: a cone of light on the ground ahead of the loco (set up once per frame)
bool hlOn = false;
int32_t hlX, hlY, hlFX, hlFY, lcX;
int32_t hlWX, hlWY, hlH16;      // the lamp in the world (8.8 cells, 1/16 height units)
void setupHeadlight() {
  modelBasis(carPose[0]);
  int32_t x, y; float h;
  modelPoint(2.7f, 0, 2.45f, x, y, h);
  hlX = (x & 0xFFFF) << 8; hlY = (y & 0xFFFF) << 8;       // 16.16, wrapped to the map like the samples
  hlWX = x; hlWY = y; hlH16 = (int32_t)(h * 16);
  hlFX = (int32_t)(cosf(carPose[0].heading) * 16384);
  hlFY = (int32_t)(sinf(carPose[0].heading) * 16384);
  lcX = (locoX & 0xFFFF) << 8;
  hlOn = true;
}
static inline int headlightAt(int32_t X, int32_t Y) {    // 0..256
  int32_t dx = ((int32_t)((uint32_t)(X - hlX) << 8) >> 8) >> 8;   // 8.8 cells, wrapped to +-128
  int32_t dy = ((int32_t)((uint32_t)(Y - hlY) << 8) >> 8) >> 8;
  int32_t along = (dx * hlFX + dy * hlFY) >> 14;
  if (along < 32 || along >= (64 << 8)) return 0;
  int32_t lat = (dx * hlFY - dy * hlFX) >> 14;
  if (lat < 0) lat = -lat;
  int32_t half = 140 + (along >> 3);
  if (lat >= half) return 0;
  int k = 256 - (along >> 6);
  int e = min(256, (int)((half - lat) * 512 / half));
  return (((k * k) >> 8) * e) >> 8;
}

void renderTerrain() {
  int32_t hz0 = (int32_t)(horizonY * 256);
  for (int i = 0; i < W; i++) {
    ybuf[i] = H;
    hz[i] = hz0 + (int32_t)((i - 31.5f) * shear * 256);
  }
  memset(zb, 255, sizeof(zb));
  int32_t fX = (int32_t)(camFX * 16384), fY = (int32_t)(camFY * 16384);
  int32_t rX = (int32_t)(camRX * 16384), rY = (int32_t)(camRY * 16384);
  int32_t cX = (camX & 0xFFFF) << 8, cY = (camY & 0xFFFF) << 8;   // 16.16, wrapped to the map
  int32_t camH16 = (int32_t)(camH * 16);
  int32_t railBX = (camX >> 8) & 256;                      // world column of a sample = railBX + (X >> 16)
  int32_t railBY = ((camY >> 8) & ~255) << 8;              // world y (8.8) of a sample = railBY + (Y >> 8)
  bool beacon = (tick % 40) < 16;
  int done = 0;
  int steps = min(viewSteps, revealSteps);
  uint8_t moonCol[W];                                      // how close each column is to under the moon
  for (int i = 0; i < W; i++) {
    float d = fabsf(wrapPi(camA + (31.5f - i) / KX - MOON_AZ)) * KX;   // pixels from the moon's column
    moonCol[i] = d < 5 ? (uint8_t)(255 - d * 48) : 0;
  }
  const uint16_t moonGlint = rgb(240, 240, 228);
  float hdx = (locoX - camX) / 256.0f, hdy = (locoY - camY) / 256.0f;
  int32_t hlReach = (int32_t)((sqrtf(hdx * hdx + hdy * hdy) + 68) * 256);   // beyond this, no beam

  for (int s = 0; s < steps && done < W; s++) {
    int32_t z = zTab[s], inv = invTab[s];
    const uint16_t *pal = fogPal[fogTab[s]];
    uint16_t railCol = pal[(M_RAIL << 3) | 7], winCol = pal[(M_STONE_LIT << 3) | 7];
    uint8_t zbv = zbTab[s];
    const uint8_t *bay = BAYER[s & 3];
    bool smoothStep = z < (SMOOTH_DIST << 8);
    bool nearRail = z < (40 << 8), sparkle = z < (28 << 8);
    int32_t railW = 12 + (z >> 7);                       // a rail, but never much thinner than a pixel
    int32_t ox = cX + ((fX * z) >> 6), oy = cY + ((fY * z) >> 6);
    int32_t lw = (z * 3) >> 2;
    int32_t hx = (rX * lw) >> 6, hy = (rY * lw) >> 6;
    int32_t X = ox - hx, Y = oy - hy;
    int32_t dX = hx >> 5, dY = hy >> 5;
    X += dX >> 1; Y += dY >> 1;
    for (int i = 0; i < W; i++, X += dX, Y += dY) {
      int yb = ybuf[i];
      if (yb <= 0) continue;
      int mx = (X >> 16) & 255, my = (Y >> 16) & 255;
      int my0 = my << 8;
      int h00 = hmap[my0 | mx];
      if (((hz[i] + (((camH16 - ((h00 + CRISP_STEP) << 4)) * inv) >> 4)) >> 8) >= yb) continue;
      int mx1 = (mx + 1) & 255, my1 = ((my + 1) & 255) << 8;
      int h10 = hmap[my0 | mx1], h01 = hmap[my1 | mx], h11 = hmap[my1 | mx1];
      int hi = max(max(h00, h10), max(h01, h11)), lo = min(min(h00, h10), min(h01, h11));
      int h16;
      uint8_t c;
      if (hi - lo > CRISP_STEP || !smoothStep || cmap[my0 | mx] >= (M_ROOF << 3)) {
        h16 = h00 << 4;
        c = cmap[my0 | mx];
      } else {
        int fx = (X >> 8) & 255, fy = (Y >> 8) & 255;
        int top = (h00 << 8) + (h10 - h00) * fx, bot = (h01 << 8) + (h11 - h01) * fx;
        h16 = ((top << 8) + (bot - top) * fy) >> 12;
        uint8_t c00 = cmap[my0 | mx], c10 = cmap[my0 | mx1], c01 = cmap[my1 | mx], c11 = cmap[my1 | mx1];
        int lt = ((c00 & 7) << 8) + ((c10 & 7) - (c00 & 7)) * fx;
        int lb = ((c01 & 7) << 8) + ((c11 & 7) - (c01 & 7)) * fx;
        int d = bay[i & 3];
        int l = min(7, ((lt << 8) + (lb - lt) * fy + (d << 12)) >> 16);
        int dm = bay[(i + 2) & 3] << 4;
        uint8_t pick = (fy > dm) ? ((fx > dm) ? c11 : c01) : ((fx > dm) ? c10 : c00);
        c = (pick & 0xF8) | l;
      }
      int y = (hz[i] + (((camH16 - h16) * inv) >> 4)) >> 8;
      if (y >= yb) continue;
      int m = c >> 3;
      uint16_t col = pal[c];
      if (m <= M_DRIFT) {                                // ice and snow
        if (m == M_CRACK) {                              // only where the loco has already been
          int32_t ddx = (int32_t)((uint32_t)(X - lcX) << 8) >> 8;
          if (ddx > -(int32_t)((((mx * 7 + my * 13) & 7) + 3) << 16)) col = pal[(M_ICE << 3) | (c & 7)];
        } else if (m == M_ICE && moonCol[i] && ((((mx * 29) ^ (my * 71)) + (tick >> 2)) & 15) < (moonCol[i] >> 5)) {
          col = ((mx ^ my) & 1) ? moonGlint : half565(col, moonGlint);   // the moon's path glittering on the ice
        } else if (sparkle && ((((mx * 29) ^ (my * 71)) + (tick >> 1)) & 511) == 0) col = half565(col, 0xFFFF);
      } else if (m == M_TRACK) {                         // rails and sleepers
        int sl = (railBX + (X >> 16)) & (RC_N - 1);
        int32_t off = railBY + (Y >> 8) - rcY[sl];
        int perp = (abs(off) * rcCos[sl]) >> 8;
        if (nearRail) {
          if (abs(perp - 108) < railW) col = railCol;
          else if (perp < 150 && ((X >> 15) & 1)) col = dim34(col);
        } else if (perp < 150) col = half565(col, railCol);
      }
      if (hlOn && z < hlReach) { int hl = headlightAt(X, Y); if (hl) col = blend565(col, 255, 208, 128, (hl * 140) >> 8); }
      int y0 = y < 0 ? 0 : y;
      uint16_t *p = fb + y0 * W + i;
      uint8_t *zp = zb + y0 * W + i;
      if (isTower(m) && fogTab[s] > 2) {                 // city walls: lit windows, or floors
        if (m & 1) {
          uint16_t alt = dim4(col);
          uint32_t lh = hash32(mx * 7 + 3, my * 13 + 5);
          uint8_t win = hash2(mx * 3 + 1, my * 5 + 2 + ((tick + (lh >> 16)) >> 9) * 977) | 0x11;
          for (int yy = y0; yy < yb; yy++, p += W, zp += W) {
            int row = yy - y;
            *p = ((row & 1) && ((win >> ((row >> 1) & 7)) & 1)) ? col : alt;
            *zp = zbv;
          }
        } else {
          uint16_t alt = dim34(col);
          for (int yy = y0; yy < yb; yy++, p += W, zp += W) { *p = ((yy - y) % 3 == 2) ? alt : col; *zp = zbv; }
        }
      } else if (m == M_ROOF || m == M_ROOF_LIT) {       // cottage: snowy roof over dark walls
        int roofRows = max(1, (yb - y + 1) >> 1);
        uint16_t wall = dim4(col);
        for (int yy = y0; yy < yb; yy++, p += W, zp += W) {
          int row = yy - y;
          *p = row < roofRows ? col : ((m == M_ROOF_LIT && (row - roofRows) % 3 == 1 && ((mx + my) & 1) == 0) ? winCol : wall);
          *zp = zbv;
        }
      } else if (m == M_PINE || m == M_PINE_DARK) {      // snow-laden pine: tiers of snow over dark
        uint16_t snowC = pal[(M_SNOW << 3) | min(7, (c & 7) + 1)], shadeC = pal[(M_DRIFT << 3) | (c & 7)];
        bool tiers = yb - y >= 5;                        // (far away: just snow and its shadow, no stripes)
        for (int yy = y0; yy < yb; yy++, p += W, zp += W) {   // green branches peeking out underneath
          int k = (yy - y + (mx & 1)) & 3;
          *p = !tiers ? (yy == y ? snowC : shadeC) : (k < 2 ? snowC : (k == 2 ? shadeC : col));
          *zp = zbv;
        }
      } else if (m == M_XMAS) {                          // the great tree, twinkling
        for (int yy = y0; yy < yb; yy++, p += W, zp += W) {
          uint32_t hh = (uint32_t)(mx * 73 + my * 151 + (yy - y) * 39 + i * 5) * 2654435761u + (tick >> 3) * 40503u;
          int k = hh >> 28;
          *p = k < 4 ? XMAS_LIGHTS[k] : (k < 7 ? dim34(col) : col);
          *zp = zbv;
        }
      } else if (m == M_SPIRE) {                         // clock-tower spire, red light on top
        for (int yy = y0; yy < yb; yy++, p += W, zp += W) { *p = (yy == y && beacon) ? rgb(255, 30, 20) : dim4(col); *zp = zbv; }
      } else {
        for (int yy = y0; yy < yb; yy++, p += W, zp += W) { *p = col; *zp = zbv; }
      }
      ybuf[i] = y0;
      if (y0 == 0) done++;
    }
  }
}

// ---------- trestles ----------
// Timber trestles carry the line over frozen creeks: a deck with the rails on it, and every 4
// cells a bent of two splayed legs down to the ice with cross braces, all depth-tested against
// the terrain so the creek banks hide them properly.
ScreenPtZ zProjectR(float rx, float ry, float h) {        // journey-relative cells, height units
  ScreenPtZ p;
  float sx, sy, zc;
  p.ok = project(wx88(rx), wy88(ry), h, sx, sy, zc) && zc < ZFAR;
  p.x = sx; p.y = sy; p.z = zc * 2;
  return p;
}

// Depth-tested filled triangle (depth interpolated across it)
void zTri(ScreenPtZ a, ScreenPtZ b, ScreenPtZ c, uint16_t col) {
  if (!a.ok || !b.ok || !c.ok) return;
  if (a.y > b.y) { ScreenPtZ t = a; a = b; b = t; }
  if (b.y > c.y) { ScreenPtZ t = b; b = c; c = t; }
  if (a.y > b.y) { ScreenPtZ t = a; a = b; b = t; }
  if (c.y < 0 || a.y >= H || c.y - a.y > 200 || c.y - a.y < 0.01f) return;
  if (fabsf(a.x) > 4000 || fabsf(b.x) > 4000 || fabsf(c.x) > 4000) return;
  int y0 = max(0, (int)ceilf(a.y - 0.5f)), y1 = min(H - 1, (int)floorf(c.y - 0.5f));
  if (y1 < y0) return;
  float iac = 1.0f / (c.y - a.y);
  int32_t sAX = (int32_t)((c.x - a.x) * iac * 65536), sAZ = (int32_t)((c.z - a.z) * iac * 65536);
  float fy0 = y0 + 0.5f;
  int32_t xL = (int32_t)((a.x + (c.x - a.x) * (fy0 - a.y) * iac) * 65536);
  int32_t zL = (int32_t)((a.z + (c.z - a.z) * (fy0 - a.y) * iac) * 65536);
  bool upper = fy0 < b.y;
  int32_t sBX, sBZ, xR, zR;
  auto setEdge = [&](bool up, float fy) {
    const ScreenPtZ &p = up ? a : b, &q = up ? b : c;
    float d = q.y - p.y, inv = d > 0.01f ? 1.0f / d : 0;
    sBX = (int32_t)((q.x - p.x) * inv * 65536); sBZ = (int32_t)((q.z - p.z) * inv * 65536);
    xR = (int32_t)((p.x + (q.x - p.x) * (fy - p.y) * inv) * 65536);
    zR = (int32_t)((p.z + (q.z - p.z) * (fy - p.y) * inv) * 65536);
  };
  setEdge(upper, fy0);
  for (int y = y0; y <= y1; y++) {
    if (upper && y + 0.5f >= b.y) { upper = false; setEdge(false, y + 0.5f); }
    int32_t l = xL, r = xR, zl = zL, zr = zR;
    if (l > r) { int32_t t = l; l = r; r = t; t = zl; zl = zr; zr = t; }
    int x0 = (l + 32767) >> 16, x1 = (r - 32768) >> 16;
    if (x0 < 0) x0 = 0;
    if (x1 > W - 1) x1 = W - 1;
    if (x1 >= x0) {
      int32_t span = (r - l) >> 8;
      int32_t dz = span > 0 ? (int32_t)(((int64_t)(zr - zl) << 8) / span) : 0;
      int32_t z = zl + (int32_t)(((int64_t)(((x0 << 16) + 32768) - l) * dz) >> 16);
      uint16_t *fp = fb + y * W;
      uint8_t *zp = zb + y * W;
      for (int x = x0; x <= x1; x++, z += dz) {
        int zz = z >> 16;
        if (zz < zp[x]) { fp[x] = col; zp[x] = zz; }
      }
    }
    xL += sAX; zL += sAZ; xR += sBX; zR += sBZ;
  }
}
void zQuad(ScreenPtZ a, ScreenPtZ b, ScreenPtZ c, ScreenPtZ d, uint16_t col) { zTri(a, b, c, col); zTri(a, c, d, col); }

// Depth-tested line, stepped in 16.16 fixed point
void zLine(ScreenPtZ a, ScreenPtZ b, uint16_t col) {
  if (!a.ok || !b.ok) return;
  if ((a.x < 0 && b.x < 0) || (a.x >= W && b.x >= W) || (a.y < 0 && b.y < 0) || (a.y >= H && b.y >= H)) return;
  int n = (int)max(fabsf(b.x - a.x), fabsf(b.y - a.y)) + 1;
  if (n > 160) return;
  int32_t x = (int32_t)(a.x * 65536), y = (int32_t)(a.y * 65536), z = (int32_t)(a.z * 65536);
  int32_t dx = (int32_t)((b.x - a.x) * 65536) / n, dy = (int32_t)((b.y - a.y) * 65536) / n, dz = (int32_t)((b.z - a.z) * 65536) / n;
  for (int k = 0; k <= n; k++, x += dx, y += dy, z += dz) {
    int sx = x >> 16, sy = y >> 16;
    if ((unsigned)sx >= W || (unsigned)sy >= H) continue;
    int i = sy * W + sx;
    if ((z >> 16) <= zb[i]) { fb[i] = col; zb[i] = z >> 16; }
  }
}

void drawTrestles() {
  int cx = camX >> 8;
  int x0 = max(cx - (int)viewDist - 4, mapOX + 2) & ~3, x1 = min(cx + (int)viewDist + 4, mapOX + MAP_N - 6);
  for (int x = x0; x < x1; x += 4) {
    int s = railColumn(x);
    if (!(rcFlag[s] & RF_TRESTLE)) continue;
    int s2 = railColumn(x + 4);
    float ax = x + 0.5f - JX0, bx = ax + 4;
    float ay = (rcY[s] - (JY0 << 8)) / 256.0f, by = (rcY[s2] - (JY0 << 8)) / 256.0f;
    float ga = rcG[s] / 16.0f, gb = rcG[s2] / 16.0f;
    float dx = ax - camPX, dy = ay - camPY;
    if (dx * camFX + dy * camFY < -6 || dx * dx + dy * dy > (viewDist + 6) * (viewDist + 6)) continue;
    float d = sqrtf(dx * dx + dy * dy);
    uint16_t deck = worldCol(84, 66, 52, d), timber = worldCol(118, 94, 70, d), rail = worldCol(205, 210, 222, d);
    float wa = 1.15f * 256 / rcCos[s], wb = 1.15f * 256 / rcCos[s2];
    zQuad(zProjectR(ax, ay - wa, ga + 0.4f), zProjectR(ax, ay + wa, ga + 0.4f), zProjectR(bx, by + wb, gb + 0.4f), zProjectR(bx, by - wb, gb + 0.4f), deck);
    for (int side = -1; side <= 1; side += 2) {
      float ra = 0.42f * 256 / rcCos[s] * side, rb = 0.42f * 256 / rcCos[s2] * side;
      zLine(zProjectR(ax, ay + ra, ga + 1.3f), zProjectR(bx, by + rb, gb + 1.3f), rail);
    }
    if (d < 70) {                                        // a bent: splayed legs and cross braces
      float lg[2];
      for (int k = 0; k < 2; k++) {
        float sy = ay + (k ? wa : -wa);
        lg[k] = groundAt(wx88(ax), wy88(sy));
      }
      float bottom = min(lg[0], lg[1]);
      float spread = (ga - bottom) * 0.05f;
      for (int k = 0; k < 2; k++) {
        float sgn = k ? 1.0f : -1.0f;
        zLine(zProjectR(ax, ay + sgn * wa, ga), zProjectR(ax, ay + sgn * (wa + spread), lg[k]), timber);
      }
      for (float hh = ga - 3; hh > bottom + 6; hh -= 12) {
        float f1 = (ga - hh) / max(1.0f, ga - bottom), f2 = (ga - hh + 10) / max(1.0f, ga - bottom);
        zLine(zProjectR(ax, ay - wa - spread * f1, hh), zProjectR(ax, ay + wa + spread * f2, hh - 10), timber);
        zLine(zProjectR(ax, ay + wa + spread * f1, hh), zProjectR(ax, ay - wa - spread * f2, hh - 10), timber);
      }
    }
  }
}

// A split-rail fence along the right of way through the open country, 6 cells out each side: a
// post every 3 cells and two rails, with snow along the top rail. Drawn as thin depth-tested lines,
// so the snow shows through it.
void drawFences() {
  int cx = camX >> 8;
  int x0 = max(cx - 45, mapOX + 2), x1 = min(cx + 70, mapOX + MAP_N - 5);
  x0 -= x0 % 3;
  for (int side = -1; side <= 1; side += 2) {
    bool prev = false;
    ScreenPtZ pm = {}, pt = {};
    for (int x = x0; x <= x1; x += 3) {
      int s = railColumn(x), r = x - JX0;
      int la, lb, w;
      landAt(r, la, lb, w);
      bool ok = (rcFlag[s] & RF_BED) && !(rcFlag[s] & RF_TRESTLE) && (la == L_TOWN || la == L_FOREST || la == L_TUNDRA)
             && abs(r - R_START) > 55;                   // (clear of the station platform)
      int32_t wx = ((int32_t)x << 8) + 128, wy = rcY[s] + side * (int32_t)(6 * 65536 / rcCos[s]);
      int gh = ok ? groundAt(wx, wy) : 0, g = rcG[s] >> 4;
      if (!ok || abs(gh - g) > 10 || gh < SEA + 2) { prev = false; continue; }   // (a cutting wall, the creek)
      int32_t bx8, by8, mx8, my8, tx8, ty8, z8;
      if (!projectI(wx, wy, gh * 16, bx8, by8, z8) || z8 < 512) { prev = false; continue; }
      projectI(wx, wy, gh * 16 + 40, mx8, my8, z8);
      projectI(wx, wy, gh * 16 + 80, tx8, ty8, z8);
      float zf = z8 / 128.0f;
      ScreenPtZ b = { bx8 / 256.0f, by8 / 256.0f, zf, true }, m = { mx8 / 256.0f, my8 / 256.0f, zf, true }, t = { tx8 / 256.0f, ty8 / 256.0f, zf, true };
      uint16_t wood = worldCol(120, 92, 66, z8 / 256.0f), snow = worldCol(228, 232, 242, z8 / 256.0f);
      zLine(b, t, wood);                                 // the post
      if (prev) { zLine(pm, m, wood); zLine(pt, t, snow); }   // the rails, snow on the top one
      pm = m; pt = t; prev = true;
    }
  }
}

// ---------- model drawing ----------
// A car is projected with the same camera as the terrain, drawn at double resolution into a
// small buffer around it and averaged down, so its edges are anti-aliased and it moves by
// fractions of a pixel. Each sample keeps a depth, so the parts hide each other correctly, and
// the result is depth-tested against the terrain (hills and cuttings hide the train). A car too
// big for the buffer (right up close) is drawn at screen resolution instead.
const int SS_N = 96;
const uint16_t SS_EMPTY = 0xFFFF, SS_BIAS = 60;   // depth in 1/256 cell
uint16_t ssCol[SS_N * SS_N];
uint16_t ssZ[SS_N * SS_N];
int ssOX, ssOY, ssScale = 2;
const int MAX_VERTS = 96;
static_assert(NPTS(LOCO_V) <= MAX_VERTS && NPTS(TENDER_V) <= MAX_VERTS && NPTS(COACH_V) <= MAX_VERTS, "a model has more points than MAX_VERTS");
const int8_t RING8[8][2] = { { 64, 0 }, { 45, 45 }, { 0, 64 }, { -45, 45 }, { -64, 0 }, { -45, -45 }, { 0, -64 }, { 45, -45 } };

static inline void ssPut(int x, int y, int z, uint16_t c) {
  if ((unsigned)x >= SS_N || (unsigned)y >= SS_N) return;
  int i = y * SS_N + x;
  if (ssZ[i] != SS_EMPTY && z > ssZ[i] + SS_BIAS) return;
  ssCol[i] = c; ssZ[i] = z;
}

// Filled triangle into the sample buffer: edges stepped in 16.16 and depth from the triangle's
// plane (one divide per triangle, none per row)
void ssTri(ScreenPt a, ScreenPt b, ScreenPt c, uint16_t col) {
  if (!a.ok || !b.ok || !c.ok) return;
  if (a.y > b.y) { ScreenPt t = a; a = b; b = t; }
  if (b.y > c.y) { ScreenPt t = b; b = c; c = t; }
  if (a.y > b.y) { ScreenPt t = a; a = b; b = t; }
  if (c.y < 0 || a.y >= SS_N || c.y - a.y > 12 * SS_N) return;
  if (abs(a.x) > 4000 || abs(b.x) > 4000 || abs(c.x) > 4000) return;
  int64_t den = (int64_t)(b.x - a.x) * (c.y - a.y) - (int64_t)(c.x - a.x) * (b.y - a.y);
  int32_t dzdx = 0;                                       // depth change per sample across, Q8
  if (den) {
    int64_t q = (((int64_t)(b.z - a.z) * (c.y - a.y) - (int64_t)(c.z - a.z) * (b.y - a.y)) * 256) / den;
    dzdx = (int32_t)(q > (1 << 22) ? (1 << 22) : (q < -(1 << 22) ? -(1 << 22) : q));
  }
  int y0 = max(a.y, 0), y1 = min(c.y, SS_N - 1);
  int dyAC = c.y - a.y, dyAB = b.y - a.y, dyBC = c.y - b.y;
  int32_t sAC = dyAC ? ((c.x - a.x) << 16) / dyAC : 0, zsAC = dyAC ? ((c.z - a.z) << 8) / dyAC : 0;
  int32_t sAB = dyAB ? ((b.x - a.x) << 16) / dyAB : 0, sBC = dyBC ? ((c.x - b.x) << 16) / dyBC : 0;
  int32_t xAC = (a.x << 16) + sAC * (y0 - a.y), zAC = (a.z << 8) + zsAC * (y0 - a.y);
  for (int y = y0; y <= y1; y++, xAC += sAC, zAC += zsAC) {
    int32_t xS = y < b.y ? (a.x << 16) + sAB * (y - a.y) : (b.x << 16) + sBC * (y - b.y);
    int32_t l = min(xAC, xS), r = max(xAC, xS);
    int x0 = (l + 32768) >> 16, x1 = (r + 32768) >> 16;
    if (x0 < 0) x0 = 0;
    if (x1 > SS_N - 1) x1 = SS_N - 1;
    if (x1 < x0) continue;
    int32_t z = zAC + (int32_t)(((int64_t)((x0 << 16) - xAC) * dzdx) >> 16);
    for (int x = x0; x <= x1; x++, z += dzdx) ssPut(x, y, z > 0 ? (int)(z >> 8) : 0, col);
  }
}

void ssLine(ScreenPt a, ScreenPt b, uint16_t col) {
  if (!a.ok || !b.ok) return;
  int x0 = a.x, y0 = a.y, x1 = b.x, y1 = b.y;
  int dx = abs(x1 - x0), sx = x0 < x1 ? 1 : -1, dy = -abs(y1 - y0), sy = y0 < y1 ? 1 : -1, err = dx + dy;
  int steps = max(dx, -dy), k = 0;
  for (int n = 0; n < 4 * SS_N; n++, k++) {
    ssPut(x0, y0, steps ? a.z + (b.z - a.z) * k / steps : a.z, col);
    if (x0 == x1 && y0 == y1) break;
    int e2 = 2 * err;
    if (e2 >= dy) { err += dy; x0 += sx; }
    if (e2 <= dx) { err += dx; y0 += sy; }
  }
}

// Into the frame: average each 2x2 block of samples (or copy, at screen resolution), skipping
// pixels where the terrain is nearer, and leave the train's depth behind for smoke and snow
void ssResolve(int bx0, int by0, int bx1, int by1) {
  if (ssScale == 1) {
    for (int y = by0; y <= by1; y++) {
      int sy = ssOY + y;
      if ((unsigned)sy >= H) continue;
      for (int x = bx0; x <= bx1; x++) {
        int sx = ssOX + x, i = y * SS_N + x;
        if ((unsigned)sx >= W || ssZ[i] == SS_EMPTY) continue;
        int z2 = min(254, ssZ[i] >> 7), pi = sy * W + sx;
        if (z2 > zb[pi] + 3) continue;
        fb[pi] = ssCol[i];
        if (z2 < zb[pi]) zb[pi] = z2;
      }
    }
    return;
  }
  for (int y = max(0, by0 >> 1); y <= min(SS_N / 2 - 1, by1 >> 1); y++) {
    int sy = ssOY + y;
    if ((unsigned)sy >= H) continue;
    for (int x = max(0, bx0 >> 1); x <= min(SS_N / 2 - 1, bx1 >> 1); x++) {
      int sx = ssOX + x;
      if ((unsigned)sx >= W) continue;
      int i0 = (2 * y) * SS_N + 2 * x;
      int n = 0, r = 0, g = 0, b = 0, zmin = SS_EMPTY;
      for (int k = 0; k < 4; k++) {
        int i = i0 + (k >> 1) * SS_N + (k & 1);
        if (ssZ[i] == SS_EMPTY) continue;
        uint16_t c = ssCol[i];
        r += (c >> 11) << 3; g += ((c >> 5) & 63) << 2; b += (c & 31) << 3;
        zmin = min(zmin, (int)ssZ[i]);
        n++;
      }
      if (!n) continue;
      int z2 = min(254, zmin >> 7), pi = sy * W + sx;
      if (z2 > zb[pi] + 3) continue;
      fb[pi] = blend565(fb[pi], r / n, g / n, b / n, n * 64);
      if (n >= 2 && z2 < zb[pi]) zb[pi] = z2;
    }
  }
}

uint16_t modelCol(const uint8_t *c, int shade, int fog) {
  return rgb(lerpi(dl.skyH[0], (c[0] * shade) >> 8, fog), lerpi(dl.skyH[1], (c[1] * shade) >> 8, fog), lerpi(dl.skyH[2], (c[2] * shade) >> 8, fog));
}

// Draw a model at pose; primitives whose first point is in skipA..skipB are left out (the cab,
// when the camera is inside it)
void drawModel(const ModelDef *md, const Pose &pose, int shade, int fog, int skipA, int skipB, bool detail) {
  modelBasis(pose);
  // the model's forward, right and up axes in the world, then in camera space (Q14), so each
  // point is three integer dot products and a divide
  float pc = mpCos, ps = mpSin, bc = mbCos, bs = mbSin;
  float A[3][3] = { { mFX * pc, mFY * pc, ps },
                    { mFX * bs * ps + mFY * bc, mFY * bs * ps - mFX * bc, -bs * pc },
                    { -mFX * bc * ps + mFY * bs, -mFY * bc * ps - mFX * bs, bc * pc } };
  int32_t AZ[3], AX[3], AY[3];
  for (int k = 0; k < 3; k++) {
    AZ[k] = (int32_t)((A[k][0] * camFX + A[k][1] * camFY) * 16384);
    AX[k] = (int32_t)((A[k][0] * camRX + A[k][1] * camRY) * 16384);
    AY[k] = (int32_t)(A[k][2] * 16384);
  }
  int32_t ox = pose.x - camX, oy = pose.y - camY;
  if (ox > 32000 || ox < -32000 || oy > 32000 || oy < -32000) return;
  int32_t oz8 = (ox * cfFX + oy * cfFY) >> 14, ox8 = (ox * cfRX + oy * cfRY) >> 14, oy8 = (int32_t)((pose.h - camH) * 128);
  int32_t near8 = (int32_t)(nearZ * 256);
  static int32_t vx8[MAX_VERTS], vy8[MAX_VERTS], vz[MAX_VERTS];
  static bool vok[MAX_VERTS];
  int32_t x0 = INT32_MAX, x1 = INT32_MIN, y0 = INT32_MAX, y1 = INT32_MIN;
  int nok = 0;
  for (int v = 0; v < md->nv; v++) {
    const int16_t *q = md->vq[v];
    int32_t z8 = oz8 + ((q[0] * AZ[0] + q[1] * AZ[1] + q[2] * AZ[2]) >> 14);
    int32_t x8 = ox8 + ((q[0] * AX[0] + q[1] * AX[1] + q[2] * AX[2]) >> 14);
    int32_t y8 = oy8 + ((q[0] * AY[0] + q[1] * AY[1] + q[2] * AY[2]) >> 14);
    vok[v] = camToScreen(x8, y8, z8, near8, vx8[v], vy8[v]);
    if (!vok[v]) continue;
    vz[v] = min((int32_t)60000, z8);
    x0 = min(x0, vx8[v]); x1 = max(x1, vx8[v]); y0 = min(y0, vy8[v]); y1 = max(y1, vy8[v]);
    nok++;
  }
  if (!nok || x1 < -768 || x0 > (W + 3) * 256 || y1 < -768 || y0 > (H + 3) * 256) return;
  bool big = x1 - x0 > 44 * 256 || y1 - y0 > 44 * 256;
  ssScale = big ? 1 : 2;
  if (big) { ssOX = -16; ssOY = -16; }
  else { ssOX = ((x0 + x1) >> 9) - SS_N / 4; ssOY = ((y0 + y1) >> 9) - SS_N / 4; }
  ScreenPt p[MAX_VERTS];
  int bx0 = SS_N, by0 = SS_N, bx1 = -1, by1 = -1;
  for (int v = 0; v < md->nv; v++) {
    p[v].ok = vok[v];
    if (!vok[v]) continue;
    p[v].x = (int)((((int64_t)vx8[v] - (ssOX << 8)) * ssScale + 128) >> 8);
    p[v].y = (int)((((int64_t)vy8[v] - (ssOY << 8)) * ssScale + 128) >> 8);
    p[v].z = vz[v];
    bx0 = min(bx0, p[v].x - 4); bx1 = max(bx1, p[v].x + 4);
    by0 = min(by0, p[v].y - 4); by1 = max(by1, p[v].y + 4);
  }
  bx0 = max(bx0, 0) & ~1; by0 = max(by0, 0) & ~1;
  bx1 = min(bx1, SS_N - 1) | 1; by1 = min(by1, SS_N - 1) | 1;
  if (bx1 < bx0 || by1 < by0) return;
  for (int y = by0; y <= by1; y++) memset(ssZ + y * SS_N + bx0, 0xFF, (bx1 - bx0 + 1) * 2);

  // wheel axes: how one cell forward and one cell up look on screen in the middle of the car
  // (wheels are small, so a flat approximation is plenty)
  float jfx = 0, jfy = 0, jux = 0, juy = 0;
  bool axes = false;
  if (detail) {
    int32_t ax, ay, bx, by, cx, cy;
    bool ok = camToScreen(ox8 + (AX[2] >> 7), oy8 + (AY[2] >> 7), oz8 + (AZ[2] >> 7), near8, ax, ay)
           && camToScreen(ox8 + ((AX[0] + AX[2] / 2) >> 6), oy8 + ((AY[0] + AY[2] / 2) >> 6), oz8 + ((AZ[0] + AZ[2] / 2) >> 6), near8, bx, by)
           && camToScreen(ox8 + ((AX[2] * 3 / 2) >> 6), oy8 + ((AY[2] * 3 / 2) >> 6), oz8 + ((AZ[2] * 3 / 2) >> 6), near8, cx, cy);
    if (ok) {
      axes = true;
      float k = ssScale / 256.0f;
      jfx = (bx - ax) * k; jfy = (by - ay) * k; jux = (cx - ax) * k; juy = (cy - ay) * k;
    }
  }
  float wc = cosf(wheelAng), ws = sinf(wheelAng);
  for (int i = 0; i < md->np; i++) {
    const Prim &q = md->prims[i];
    if (q.a >= skipA && q.a <= skipB) continue;
    if (!detail && (q.type == PR_LINE || q.type == PR_DOT || q.type >= PR_WHEEL)) continue;   // far away
    const uint8_t *cc = md->cols[q.col];
    uint16_t col = (q.type == PR_LIT || q.type == PR_GLOW) ? modelCol(cc, 256, fog) : modelCol(cc, shade, fog);
    switch (q.type) {
      case PR_TRI: ssTri(p[q.a], p[q.b], p[q.c], col); break;
      case PR_QUAD: case PR_LIT: ssTri(p[q.a], p[q.b], p[q.c], col); ssTri(p[q.a], p[q.c], p[q.d], col); break;
      case PR_LINE: ssLine(p[q.a], p[q.b], col); break;
      case PR_DOT:
        if (p[q.a].ok) for (int j = 0; j < 4; j++) ssPut(p[q.a].x + (j & 1), p[q.a].y + (j >> 1), p[q.a].z - 20, col);
        break;
      case PR_GLOW:
        if (p[q.a].ok) for (int j = 0; j < 9; j++) ssPut(p[q.a].x + (j % 3) - 1, p[q.a].y + (j / 3) - 1, p[q.a].z - 30, col);
        break;
      case PR_WHEEL: {
        const ScreenPt &hb = p[q.a];
        if (!hb.ok || !axes) break;
        float R = q.c / (40.0f * 64);
        ScreenPt ring[8];
        for (int j = 0; j < 8; j++)
          ring[j] = { hb.x + (int)((RING8[j][0] * jfx + RING8[j][1] * jux) * R), hb.y + (int)((RING8[j][0] * jfy + RING8[j][1] * juy) * R), hb.z, true };
        for (int j = 0; j < 8; j++) ssTri(hb, ring[j], ring[(j + 1) & 7], col);
        ScreenPt spoke = { hb.x + (int)((wc * jfx + ws * jux) * R * 54), hb.y + (int)((wc * jfy + ws * juy) * R * 54), hb.z - 10, true };
        ssLine(hb, spoke, dim34(col));
        break;
      }
      case PR_ROD: {                                     // side rod on the crank pins, going round
        if (!p[q.a].ok || !p[q.b].ok || !axes) break;
        float c2 = q.c ? -ws : wc, s2 = q.c ? wc : ws;   // the other side is a quarter turn on
        int ox = (int)((c2 * jfx + s2 * jux) * 0.27f), oy = (int)((c2 * jfy + s2 * juy) * 0.27f);
        ScreenPt a = { p[q.a].x + ox, p[q.a].y + oy, p[q.a].z - 15, true }, b = { p[q.b].x + ox, p[q.b].y + oy, p[q.b].z - 15, true };
        ssLine(a, b, col);
        break;
      }
    }
  }
  ssResolve(bx0, by0, bx1, by1);
}

// The whole train, far cars first
void drawTrain() {
  int order[NUM_CARS];
  float along[NUM_CARS];
  for (int k = 0; k < NUM_CARS; k++) {
    float dx = (carPose[k].x - camX) / 256.0f, dy = (carPose[k].y - camY) / 256.0f;
    along[k] = dx * camFX + dy * camFY;
    order[k] = k;
  }
  for (int i = 1; i < NUM_CARS; i++)
    for (int j = i; j > 0 && along[order[j]] > along[order[j - 1]]; j--) { int t = order[j]; order[j] = order[j - 1]; order[j - 1] = t; }
  nearZ = 0.45f;
  for (int n = 0; n < NUM_CARS; n++) {
    int k = order[n];
    if (along[k] < -TRAIN[k]->halfLen - 1.5f || along[k] > viewDist + 8) continue;
    if (k == 0 && shot.kind == SH_NOSE) continue;        // (the camera is out in front of it)
    int fog = (int)(256 * clampf((1 - max(0.0f, along[k]) / viewDist) / (1 - FOG_START), 0, 1));
    bool inCab = k == 0 && shot.kind == SH_CAB;
    drawModel(TRAIN[k], carPose[k], trainShade, fog, inCab ? 12 : 255, inCab ? 31 : 255, along[k] < 34);
  }
  nearZ = 1.0f;
}

// ---------- smoke and snow ----------
// Puffs of smoke leave the stack with every chuff, rise, swell and drift on the wind, and stay
// where they were left as the train goes on, so they trail behind it. Cylinder steam is small,
// white and quick. Both are soft discs, depth-tested so hills and the train hide them.
const int NUM_PUFFS = 56;
Puff puffs[NUM_PUFFS];

void emitPuff(float x, float y, float h, float vh, float r, uint16_t life, uint8_t kind) {
  int slot = 0;
  uint16_t oldest = 0;
  for (int k = 0; k < NUM_PUFFS; k++) {
    if (!puffs[k].used) { slot = k; break; }
    if (puffs[k].age > oldest) { oldest = puffs[k].age; slot = k; }
  }
  puffs[slot] = { x, y, h, r, vh, 0, life, kind, true };
}

void updatePuffs() {
  for (int k = 0; k < NUM_PUFFS; k++) {
    Puff &p = puffs[k];
    if (!p.used) continue;
    if (++p.age >= p.life) { p.used = false; continue; }
    p.h += p.vh;
    if (p.kind == 2) { p.vh = p.vh * 0.85f - 0.03f; p.r += (1.0f - p.r) * 0.12f; }   // snow spray falls back
    else {
      p.vh = p.vh * 0.96f + (p.kind ? 0.002f : 0.006f);
      p.r += ((p.kind ? 1.1f : 2.7f) - p.r) * 0.035f;
    }
    p.x += windX; p.y += windY;
  }
}

// Soft ellipse centred at (cx, cy) px, radii rx, ry px, at depth z8 (2 per cell), alpha 0..256;
// fades like a cloud towards its edge. Hidden wherever something nearer has been drawn.
void softEllipse(float cx, float cy, float rx, float ry, int z8, int cr, int cg, int cb, int alpha) {
  if (alpha <= 0) return;
  if (rx < 0.7f) rx = 0.7f;
  if (ry < 0.7f) ry = 0.7f;
  int x0 = max(0, (int)floorf(cx - rx)), x1 = min(W - 1, (int)ceilf(cx + rx));
  int y0 = max(0, (int)floorf(cy - ry)), y1 = min(H - 1, (int)ceilf(cy + ry));
  int ix = (int)(256.0f / rx), iy = (int)(256.0f / ry);   // 1/r, so (d / r) comes out in 1/256
  int cx16 = (int)(cx * 16), cy16 = (int)(cy * 16);
  for (int y = y0; y <= y1; y++) {
    int v = ((y * 16 + 8 - cy16) * iy) >> 4;
    int v2 = v * v;
    if (v2 >= 65536) continue;
    for (int x = x0; x <= x1; x++) {
      int i = y * W + x;
      if (z8 >= zb[i]) continue;
      int u = ((x * 16 + 8 - cx16) * ix) >> 4;
      int q = (u * u + v2) >> 8;                          // (d / r)^2, 0..256
      if (q >= 256) continue;
      q = 256 - q;
      fb[i] = blend565(fb[i], cr, cg, cb, (((q * q) >> 8) * alpha) >> 8);
    }
  }
}
void softDisc(float cx, float cy, float r, int z8, int cr, int cg, int cb, int alpha) { softEllipse(cx, cy, r, r, z8, cr, cg, cb, alpha); }

// Warm light from the lit windows falling on the snow beside the train
void drawWindowLight() {
  for (int k = 0; k < NUM_CARS; k++) {
    if (k == 1) continue;                                // (the tender has no windows)
    const Pose &p = carPose[k];
    float dx = (p.x - camX) / 256.0f, dy = (p.y - camY) / 256.0f, along = dx * camFX + dy * camFY;
    if (along < 1 || along > 60) continue;
    modelBasis(p);
    for (int side = -1; side <= 1; side += 2)
      for (int j = 0; j < (k == 0 ? 1 : 2); j++) {
        int32_t wx, wy; float wh;
        modelPoint(k == 0 ? -2.0f : (j ? 1.6f : -1.6f), side * 2.0f, 0, wx, wy, wh);
        int g = groundAt(wx, wy);
        if (g < wh - 6 || g > wh + 5) continue;          // nothing there to light (a trestle, a cutting wall)
        int32_t sx8, sy8, z8;
        if (!projectI(wx, wy, g * 16, sx8, sy8, z8) || z8 < 512) continue;
        float rx = 1.7f * KX * 256 / z8, ry = rx * clampf((camH - g) * 128.0f / z8, 0.2f, 1.0f);
        softEllipse(sx8 / 256.0f, sy8 / 256.0f, min(rx, 18.0f), min(ry, 12.0f), (z8 >> 7) - 2, 255, 172, 85, k == 0 ? 55 : 70);
      }
  }
}

// A square block of smoke or steam, lit from above (a lighter top, a darker bottom), crisp-edged
void smokeBlock(int x0, int y0, int sz, int z8, int r, int g, int b, int alpha) {
  for (int y = max(0, y0); y < min(H, y0 + sz); y++) {
    int k = (y - y0) * 3 < sz ? 285 : ((y - y0) * 3 >= 2 * sz ? 190 : 240);   // /256
    int rr = min(255, r * k >> 8), gg = min(255, g * k >> 8), bb = min(255, b * k >> 8);
    for (int x = max(0, x0); x < min(W, x0 + sz); x++) {
      int i = y * W + x;
      if (z8 < zb[i]) fb[i] = blend565(fb[i], rr, gg, bb, alpha);
    }
  }
}

// Voxel smoke: each puff is a little cluster of blocks that grows as it rises and spreads; white
// at the stack, greying as it ages. Steam and snow spray are smaller, whiter blocks.
void drawPuffs() {
  for (int k = 0; k < NUM_PUFFS; k++) {
    const Puff &p = puffs[k];
    if (!p.used) continue;
    int32_t sx8, sy8, z8;
    if (!projectI(wx88(p.x), wy88(p.y), (int32_t)(p.h * 16), sx8, sy8, z8) || z8 < 307 || z8 > (int32_t)(viewDist * 256)) continue;
    float zc = z8 / 256.0f;
    float rp = min(15.0f, p.r * KX / zc);
    int a = p.age < 3 ? 110 + p.age * 45 : 235 * (p.life - p.age) / p.life;
    if (zc < 4) a = (int)(a * (zc - 1.2f) / 2.8f);
    int fog = (int)(256 * clampf((1 - zc / viewDist) / (1 - FOG_START), 0, 1));
    int base = p.kind == 2 ? 252 : (p.kind ? 242 : 236 - 120 * p.age / p.life);   // smoke greys as it ages
    int r = lerpi(dl.skyH[0], (base * dl.ground[0]) >> 8, fog), g = lerpi(dl.skyH[1], (base * dl.ground[1]) >> 8, fog), b = lerpi(dl.skyH[2], ((base + 8) * dl.ground[2]) >> 8, fog);
    int zz = (int)(zc * 2), cx = sx8 >> 8, cy = sy8 >> 8;
    if (rp < 1.2f) { if ((unsigned)cx < W && (unsigned)cy < H && zz < zb[cy * W + cx]) fb[cy * W + cx] = blend565(fb[cy * W + cx], r, g, b, a); continue; }
    int sz = max(1, (int)(rp * 0.95f)), half = sz / 2;
    uint32_t seed = (uint32_t)(k + 1) * 2654435761u ^ (p.life * 40503u);
    int n = p.kind == 2 ? 1 : (rp > 4 ? 4 : 3);
    for (int j = 0; j < n; j++) {                        // a centre block and a few around it
      int ox = j ? (int)(((seed >> (j * 5)) & 7) - 3.5f) * sz / 5 : 0, oy = j ? -(int)(((seed >> (j * 5 + 3)) & 3)) * sz / 4 : 0;
      int bs = j ? max(1, sz * (5 + (int)((seed >> (j * 7)) & 3)) / 8) : sz;
      smokeBlock(cx - half + ox, cy - half + oy, bs, zz, r, g, b, a * 4 / 5);
    }
  }
}

// Falling snow: flakes in a box around the camera, wrapped round as it moves; streaks when the
// camera is going fast
const int NUM_FLAKES = 110;
Flake flakes[NUM_FLAKES];

int32_t windX8 = 5, windY8 = 3;     // the wind, 1/256 cell per frame

void initSnow() {
  int32_t cx = camX - (JX0 << 8), cy = camY - (JY0 << 8), ch = (int32_t)(camH * 16);
  for (int k = 0; k < NUM_FLAKES; k++)
    flakes[k] = { cx + (int32_t)(esp_random() % (52 * 256)) - 26 * 256, cy + (int32_t)(esp_random() % (52 * 256)) - 26 * 256,
                  ch + (int32_t)(esp_random() % (60 * 16)) - 30 * 16, -1000, -1000 };
}

void updateSnow() {
  int32_t cx = camX - (JX0 << 8), cy = camY - (JY0 << 8), ch = (int32_t)(camH * 16);
  for (int k = 0; k < NUM_FLAKES; k++) {
    Flake &f = flakes[k];
    f.h16 -= 3 + (k & 3);
    f.x8 += windX8 * 4 + ((sin8[(uint8_t)(tick * 2 + k * 37)] - 128) >> 4);
    f.y8 += windY8 * 4 + ((sin8[(uint8_t)(tick * 3 + k * 71 + 64)] - 128) >> 4);
    if (f.x8 - cx > 26 * 256) f.x8 -= 52 * 256; else if (f.x8 - cx < -26 * 256) f.x8 += 52 * 256;
    if (f.y8 - cy > 26 * 256) f.y8 -= 52 * 256; else if (f.y8 - cy < -26 * 256) f.y8 += 52 * 256;
    if (f.h16 < ch - 30 * 16) f.h16 += 60 * 16; else if (f.h16 > ch + 30 * 16) f.h16 -= 60 * 16;
  }
}

void drawSnow() {
  int active = (NUM_FLAKES * dl.snow) >> 8;
  for (int k = 0; k < NUM_FLAKES; k++) {
    Flake &f = flakes[k];
    int32_t sx8, sy8, z8;
    if (k >= active || !projectI((JX0 << 8) + f.x8, (JY0 << 8) + f.y8, f.h16, sx8, sy8, z8) || z8 < 307 || z8 > 28 * 256) { f.sx = -1000; continue; }
    int x = sx8 >> 8, y = sy8 >> 8;
    int a = z8 < 8 * 256 ? 220 : 220 * (28 * 256 - z8) / (20 * 256);
    int zz = z8 >> 7;
    // in the headlamp's beam? (along it, and within the cone across and up and down)
    int lit = 0;
    int32_t bx = (JX0 << 8) + f.x8 - hlWX, by = (JY0 << 8) + f.y8 - hlWY;
    if (hlOn && bx > -16384 && bx < 16384 && by > -16384 && by < 16384) {
      int32_t along = (bx * hlFX + by * hlFY) >> 14;
      if (along > 128 && along < 40 * 256) {
        int32_t across = abs((bx * hlFY - by * hlFX) >> 14), up = abs(f.h16 - hlH16) * 8, cone = 150 + along / 5;
        if (across < cone && up < cone) lit = 256 - along * 256 / (40 * 256);
      }
    }
    int fr = 240, fg = 244, fbl = 255;
    if (lit) { fr = 255; fg = 238; fbl = 200; a = max(a, 120 + lit / 2); }
    int moved = abs(x - f.sx) + abs(y - f.sy);
    bool streak = !cutThisFrame && f.sx > -1000 && moved > 2 && moved < 40;
    if ((unsigned)x < W && (unsigned)y < H && zz < zb[y * W + x]) {
      if (streak) blendLine(f.sx, f.sy, x, y, fr, fg, fbl, a / 2);
      fb[y * W + x] = blend565(fb[y * W + x], fr, fg, fbl, a);
      if (z8 < 3.5f * 256 || (lit && z8 < 10 * 256)) for (int j = 1; j < 4; j++) {
        int xx = x + (j & 1), yy = y + (j >> 1);
        if ((unsigned)xx < W && (unsigned)yy < H) fb[yy * W + xx] = blend565(fb[yy * W + xx], fr, fg, fbl, a / 2);
      }
    }
    f.sx = x; f.sy = y;
  }
}

void blendLine(float x0, float y0, float x1, float y1, int r, int g, int b, int a) {
  int n = (int)max(fabsf(x1 - x0), fabsf(y1 - y0)) + 1;
  if (n > 120) return;
  int32_t x = (int32_t)(x0 * 65536), y = (int32_t)(y0 * 65536);
  int32_t dx = (int32_t)((x1 - x0) * 65536) / n, dy = (int32_t)((y1 - y0) * 65536) / n;
  for (int k = 0; k < n; k++, x += dx, y += dy) {
    int sx = x >> 16, sy = y >> 16;
    if ((unsigned)sx < W && (unsigned)sy < H) fb[sy * W + sx] = blend565(fb[sy * W + sx], r, g, b, a);
  }
}

// Lights that glow beyond their size: the headlamp seen from in front, and the star on the tree
void drawLights() {
  modelBasis(carPose[0]);
  int32_t x, y; float h, sx, sy, zc;
  modelPoint(2.75f, 0, 2.45f, x, y, h);
  if (shot.kind != SH_NOSE && shot.kind != SH_CAB && project(x, y, h, sx, sy, zc) && zc > 1.5f) {
    float dx = (x - camX) / 256.0f, dy = (y - camY) / 256.0f, d = sqrtf(dx * dx + dy * dy) + 0.01f;
    float hd = carPose[0].heading;
    float facing = -(dx * cosf(hd) + dy * sinf(hd)) / d;   // 1 = the lamp points straight at us
    if (facing > 0.15f) {
      float k = (facing - 0.15f) / 0.85f;
      int z8 = max(0, (int)(zc * 2) - 3);
      softDisc(sx, sy, 1.5f + 3.5f * k, z8, 255, 214, 140, (int)(210 * k));
      if (z8 < zb[clampi((int)sy, 0, H - 1) * W + clampi((int)sx, 0, W - 1)] + 2)
        blendLine(sx - 6 * k, sy, sx + 6 * k, sy, 255, 220, 150, (int)(110 * k));
    }
  }
  if (project(wx88(CITY_CX + 0.5f), wy88(0.5f), starH, sx, sy, zc) && zc < viewDist) {
    int tw = 200 + (sin8[(uint8_t)(tick * 5)] >> 3);
    softDisc(sx, sy, max(1.5f, 4 * KX / zc), (int)(zc * 2) - 4, 255, 215, 90, tw);
    px((int)sx, (int)sy, rgb(255, 250, 220));
  }
}

// ---------- sound ----------
// Two voices, each run note by note from its own esp_timer, so they keep time whatever the frame
// rate. The music voice plays tune.h (made from any MIDI file with tools/midi2tune.py): each note
// is struck and dies away a little, and long notes get a touch of vibrato. The train voice plays
// a three-chime whistle, the bell, chuffs in time with the driving wheels, the click of rail
// joints, the rush of air down the drop, brakes and steam.
// With a second buzzer on PIN_SFX the two play together. With one buzzer they share it: the
// whistle and bell pause the music for a moment, and the train's own sounds take the buzzer while
// the music is out (it drops out for the big moments, like a film score, if DUCK_FOR_ACTION).
// LEDC channels 0 and 2 are used because channels 0 and 1 share a timer, and so a frequency.
// Works with the Arduino-ESP32 core 2.x (LEDC channels) and 3.x (LEDC pins).
const int CH_MUSIC = 0, CH_TRAIN = 2;
esp_timer_handle_t musicTimer = nullptr, trainTimer = nullptr;
uint16_t noteHz[128];
uint8_t noteEnv[32];                     // how a note dies away, every 16 ms (/255)
volatile uint16_t musicPos = 0, noteT = 0;   // note, and ms into it
volatile bool noteGap = false;
volatile bool holdForSfx = false, musicDucked = false;   // reasons the music is paused
volatile bool musicIdle = true, trainIdle = true;    // timers not running
volatile uint8_t sfxKind = SFX_NONE;
volatile uint16_t sfxStep = 0;           // 2 ms steps into the whistle, bell...
volatile uint8_t chuffT = 0, chuffLen = 0, chuffStr = 0;   // the chuff now sounding (2 ms steps)
volatile bool chuffHiss = false;
volatile int16_t clickDelay[2] = { -1, -1 };   // rail-joint clicks to come (2 ms steps), -1 = none
volatile uint8_t clickT = 255;
volatile uint16_t clickHz = 3300;
volatile uint8_t windLevel = 0;
uint16_t lfsr = 0xACE1;
uint32_t voiceHz[2];

static inline uint16_t noise16() { lfsr = (lfsr >> 1) ^ (uint16_t)(-(int)(lfsr & 1) & 0xB400); return lfsr; }
static inline bool musicHeld() { return holdForSfx || musicDucked; }

// Set one voice's buzzer: frequency (Hz) and duty (of 1023; 0 = silent)
void voiceOut(int v, uint32_t hz, uint32_t duty) {
  if (PIN_BUZZER < 0) return;
  if (!TWO_BUZZERS) v = 0;
#if ESP_ARDUINO_VERSION_MAJOR >= 3
  int key = v ? PIN_SFX : PIN_BUZZER;
#else
  int key = v ? CH_TRAIN : CH_MUSIC;
#endif
  if (!hz || !duty) { ledcWrite(key, 0); return; }
  if (hz != voiceHz[v]) { ledcChangeFrequency(key, hz, 10); voiceHz[v] = hz; }
  ledcWrite(key, min(duty, (uint32_t)512));
}

// The music voice: one step of the current note (16 ms) or the short gap after it
void musicTick(void *) {
  if (musicHeld() || !MUSIC_ON) {                       // paused: stop here, carry on when released
    if (TWO_BUZZERS) voiceOut(0, 0, 0);
    musicIdle = true;
    return;
  }
  const TuneNote &n = TUNE[musicPos];
  uint32_t ms = max((uint32_t)n.ms, (uint32_t)20), gap = ms > 90 ? 18 : ms / 5, len = ms - gap;
  if (!noteGap) {
    uint32_t hz = n.note ? noteHz[n.note & 127] : 0;
    uint32_t duty = n.note ? (uint32_t)MUSIC_DUTY * noteEnv[min((uint32_t)(noteT >> 4), (uint32_t)31)] >> 8 : 0;
    if (MUSIC_VIBRATO && hz && noteT > 160 && len > 300)   // a touch of vibrato on long notes
      hz = (uint32_t)((int32_t)hz + (int32_t)hz * (sin8[(uint8_t)(noteT * 256 / 180)] - 128) / 30000);
    voiceOut(0, hz, duty);
    uint32_t step = min((uint32_t)16, len - noteT);
    noteT += step;
    if (noteT >= len) noteGap = true;
    esp_timer_start_once(musicTimer, step * 1000);
  } else {                                              // a short gap, so repeated notes are heard
    voiceOut(0, 0, 0);
    noteGap = false; noteT = 0;
    musicPos = (musicPos + 1) % TUNE_COUNT;
    esp_timer_start_once(musicTimer, gap * 1000);
  }
}

// Start the music again if nothing is holding it (from the top, when it comes back after a duck)
void musicResume(bool fromStart) {
  if (fromStart && musicIdle) { musicPos = 0; noteT = 0; noteGap = false; }
  if (!musicHeld() && musicIdle && musicTimer && MUSIC_ON) { musicIdle = false; esp_timer_start_once(musicTimer, 150000); }
}

// One 2 ms step of the whistle, bell, brakes or steam; false when it's finished
bool sfxStepNow(uint16_t st, uint32_t &hz, uint32_t &duty) {
  switch (sfxKind) {
    case SFX_WHISTLE: case SFX_TOOT: {                  // a three-chime steam whistle: the three notes
      static const uint16_t CHIME[3] = { 880, 1109, 1319 };   // in turn, 2 ms each, sound as a chord
      int len0 = sfxKind == SFX_WHISTLE ? 230 : 110, gap = 35, len1 = sfxKind == SFX_WHISTLE ? 560 : 130;
      int k, len;
      if (st < len0) { k = st; len = len0; }
      else if (st < len0 + gap) { hz = 0; duty = 0; return true; }
      else if (st < len0 + gap + len1) { k = st - len0 - gap; len = len1; }
      else return false;
      int bend = k < 50 ? 230 + k * 26 / 50 : 256;      // the pitch rises as the steam comes on,
      if (k > len - 50) bend -= (k - (len - 50)) * 12 / 50;   // sags as it shuts off,
      bend += (sin8[(uint8_t)(k * 3)] - 128) >> 6;      // and wavers a little
      hz = (uint32_t)CHIME[st % 3] * bend >> 8;
      int env = k < 25 ? k * 256 / 25 : (k > len - 40 ? (len - k) * 256 / 40 : 256);
      duty = (uint32_t)SFX_DUTY * env >> 8;
      return true;
    }
    case SFX_BELL: {                                    // the loco's bell: four strokes, each a bright
      const int PERIOD = 320;                           // strike (the overtone, 2.76 x) and then the
      if (st >= 4 * PERIOD) return false;               // note itself ringing down (one steady pitch:
      int k = st % PERIOD, e = max(0, 256 - k * 256 / 300);   // each pitch change re-times the PWM)
      e = e * e >> 8;
      hz = k < 5 ? 4330 : 1568;
      duty = (uint32_t)SFX_DUTY * (k < 5 ? 256 : e) >> 8;
      return true;
    }
    case SFX_SQUEAL: {                                  // brakes biting: a high, wavering squeal
      if (st >= 650) return false;
      hz = 2900 + (noise16() & 255) + (sin8[(uint8_t)(st * 5)] - 128) * 2;
      duty = (uint32_t)CHUFF_DUTY * (650 - st) / 1300;
      return true;
    }
    case SFX_HISS: {                                    // steam let off at the platform
      if (st >= 500) return false;
      hz = 1600 + (noise16() & 2047);
      duty = (uint32_t)CHUFF_DUTY * (500 - st) / 1000;
      return true;
    }
  }
  return false;
}

// The train voice: one 2 ms step. The whistle or bell comes first; otherwise a rail click, a
// chuff (a thump and a hiss of noise) or the rush of air.
void trainTick(void *) {
  uint32_t hz = 0, duty = 0;
  bool busy = false;
  if (sfxKind) {
    busy = sfxStepNow(sfxStep, hz, duty);
    if (busy) sfxStep++;
    else {
      sfxKind = SFX_NONE;
      if (holdForSfx) { holdForSfx = false; musicResume(false); }
    }
  }
  bool own = TWO_BUZZERS || musicDucked;                // sharing: the train only while the music is out
  if (!own) { chuffT = chuffLen; clickDelay[0] = clickDelay[1] = -1; windLevel = 0; }
  if (!busy && own) {
    for (int k = 0; k < 2; k++) {
      if (clickDelay[k] > 0) clickDelay[k]--;
      else if (clickDelay[k] == 0) { clickDelay[k] = -1; clickT = 0; }
    }
    if (clickT < 3) { hz = clickHz; duty = CHUFF_DUTY; clickT++; busy = true; }
    else if (chuffT < chuffLen) {
      int t = chuffT++;
      uint32_t d = (uint32_t)CHUFF_DUTY * chuffStr >> 8;
      if (t < 4 && !chuffHiss) { hz = 190 + (noise16() & 63); duty = d; }
      else { hz = (chuffHiss ? 2200 : 700) + (noise16() & 2047); duty = d * (chuffLen - t) / chuffLen; }
      busy = true;
    } else if (windLevel) { hz = 260 + (noise16() & 1023); duty = (uint32_t)CHUFF_DUTY * windLevel >> 9; busy = true; }
  }
  if (busy) voiceOut(1, hz, duty);
  else if (own) voiceOut(1, 0, 0);
  bool pending = sfxKind || chuffT < chuffLen || clickDelay[0] >= 0 || clickDelay[1] >= 0 || clickT < 3 || windLevel;
  if (busy || pending) esp_timer_start_once(trainTimer, 2000);
  else trainIdle = true;
}

static void trainWake() { if (trainTimer && trainIdle) { trainIdle = false; esp_timer_start_once(trainTimer, 500); } }
// Can the train's own sounds be heard right now?
static bool trainAudible() { return trainTimer && TRAIN_SOUNDS_ON && (TWO_BUZZERS || musicDucked); }

void playSfx(uint8_t kind) {
  if (kind == SFX_WHISTLE || kind == SFX_TOOT) whistleSteam = kind == SFX_WHISTLE ? 50 : 26;
  if (!trainTimer) return;
  sfxKind = kind; sfxStep = 0;
  if (!TWO_BUZZERS) holdForSfx = true;
  trainWake();
  static const char *NAMES[] = { "", "bell", "whistle", "toot toot", "brakes", "steam" };
  Serial.printf(">> %s\n", NAMES[kind]);
}
// A chuff (strength 0..255), or a short hiss of steam from the cylinders
void chuffSound(int strength, bool hiss) {
  if (!trainAudible()) return;
  chuffLen = hiss ? 16 : 10 + strength / 14;            // 36 .. 68 ms
  chuffStr = strength; chuffHiss = hiss; chuffT = 0;
  trainWake();
}
// The two clicks of a rail joint (front and back of the bogie, gapMs apart); hollow on a trestle
void railClicks(int gapMs, bool hollow) {
  if (!trainAudible()) return;
  clickHz = hollow ? 1400 : 3300;
  clickDelay[0] = 0; clickDelay[1] = gapMs / 2;
  trainWake();
}
void setWind(int level) {
  windLevel = trainAudible() ? level : 0;
  if (windLevel) trainWake();
}
void duckMusic(bool duck) {
  if (duck == musicDucked) return;
  musicDucked = duck;
  if (!duck) musicResume(true);                       // the music comes back in from the top
}

void soundBegin() {
  for (int n = 0; n < 128; n++) noteHz[n] = (uint16_t)min(20000.0f, 440.0f * powf(2.0f, (n - 69) / 12.0f) + 0.5f);
  for (int i = 0; i < 32; i++) noteEnv[i] = (uint8_t)min(255.0f, 255 * (0.55f + 0.45f * expf(-i * 16 / 260.0f)));
  if (!SOUND_ON || PIN_BUZZER < 0) return;
#if ESP_ARDUINO_VERSION_MAJOR >= 3
  ledcAttachChannel(PIN_BUZZER, 2000, 10, CH_MUSIC);
  if (TWO_BUZZERS) ledcAttachChannel(PIN_SFX, 2000, 10, CH_TRAIN);
#else
  ledcSetup(CH_MUSIC, 2000, 10);
  ledcAttachPin(PIN_BUZZER, CH_MUSIC);
  if (TWO_BUZZERS) { ledcSetup(CH_TRAIN, 2000, 10); ledcAttachPin(PIN_SFX, CH_TRAIN); }
#endif
  voiceOut(0, 0, 0);
  if (TWO_BUZZERS) voiceOut(1, 0, 0);
  esp_timer_create_args_t args = {};
  args.callback = musicTick;
  args.name = "music";
  if (esp_timer_create(&args, &musicTimer) != ESP_OK) musicTimer = nullptr;
  args.callback = trainTick;
  args.name = "train";
  if (esp_timer_create(&args, &trainTimer) != ESP_OK) trainTimer = nullptr;
  if (musicTimer && MUSIC_ON) { musicIdle = false; esp_timer_start_once(musicTimer, 300000); }
  Serial.printf("Music: %s, %d notes. Train sounds on %s\n", TUNE_NAME, (int)TUNE_COUNT,
                TWO_BUZZERS ? "their own buzzer" : "the music's buzzer");
}

// ---------- title screen ----------
// The loco turns under a spotlight in the snow, headlamp blazing, with the name. Press BOOT
// (or wait) to board.
bool buttonPressed() { return digitalRead(PIN_BTN) == LOW; }

void titleScreen() {
  pinMode(PIN_BTN, INPUT_PULLUP);
  shear = 0; horizonY = 25;
  camA = 0; updateCamera();
  int32_t ox = wx88(0), oy = wy88(0);
  camX = ox - (int32_t)(9.0f * 256); camY = oy; camH = 105;
  camPX = relX(camX); camPY = relY(camY);
  for (int c = 0; c < 3; c++) { dl.skyH[c] = 0; dl.ground[c] = 256; }
  viewDist = ZFAR;
  uint32_t next = millis();
  for (int f = 0; f < 165; f++) {
    tick++;
    memset(fb, 0, sizeof(fb));
    memset(zb, 255, sizeof(zb));
    for (int i = 0; i < W; i++) ybuf[i] = H;
    int spot[3] = { 42, 50, 74 };
    skyBlob(32 * 16, 41 * 16, 28 * 16, 6 * 16, spot, spot, 220);
    carPose[0] = { ox, oy, 100, 0.75f + f * 0.03f, 0, 0 };
    wheelAng = f * 0.22f;
    nearZ = 0.45f;
    cameraFix();
    drawModel(&LOCO, carPose[0], 256, 256, 255, 255, true);
    nearZ = 1.0f;
    drawLights();
    for (int k = 0; k < 36; k++) {                       // snow
      int x = (int)(k * 37 + 3 * sinf(f * 0.05f + k)) & 63, y = (int)(k * 23 + f * (0.4f + 0.1f * (k & 3))) & 63;
      fb[y * W + x] = blend565(fb[y * W + x], 230, 236, 255, 150 + (k & 3) * 25);
    }
    drawTextOutlined((W - textWidth("NORTH POLE")) / 2, 2, "NORTH POLE", rgb(255, 205, 90));
    if (f > 20) drawTextOutlined((W - textWidth("EXPRESS")) / 2, 55, "EXPRESS", rgb(235, 240, 255));
    blit();
    if (f > 15 && buttonPressed()) break;
    next += FRAME_MS;
    while ((int32_t)(millis() - next) < 0) delay(1);
  }
}

// ---------- setup and main loop ----------
void buildTables() {
  for (int i = 0; i < 256; i++) sin8[i] = 128 + 127.0f * sinf(i * 6.2831853f / 256.0f);
  for (int i = 0; i < 32; i++) { float f = i / 32.0f; smooth32[i] = (uint8_t)min(255.0f, 256 * f * f * (3 - 2 * f)); }
  buildMatLit();
  buildRenderTables();
  buildModelQ(LOCO); buildModelQ(TENDER); buildModelQ(COACH);
  carOffset[0] = 0;
  for (int k = 1; k < NUM_CARS; k++) carOffset[k] = carOffset[k - 1] + TRAIN[k - 1]->halfLen + 0.45f + TRAIN[k]->halfLen;
}

int fadeIn = 0;

// A new world and a new journey, starting at the station (or START_AT, the first time)
void newJourney(bool first) {
  memset(fb, 0, sizeof(fb));
  drawTextOutlined((W - textWidth("ALL ABOARD")) / 2, 28, "ALL ABOARD", rgb(255, 205, 90));
  blit();
  worldSeed = esp_random();
  randomSeed(worldSeed);
  for (int k = 0; k < 8; k++) { seedOX[k] = random(0, 30000); seedOY[k] = random(0, 30000); cacheIX[k] = INT32_MIN; }
  for (int s = 0; s < RC_N; s++) rcTag[s] = INT32_MIN;
  trackPh1 = random(0, 628) / 100.0f; trackPh2 = random(0, 628) / 100.0f;
  sidePh = random(0, 628) / 100.0f; skidPh = random(0, 628) / 100.0f;
  for (int i = 0; i < NUM_STARS; i++) {
    starAz[i] = random(0, 6283) / 1000.0f;
    starEl[i] = random(0, 40);
    starTw[i] = random(256);
    starHue[i] = random(3);
  }
  makeClouds();
  float wind = random(0, 628) / 100.0f;
  windX = 0.02f * cosf(wind); windY = 0.02f * sinf(wind);
  windX8 = (int32_t)(windX * 256); windY8 = (int32_t)(windY * 256);
  moonPhase = 0.36f + random(0, 28) / 100.0f;
  starH = terrain(JX0 + CITY_CX, JY0, nullptr) + 3;      // (before the map: it clears the line cache)
  for (int s = 0; s < RC_N; s++) rcTag[s] = INT32_MIN;

  locoR = R_START + (first ? START_AT : 0);
  trainState = locoR > R_START + 1 ? TS_RUN : TS_WAIT;
  stateFrames = 0;
  float slopeG = (gradeAt(locoR + 1) - gradeAt(locoR - 1)) * 0.5f;
  locoV = trainState == TS_RUN ? (locoR >= R_EDGE && locoR < R_BOTTOM ? 0.6f : targetSpeed(locoR, slopeG)) : 0;
  locoDrift = locoRoll = 0;
  eventsDone = 0;
  if (locoR > R_CREST) eventsDone |= EV_CREST | EV_DROP;
  if (locoR > R_ICE_END) eventsDone |= EV_TRACK;
  placeLoco();
  prefillCrumbs();
  placeCars();
  for (int k = 0; k < NUM_PUFFS; k++) puffs[k].used = false;
  beats = 0;
  shot = {}; shot.kind = SH_NONE; shotCut = true;
  letterbox = 0;
  updateLight(true);

  uint32_t t0 = millis();
  mapTarget(mapOX, mapOY);
  for (int y = mapOY; y < mapOY + MAP_N; y++) genRow(y, y > mapOY);
  Serial.printf("World seed %08lX, map generated in %lu ms, starting %d cells along\n", (unsigned long)worldSeed,
                (unsigned long)(millis() - t0), (int)(locoR - R_START));
  director();
  shotCamera();
  cameraFix();
  initSnow();
  for (int f = 0; f < 16; f++) buildFogLevel(f);
  revealSteps = 0;
  fadeIn = 30;
}

void setup() {
  if (CAPTURE_FRAMES) Serial.setTxBufferSize(16384);   // room for a whole frame
  Serial.begin(115200);
  delay(1000);
  SPI.begin(PIN_SCK, -1, PIN_MOSI, -1);
  oled.begin(PIN_DC, PIN_RES, PIN_CS, SPI, SPI_HZ);
  oled.setRemapColorDepth(false, true, false, true, true, SSD1357_COLOR_MODE_65k);  // fixes red/blue swap
  dmaInit();
  memset(fb, 0, sizeof(fb));
  blit();
  Serial.println("\nNorth Pole Express");
  buildTables();
  memset(ssZ, 0xFF, sizeof(ssZ));
  soundBegin();
  titleScreen();
  newJourney(true);
}

// BOOT changes the camera: director, cab, chase, nose
void readButton() {
  static int was = -1;
  bool now = buttonPressed();
  if (was < 0) was = now;                              // (still held from skipping the title)
  if (now && !was) {
    viewMode = (viewMode + 1) % 4;
    labelFrames = 60;
    shot.kind = SH_NONE;
    Serial.printf(">> view: %s\n", VIEW_LABEL[viewMode]);
  }
  was = now;
}

// Letterbox bars for the big moments, the camera label, fades in and out; in the cab, the glow of
// the firebox flickering up from below
void drawOverlays() {
  if (shot.kind == SH_CAB) {
    int flick = 150 + (sin8[(uint8_t)(tick * 13)] >> 2) + (sin8[(uint8_t)(tick * 7 + 90)] >> 3) - 48;
    for (int y = H - 16; y < H; y++)
      for (int x = 0; x < 24; x++) {
        int d2 = x * x + (H - 1 - y) * (H - 1 - y) * 2;   // from the bottom left corner
        if (d2 >= 576) continue;
        fb[y * W + x] = blend565(fb[y * W + x], 255, 120, 40, (flick * (576 - d2) / 576) >> 1);
      }
  }
  letterbox += clampf(letterboxWant - letterbox, -0.15f, 0.15f);
  int lb = (int)(letterbox + 0.5f);
  if (lb > 0) {
    memset(fb, 0, lb * W * 2);
    memset(fb + (H - lb) * W, 0, lb * W * 2);
  }
  if (labelFrames > 0) { labelFrames--; drawTextOutlined(2, lb + 2, VIEW_LABEL[viewMode], rgb(255, 215, 120)); }
  int fade = 0;
  if (fadeIn > 0) fade = fadeIn-- * 256 / 30;
  if (trainState == TS_FADE) fade = min(256, stateFrames * 256 / 45);
  if (fade > 0) {
    int k = 256 - fade;
    for (int i = 0; i < W * H; i++) {
      uint16_t c = fb[i];
      fb[i] = ((((c >> 11) * k) >> 8) << 11) | (((((c >> 5) & 63) * k) >> 8) << 5) | (((c & 31) * k) >> 8);
    }
  }
}

// Timing report: averages and worst case over the last REPORT_FRAMES frames
const int REPORT_FRAMES = 60;
uint32_t sumSim = 0, sumGen = 0, sumDraw = 0, sumBlit = 0, maxTotal = 0, framesLate = 0;
uint32_t sumTer = 0, sumSky = 0, sumObj = 0;
int reportCount = 0;
uint8_t lastAct = 255;

void loop() {
  static uint32_t nextFrame = 0;
  uint32_t now = millis();
  if ((int32_t)(now - nextFrame) < 0) return;
  nextFrame += FRAME_MS;
  if ((int32_t)(now - nextFrame) > (int32_t)FRAME_MS) { nextFrame = now + FRAME_MS; framesLate++; }   // fell behind: resync

  uint32_t t0 = micros();
  tick++;
  readButton();
  updateLight(false);
  buildFogLevel(fogLevelNext);                 // one fog level per frame: the palette follows the
  fogLevelNext = (fogLevelNext + 1) & 15;      // light with half a second's lag
  updateTrain();
  director();
  shotCamera();
  uint32_t t1 = micros();
  int tox, toy;
  mapTarget(tox, toy);
  int lag = max(abs(tox - mapOX), abs(toy - mapOY));
  streamMap(tox, toy, lag > 40 ? 3 : (lag > 16 ? 2 : 1));
  updatePuffs();
  updateSnow();
  uint32_t t2 = micros();

  shear = -tanf(camRoll);
  cameraFix();
  viewDist = safeView();
  buildFogTab();
  if (revealSteps < numSteps) revealSteps += 3;
  setupHeadlight();
  uint32_t tA = micros();
  renderTerrain();
  uint32_t tB = micros();
  drawSky();
  uint32_t tC = micros();
  drawTrestles();
  drawFences();
  drawWindowLight();
  drawTrain();
  drawLights();
  drawPuffs();
  drawSnow();
  drawOverlays();
  uint32_t t3 = micros();
  sumTer += tB - tA; sumSky += tC - tB; sumObj += t3 - tC;
  blit();
  uint32_t t4 = micros();
  if (trainState == TS_FADE && stateFrames > 45) newJourney(false);

  sumSim += t1 - t0; sumGen += t2 - t1; sumDraw += t3 - t2; sumBlit += t4 - t3;
  maxTotal = max(maxTotal, t4 - t0);
  Act act = actAt(locoR);
  if (act != lastAct) { Serial.printf(">> %s\n", ACT_NAME[act]); lastAct = act; }
  if (++reportCount >= REPORT_FRAMES) {
    float n = REPORT_FRAMES * 1000.0f;
    Serial.printf("%s r %d v %.2f | frame: sim %.2f gen %.2f draw %.2f blit %.2f = %.2f ms avg, %.2f max (budget %lu) late %lu | %s view %d\n",
                  ACT_NAME[act], (int)(locoR - R_START), locoV, sumSim / n, sumGen / n, sumDraw / n, sumBlit / n,
                  (sumSim + sumGen + sumDraw + sumBlit) / n, maxTotal / 1000.0f, (unsigned long)FRAME_MS,
                  (unsigned long)framesLate, shot.kind < SH_NONE ? SHOT_NAME[shot.kind] : "-", (int)viewDist);
    Serial.printf("      draw = terrain %.2f + sky %.2f + train/smoke/snow %.2f ms\n", sumTer / n, sumSky / n, sumObj / n);
    sumTer = sumSky = sumObj = 0;
    sumSim = sumGen = sumDraw = sumBlit = maxTotal = 0;
    framesLate = 0;
    reportCount = 0;
  }
}
