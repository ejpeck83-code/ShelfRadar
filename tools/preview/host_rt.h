// The host runtime behind the stubs: simulated clock, esp_timer dispatch, and recorders for
// frames (same "VFRM" + RGB565 format as the device's USB capture) and buzzer notes.
#pragma once
#include <Arduino.h>
#include <esp_timer.h>
#include <SPI.h>
#include <SparkFun_RGB_OLED_64x64.h>
#include <vector>
#include <chrono>

uint64_t g_hostUs = 0;
std::mt19937 g_hostRng(12345);
uint32_t g_ledcFreq[64];
HostSerial Serial;
SPIClass SPI;

FILE *g_capture = nullptr, *g_tones = nullptr, *g_frameTimes = nullptr;
unsigned long hostRealMicros() {
  static auto t0 = std::chrono::steady_clock::now();
  return (unsigned long)std::chrono::duration_cast<std::chrono::microseconds>(std::chrono::steady_clock::now() - t0).count();
}
long g_framesWritten = 0;
std::vector<std::pair<uint64_t, uint64_t>> g_presses;   // button held between these times (us)

void hostFrame(const uint8_t *data, int size) {
  if (g_capture) { fwrite("VFRM", 1, 4, g_capture); fwrite(data, 1, size, g_capture); }
  if (g_frameTimes) fprintf(g_frameTimes, "%llu\n", (unsigned long long)g_hostUs);
  g_framesWritten++;
}
void hostTone(int pin, uint32_t hz, uint32_t duty) {
  if (g_tones) fprintf(g_tones, "%llu %d %lu %lu\n", (unsigned long long)g_hostUs, pin, (unsigned long)hz, (unsigned long)duty);
}
int hostButton(int) {
  for (auto &p : g_presses) if (g_hostUs >= p.first && g_hostUs < p.second) return LOW;
  return HIGH;
}

std::vector<esp_timer *> g_timers;
esp_err_t esp_timer_create(const esp_timer_create_args_t *a, esp_timer_handle_t *out) {
  esp_timer *t = new esp_timer{ a->callback, a->arg, 0, false };
  g_timers.push_back(t);
  *out = t;
  return ESP_OK;
}
esp_err_t esp_timer_start_once(esp_timer_handle_t t, uint64_t us) {
  if (t->armed) return -2;                                  // ESP_ERR_INVALID_STATE, like the real one
  t->due = g_hostUs + us; t->armed = true; return ESP_OK;
}
esp_err_t esp_timer_stop(esp_timer_handle_t t) { if (!t->armed) return -2; t->armed = false; return ESP_OK; }

void hostAdvance(uint64_t us) {
  uint64_t end = g_hostUs + us;
  for (;;) {
    esp_timer *next = nullptr;
    for (auto *t : g_timers) if (t->armed && t->due <= end && (!next || t->due < next->due)) next = t;
    if (!next) break;
    if (next->due > g_hostUs) g_hostUs = next->due;
    next->armed = false;
    next->cb(next->arg);
  }
  g_hostUs = end;
}
