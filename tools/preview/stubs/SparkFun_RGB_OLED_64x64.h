// Host stand-in for the SparkFun RGB OLED 64x64 library: frames written to the display RAM are
// handed to the preview recorder.
#pragma once
#include <Arduino.h>
#include <SPI.h>
#define OLED_64x64_START_ROW 0x00
#define OLED_64x64_START_COL 0x20
#define OLED_64x64_STOP_ROW 0x3F
#define OLED_64x64_STOP_COL 0x5F
#define SSD1357_COLOR_MODE_65k 0x01
void hostFrame(const uint8_t *data, int size);
class RGB_OLED_64x64 {
 public:
  void begin(uint8_t, uint8_t, uint8_t, SPIClass &, uint32_t) {}
  void setRemapColorDepth(bool, bool, bool, bool, bool, uint8_t) {}
  void write_ram(uint8_t *pdata, uint8_t, uint8_t, uint8_t, uint8_t, uint16_t size) { hostFrame(pdata, size); }
};
