"""Render the buzzer log from the PC preview (preview --tones log.txt) to a WAV file, mixing the
music buzzer and the train buzzer (if there is one) as the sketch drives them.

    python tones2wav.py log.txt out.wav --start-ms 0 --length-s 60
"""
import argparse
import struct
import wave

RATE = 22050


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("log")
    ap.add_argument("wav")
    ap.add_argument("--start-ms", type=float, default=0)
    ap.add_argument("--length-s", type=float, default=None)
    a = ap.parse_args()
    ev = []
    for line in open(a.log):
        t, pin, hz, duty = line.split()
        ev.append((int(t) / 1e6, int(pin), int(hz), int(duty)))
    end = ev[-1][0] if ev else 0
    t0 = a.start_ms / 1000
    t1 = t0 + a.length_s if a.length_s else end
    n = int((t1 - t0) * RATE)
    out = [0] * n
    state = {}                         # pin -> [hz, duty, phase]
    k = 0
    while k < len(ev) and ev[k][0] <= t0:          # the state at the start
        state[ev[k][1]] = [ev[k][2], ev[k][3], state.get(ev[k][1], [0, 0, 0.0])[2]]
        k += 1
    for i in range(n):
        t = t0 + i / RATE
        while k < len(ev) and ev[k][0] <= t:
            _, pin, hz, duty = ev[k]
            st = state.setdefault(pin, [0, 0, 0.0])
            st[0], st[1] = hz, duty
            k += 1
        v = 0
        for st in state.values():
            hz, duty = st[0], min(st[1], 512)
            if hz and duty:
                st[2] = (st[2] + hz / RATE) % 1.0
                amp = 2500 + 6000 * duty / 512            # a piezo gets louder towards 50% duty
                v += amp if st[2] < duty / 1024 else -amp
        out[i] = max(-32767, min(32767, int(v)))
    with wave.open(a.wav, "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(RATE)
        w.writeframes(struct.pack(f"<{n}h", *out))
    print(f"wrote {a.wav}: {n / RATE:.1f} s")


if __name__ == "__main__":
    main()
