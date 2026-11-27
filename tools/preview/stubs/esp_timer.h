// Host stand-in for esp_timer: one-shot timers fired by the simulated clock (host_rt.h)
#pragma once
#include <Arduino.h>
#include <driver/spi_master.h>
typedef void (*esp_timer_cb_t)(void *arg);
typedef enum { ESP_TIMER_TASK } esp_timer_dispatch_t;
typedef struct { esp_timer_cb_t callback; void *arg; esp_timer_dispatch_t dispatch_method; const char *name; bool skip_unhandled_events; } esp_timer_create_args_t;
struct esp_timer { esp_timer_cb_t cb; void *arg; uint64_t due; bool armed; };
typedef esp_timer *esp_timer_handle_t;
esp_err_t esp_timer_create(const esp_timer_create_args_t *args, esp_timer_handle_t *out);
esp_err_t esp_timer_start_once(esp_timer_handle_t t, uint64_t us);
esp_err_t esp_timer_stop(esp_timer_handle_t t);
inline int64_t esp_timer_get_time() { return (int64_t)g_hostUs; }
