// Host stand-in: the SPI driver "fails" to start, so the sketch falls back to oled.write_ram,
// which the preview recorder captures.
#pragma once
#include <Arduino.h>
typedef int esp_err_t;
#define ESP_OK 0
#define ESP_FAIL -1
#define portMAX_DELAY 0xFFFFFFFFu
#define SPI2_HOST 1
#define SPI_DMA_CH_AUTO 3
#define SPI_TRANS_USE_TXDATA 4
typedef struct { int mosi_io_num, miso_io_num, sclk_io_num, quadwp_io_num, quadhd_io_num, max_transfer_sz; } spi_bus_config_t;
struct spi_transaction_t;
typedef void (*transaction_cb_t)(spi_transaction_t *);
typedef struct { int clock_speed_hz, mode, spics_io_num, queue_size; transaction_cb_t pre_cb; } spi_device_interface_config_t;
struct spi_transaction_t { uint32_t flags; size_t length; void *user; const void *tx_buffer; uint8_t tx_data[4]; };
typedef struct spi_device_t *spi_device_handle_t;
inline esp_err_t spi_bus_initialize(int, const spi_bus_config_t *, int) { return ESP_FAIL; }
inline esp_err_t spi_bus_add_device(int, const spi_device_interface_config_t *, spi_device_handle_t *h) { *h = nullptr; return ESP_FAIL; }
inline esp_err_t spi_device_polling_transmit(spi_device_handle_t, spi_transaction_t *) { return ESP_OK; }
inline esp_err_t spi_device_queue_trans(spi_device_handle_t, spi_transaction_t *, uint32_t) { return ESP_OK; }
inline esp_err_t spi_device_get_trans_result(spi_device_handle_t, spi_transaction_t **, uint32_t) { return ESP_OK; }
