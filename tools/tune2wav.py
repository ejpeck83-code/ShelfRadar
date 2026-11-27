"""Listen to tune.h on the PC: renders it as a square wave, like the buzzer plays it.

    python tools/tune2wav.py tune.h tune.wav [--loops 1]
"""
import argparse
import math
import re
import struct
import wave

RATE = 22050


def square(out, hz, ms, amp):
    n = int(RATE * ms / 1000)
    if not hz:
        out.extend([0] * n)
        return
    period = RATE / hz
    for k in range(n):
        out.append(amp if (k % period) < period / 2 else -amp)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("tune")
    ap.add_argument("wav")
    ap.add_argument("--loops", type=int, default=1)
    a = ap.parse_args()
    notes = [(int(n), int(ms)) for n, ms in re.findall(r"\{(\d+),(\d+)\}", open(a.tune).read())]
    out = []
    for _ in range(a.loops):
        for n, ms in notes:
            ms = max(ms, 20)
            gap = 18 if ms > 90 else ms // 5      # the same short gap the sketch leaves between notes
            hz = 440 * 2 ** ((n - 69) / 12) if n else 0
            square(out, hz, ms - gap, 6000)
            square(out, 0, gap, 0)
    with wave.open(a.wav, "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(RATE)
        w.writeframes(struct.pack(f"<{len(out)}h", *out))
    print(f"wrote {a.wav}: {len(notes)} notes, {len(out) / RATE:.0f} s")


if __name__ == "__main__":
    main()
