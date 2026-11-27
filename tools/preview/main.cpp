// Runs the sketch on the PC with a simulated clock and records what it shows and plays.
//   preview --frames 900 --capture out.bin --tones out.tones [--frametimes t.txt] [--seed 7] [--press 4000,9000]
#include "host_rt.h"
#include "protos.h"
#include SKETCH_FILE

int main(int argc, char **argv) {
  long frames = 300;
  bool quiet = false;
  for (int i = 1; i < argc; i++) {
    std::string a = argv[i];
    auto next = [&]() { return i + 1 < argc ? std::string(argv[++i]) : std::string(); };
    if (a == "--frames") frames = atol(next().c_str());
    else if (a == "--capture") g_capture = fopen(next().c_str(), "wb");
    else if (a == "--tones") g_tones = fopen(next().c_str(), "w");
    else if (a == "--frametimes") g_frameTimes = fopen(next().c_str(), "w");
    else if (a == "--seed") g_hostRng.seed(atol(next().c_str()));
    else if (a == "--quiet") quiet = true;
    else if (a == "--press") {                       // comma separated times (ms) to tap BOOT
      std::string s = next(); size_t p = 0;
      while (p < s.size()) { size_t q = s.find(',', p); if (q == std::string::npos) q = s.size();
        uint64_t t = atoll(s.substr(p, q - p).c_str()) * 1000; g_presses.push_back({ t, t + 120000 }); p = q + 1; }
    }
  }
  Serial.quiet = quiet;
  setup();
  long startFrames = g_framesWritten;
  double busy = 0; long timed = 0;
  while (g_framesWritten - startFrames < frames) {
    long before = g_framesWritten;
    auto t0 = std::chrono::steady_clock::now();
    loop();
    auto t1 = std::chrono::steady_clock::now();
    if (g_framesWritten != before) { busy += std::chrono::duration<double, std::micro>(t1 - t0).count(); timed++; }
    hostAdvance(1000);
  }
  if (g_capture) fclose(g_capture);
  if (g_tones) fclose(g_tones);
  if (g_frameTimes) fclose(g_frameTimes);
  fprintf(stderr, "HOST: %ld frames, %.1f us of host CPU per frame (loop only), sim time %.1f s\n",
          timed, timed ? busy / timed : 0.0, g_hostUs / 1e6);
  return 0;
}
