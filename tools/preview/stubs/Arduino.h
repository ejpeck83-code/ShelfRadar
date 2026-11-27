// Host stand-in for the Arduino-ESP32 core, just enough to build and run the sketch on a PC.
// Time is simulated (hostAdvance), frames and buzzer notes are recorded by host_rt.h.
#pragma once
#include <cstdint>
#include <cstddef>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <cmath>
#include <cstdarg>
#include <algorithm>
#include <random>

using std::min;
using std::max;
using std::abs;

// CHECK_IDF5_TYPES: make int32_t/uint32_t 'long' as in ESP-IDF 5 (Arduino-ESP32 core 3.x), to
// catch min()/max() calls that mix int and int32_t. Compile-only: long is 64 bits on the PC.
#ifdef CHECK_IDF5_TYPES
typedef long idf5_int32_t;
typedef unsigned long idf5_uint32_t;
#define int32_t idf5_int32_t
#define uint32_t idf5_uint32_t
#endif

#ifdef CORE2                      // build as Arduino-ESP32 core 2.x (channel-based LEDC)
#define ESP_ARDUINO_VERSION_MAJOR 2
#else
#define ESP_ARDUINO_VERSION_MAJOR 3
#endif
#define PI 3.1415926535897932384626433832795
#define HALF_PI 1.5707963267948966192313216916398
#define TWO_PI 6.283185307179586476925286766559
#define DEG_TO_RAD 0.017453292519943295769236907684886
#define constrain(amt, low, high) ((amt) < (low) ? (low) : ((amt) > (high) ? (high) : (amt)))
#define PROGMEM
#define IRAM_ATTR
#define DMA_ATTR
#define pgm_read_byte(p) (*(const uint8_t *)(p))
#define INPUT 0x01
#define OUTPUT 0x03
#define INPUT_PULLUP 0x05
#define LOW 0
#define HIGH 1
typedef uint8_t byte;
typedef bool boolean;

// ---- simulated clock and host hooks (defined in host_rt.h) ----
extern uint64_t g_hostUs;
void hostAdvance(uint64_t us);          // moves time on, firing any due esp_timer callbacks
void hostTone(int pin, uint32_t hz, uint32_t duty);
int hostButton(int pin);

inline unsigned long millis() { return (unsigned long)(g_hostUs / 1000); }
// micros() is real host time, so the sketch's own timing report shows where the CPU goes
// (frame pacing uses millis(), which is simulated)
unsigned long hostRealMicros();
inline unsigned long micros() { return hostRealMicros(); }
inline void delay(unsigned long ms) { hostAdvance((uint64_t)ms * 1000); }
inline void delayMicroseconds(unsigned int us) { hostAdvance(us); }
inline void pinMode(int, int) {}
inline void digitalWrite(int, int) {}
inline int digitalRead(int pin) { return hostButton(pin); }

extern std::mt19937 g_hostRng;
inline uint32_t esp_random() { return (uint32_t)g_hostRng(); }
inline void randomSeed(unsigned long s) { g_hostRng.seed((uint32_t)s); }
inline long random(long hi) { return hi <= 0 ? 0 : (long)(g_hostRng() % (uint32_t)hi); }
inline long random(long lo, long hi) { return hi <= lo ? lo : lo + (long)(g_hostRng() % (uint32_t)(hi - lo)); }

#if ESP_ARDUINO_VERSION_MAJOR < 3
// LEDC, Arduino-ESP32 2.x style (channel based; the preview treats channel 0 as the buzzer)
extern uint32_t g_ledcFreq[64];
inline uint32_t ledcSetup(uint8_t ch, uint32_t freq, uint8_t) { g_ledcFreq[ch & 63] = freq; return freq; }
inline void ledcAttachPin(uint8_t, uint8_t) {}
inline uint32_t ledcChangeFrequency(uint8_t ch, uint32_t freq, uint8_t) { g_ledcFreq[ch & 63] = freq; return freq; }
inline void ledcWrite(uint8_t ch, uint32_t duty) { hostTone(ch, g_ledcFreq[ch & 63], duty); }
#else
// LEDC, Arduino-ESP32 3.x style (pin based)
inline bool ledcAttach(uint8_t pin, uint32_t freq, uint8_t) { hostTone(pin, freq, 0); return true; }
inline bool ledcAttachChannel(uint8_t pin, uint32_t freq, uint8_t, uint8_t) { hostTone(pin, freq, 0); return true; }
extern uint32_t g_ledcFreq[64];
inline uint32_t ledcChangeFrequency(uint8_t pin, uint32_t freq, uint8_t) { g_ledcFreq[pin & 63] = freq; return freq; }
inline bool ledcWrite(uint8_t pin, uint32_t duty) { hostTone(pin, g_ledcFreq[pin & 63], duty); return true; }
inline uint32_t ledcWriteTone(uint8_t pin, uint32_t freq) { g_ledcFreq[pin & 63] = freq; hostTone(pin, freq, freq ? 512 : 0); return freq; }
#endif

extern long g_framesWritten;
class HostSerial {
 public:
  bool quiet = false;
  void begin(unsigned long) {}
  void setTxBufferSize(size_t) {}
  __attribute__((format(printf, 2, 3))) int printf(const char *fmt, ...) {
    if (quiet) return 0;
    if (fmt[0] == '>') fprintf(stderr, "[f%ld] ", g_framesWritten);   // frame number on story events
    va_list ap; va_start(ap, fmt); int n = vfprintf(stderr, fmt, ap); va_end(ap); return n;
  }
  void println(const char *s = "") { if (!quiet) fprintf(stderr, s[0] == '>' ? "[f%ld] %s\n" : "%.0ld%s\n", s[0] == '>' ? g_framesWritten : 0L, s); }
  void print(const char *s) { if (!quiet) fputs(s, stderr); }
  size_t write(const uint8_t *, size_t n) { return n; }
};
extern HostSerial Serial;
