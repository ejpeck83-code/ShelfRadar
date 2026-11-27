"""Turn a MIDI file into tune.h, the music North Pole Express plays on its buzzer.

A piezo buzzer plays one note at a time, so this picks the melody out of the MIDI file (the
highest note sounding at each moment, from the part that looks most like a tune), moves it into
the octaves a piezo plays loudest, and writes it as a list of (note, milliseconds).

    python tools/midi2tune.py song.mid                 # writes tune.h next to the sketch
    python tools/midi2tune.py song.mid --list          # show the parts in the file
    python tools/midi2tune.py song.mid --track 2       # use that part for the melody
    python tools/midi2tune.py song.mid --channel 1     # ...or that MIDI channel
    python tools/midi2tune.py song.mid --all           # use every part (top note wins)
    python tools/midi2tune.py song.mid --shift 0       # keep the original octave
    python tools/midi2tune.py song.mid --tempo 1.1     # 10% faster
    python tools/midi2tune.py --default                # the built-in tune (Jingle Bells, swung)

Then build and upload the sketch again. Only Python 3 is needed (no extra packages).
Listen to the result first with: python tools/tune2wav.py tune.h tune.wav
"""
import argparse
import os
import re
import struct
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
DEFAULT_OUT = os.path.join(HERE, "..", "tune.h")
TARGET_MEDIAN = 83          # B5, about 990 Hz: piezos are loud and clear from here up
LOWEST, HIGHEST = 55, 108   # notes outside this range are folded in by octaves


# ---------- reading MIDI ----------
def read_vlq(data, i):
    v = 0
    while True:
        b = data[i]
        i += 1
        v = (v << 7) | (b & 0x7F)
        if not b & 0x80:
            return v, i


def parse_midi(path):
    data = open(path, "rb").read()
    if data[:4] != b"MThd":
        sys.exit(f"{path} is not a MIDI file")
    hlen, fmt, ntrks, division = struct.unpack(">IHHH", data[4:14])
    if division & 0x8000:
        sys.exit("SMPTE-timed MIDI files aren't supported; re-save it from a sequencer with beats")
    i = 8 + hlen
    tempos = []      # (tick, microseconds per quarter)
    notes = []       # (track, channel, note, start_tick, end_tick, velocity)
    names = {}
    for trk in range(ntrks):
        if data[i:i + 4] != b"MTrk":
            break
        tlen = struct.unpack(">I", data[i + 4:i + 8])[0]
        j, end, tick, status = i + 8, min(i + 8 + tlen, len(data)), 0, 0
        playing = {}
        try:
            while j < end:
                j, tick, status = read_event(data, j, tick, status, trk, tempos, notes, names, playing)
        except StopIteration:                    # the track's end marker
            pass
        except IndexError:                       # ran off the end of the data
            print(f"warning: track {trk} ends early (damaged file?); using the notes read so far", file=sys.stderr)
        for (ch, n), (st, vel) in playing.items():
            notes.append((trk, ch, n, st, tick, vel))
        i = end
        if i >= len(data):
            break
    return finish(notes, names, tempos, division)


def read_event(data, j, tick, status, trk, tempos, notes, names, playing):
    """One event; returns (next position, tick, running status). StopIteration at end of track."""
    if True:
        if True:
            delta, j = read_vlq(data, j)
            tick += delta
            b = data[j]
            kind_byte = status
            if b & 0x80:
                kind_byte = b
                j += 1
                if b < 0xF0:
                    status = b                       # only channel messages set running status
            if kind_byte == 0xFF:
                mtype = data[j]
                mlen, j = read_vlq(data, j + 1)
                if mtype == 0x51 and mlen == 3:
                    tempos.append((tick, (data[j] << 16) | (data[j + 1] << 8) | data[j + 2]))
                elif mtype in (0x03, 0x04) and trk not in names:
                    names[trk] = data[j:j + mlen].decode("latin-1").strip()
                j += mlen
                if mtype == 0x2F:
                    raise StopIteration
                return j, tick, status
            if kind_byte in (0xF0, 0xF7):
                slen, j = read_vlq(data, j)
                return j + slen, tick, status
            if kind_byte < 0x80:
                raise IndexError("data byte with no status")
            kind, ch = kind_byte & 0xF0, kind_byte & 0x0F
            if kind in (0xC0, 0xD0):
                return j + 1, tick, status
            d1, d2 = data[j], data[j + 1]
            j += 2
            if kind == 0x90 and d2 > 0:
                if (ch, d1) in playing:       # retriggered without an off: end the old one
                    st, vel = playing.pop((ch, d1))
                    notes.append((trk, ch, d1, st, tick, vel))
                playing[(ch, d1)] = (tick, d2)
            elif kind == 0x80 or (kind == 0x90 and d2 == 0):
                if (ch, d1) in playing:
                    st, vel = playing.pop((ch, d1))
                    notes.append((trk, ch, d1, st, tick, vel))
            return j, tick, status


def finish(notes, names, tempos, division):
    tempos.sort()
    if not tempos or tempos[0][0] > 0:
        tempos.insert(0, (0, 500000))

    def seconds(t):
        s, last_tick, us = 0.0, 0, tempos[0][1]
        for tt, tu in tempos[1:]:
            if tt >= t:
                break
            s += (tt - last_tick) * us / division / 1e6
            last_tick, us = tt, tu
        return s + (t - last_tick) * us / division / 1e6

    timed = [(trk, ch, n, seconds(a), seconds(b), v) for trk, ch, n, a, b, v in notes if b > a]
    return timed, names


def parts(notes, names):
    groups = {}
    for trk, ch, n, a, b, v in notes:
        if ch == 9:                          # General MIDI drums: never the tune
            continue
        groups.setdefault((trk, ch), []).append(n)
    out = []
    for (trk, ch), ns in sorted(groups.items()):
        ns_sorted = sorted(ns)
        out.append(dict(track=trk, channel=ch, count=len(ns), median=ns_sorted[len(ns) // 2],
                        low=ns_sorted[0], high=ns_sorted[-1], name=names.get(trk, "")))
    return out


def pick_melody(notes, names, track=None, channel=None, use_all=False):
    ps = parts(notes, names)
    if not ps:
        sys.exit("no notes found (only drums?)")
    if use_all:
        keep = {(p["track"], p["channel"]) for p in ps}
        label = "all parts"
    elif track is not None or channel is not None:
        keep = {(p["track"], p["channel"]) for p in ps
                if (track is None or p["track"] == track) and (channel is None or p["channel"] + 1 == channel)}
        if not keep:
            sys.exit("no notes in that track/channel (see --list)")
        label = f"track {track}" if track is not None else f"channel {channel}"
    else:
        # the part with the highest middle note, among parts with a fair share of the notes
        most = max(p["count"] for p in ps)
        cands = [p for p in ps if p["count"] >= max(8, most * 0.15)] or ps
        best = max(cands, key=lambda p: (p["median"], p["count"]))
        keep = {(best["track"], best["channel"])}
        label = f'track {best["track"]} channel {best["channel"] + 1}' + (f' "{best["name"]}"' if best["name"] else "")
    return [x for x in notes if (x[0], x[1]) in keep], label


# ---------- melody to a note list ----------
def skyline(notes):
    """One note at a time: the highest one sounding. Returns [(note or 0, seconds)]."""
    import heapq
    times = sorted({t for x in notes for t in (x[3], x[4])})
    segs = []
    starts = {}
    for x in notes:
        starts.setdefault(round(x[3], 6), set()).add(x[2])
    by_start = sorted(notes, key=lambda x: x[3])
    heap, k = [], 0                          # sounding notes, highest first: (-pitch, end)
    for t0, t1 in zip(times, times[1:]):
        while k < len(by_start) and by_start[k][3] <= t0:
            heapq.heappush(heap, (-by_start[k][2], by_start[k][4]))
            k += 1
        while heap and heap[0][1] <= t0:     # the top note has ended (others are dropped lazily)
            heapq.heappop(heap)
        top = -heap[0][0] if heap else 0
        fresh = top in starts.get(round(t0, 6), set())
        if segs and segs[-1][0] == top and not fresh:
            segs[-1][1] += t1 - t0
        else:
            segs.append([top, t1 - t0])
    while segs and segs[0][0] == 0:          # no silence at the start
        segs.pop(0)
    return [(n, d) for n, d in segs]


def fit_range(segs, shift=None):
    pitched = sorted(n for n, d in segs if n)
    if not pitched:
        sys.exit("that part has no notes to play")
    if shift is None:
        median = pitched[len(pitched) // 2]
        shift = 12 * round((TARGET_MEDIAN - median) / 12)
    out = []
    for n, d in segs:
        if n:
            n += shift
            while n < LOWEST:
                n += 12
            while n > HIGHEST:
                n -= 12
        out.append((n, d))
    return out, shift


def to_ms(segs, tempo=1.0, max_seconds=None):
    out, total = [], 0
    for n, d in segs:
        ms = int(round(d * 1000 / tempo))
        if ms < 25 and out:                  # too short for a buzzer: fold into the last note
            out[-1][1] += ms
            continue
        if (max_seconds and total + ms > max_seconds * 1000) or len(out) >= 8000:
            break
        while ms > 60000:
            out.append([n, 60000])
            ms -= 60000
        out.append([n, ms])
        total += ms
    if out and out[-1][0] == 0:
        out[-1][1] = min(out[-1][1], 1500)
    out.append([0, 1200])                    # a pause before it starts again
    return out


def write_header(path, notes, name, info):
    secs = sum(ms for n, ms in notes) / 1000
    safe = re.sub(r'[^A-Za-z0-9 .,()\'&+-]', '', name)[:40] or "tune"
    lines = [
        "// The music North Pole Express plays on its buzzer: MIDI note (0 = rest) and milliseconds.",
        f"// {info}",
        f"// {len(notes)} notes, {secs:.0f} seconds, played over and over.",
        "// Make a new one from any MIDI file: python tools/midi2tune.py song.mid",
        "#pragma once",
        f'#define TUNE_NAME "{safe}"',
        "const TuneNote TUNE[] = {",
    ]
    row = []
    for n, ms in notes:
        row.append(f"{{{n},{ms}}}")
        if len(row) == 10:
            lines.append("  " + ", ".join(row) + ",")
            row = []
    if row:
        lines.append("  " + ", ".join(row) + ",")
    lines += ["};", "const uint16_t TUNE_COUNT = sizeof(TUNE) / sizeof(TUNE[0]);", ""]
    open(path, "w").write("\n".join(lines))
    print(f"wrote {path}: {len(notes)} notes, {secs:.0f} s")


# ---------- the built-in tune ----------
# "Jingle Bells" (James Lord Pierpont, 1857; public domain), swung, with a little intro.
# Beats per note; eighth-note pairs are swung long-short.
DEFAULT_BPM = 168
INTRO = "C5 .5 E5 .5 G5 .5 A5 .5 Bb5 .5 A5 .5 G5 .5 E5 .5 F5 .5 r .5 F5 .5 r .5 G5 1 r 1"
VERSE = """G4 1 E5 1 D5 1 C5 1 G4 3 G4 .5 G4 .5 G4 1 E5 1 D5 1 C5 1 A4 4
A4 1 F5 1 E5 1 D5 1 B4 4 G5 1 G5 1 F5 1 D5 1 E5 4
G4 1 E5 1 D5 1 C5 1 G4 4 G4 1 E5 1 D5 1 C5 1 A4 3 A4 1
A4 1 F5 1 E5 1 D5 1 G5 1 G5 1 G5 1 G5 1 A5 1 G5 1 F5 1 D5 1 C5 2 G5 2"""
CHORUS = """E5 1 E5 1 E5 2 E5 1 E5 1 E5 2 E5 1 G5 1 C5 1.5 D5 .5 E5 4
F5 1 F5 1 F5 1.5 F5 .5 F5 1 E5 1 E5 1 E5 .5 E5 .5 E5 1 D5 1 D5 1 E5 1 D5 2 G5 2
E5 1 E5 1 E5 2 E5 1 E5 1 E5 2 E5 1 G5 1 C5 1.5 D5 .5 E5 4
F5 1 F5 1 F5 1.5 F5 .5 F5 1 E5 1 E5 1 E5 .5 E5 .5 G5 1 G5 1 F5 1 D5 1 C5 4"""
NOTE = {"C": 0, "D": 2, "E": 4, "F": 5, "G": 7, "A": 9, "B": 11}


def note_number(s):
    if s == "r":
        return 0
    m = re.fullmatch(r"([A-G])(b|#)?(\d)", s)
    n = NOTE[m.group(1)] + (-1 if m.group(2) == "b" else 1 if m.group(2) == "#" else 0)
    return 12 * (int(m.group(3)) + 1) + n


def default_tune():
    toks = (INTRO + " " + VERSE + " " + CHORUS + " " + CHORUS).split()
    beats = [(note_number(toks[k]), float(toks[k + 1])) for k in range(0, len(toks), 2)]
    beat_s = 60 / DEFAULT_BPM
    segs, pos, k = [], 0.0, 0
    while k < len(beats):
        n, b = beats[k]
        # swing: an eighth on the beat followed by an eighth becomes long-short (2:1)
        if b == 0.5 and abs(pos - round(pos)) < 1e-6 and k + 1 < len(beats) and beats[k + 1][1] == 0.5:
            segs.append((n, beat_s * 2 / 3))
            segs.append((beats[k + 1][0], beat_s / 3))
            pos += 1
            k += 2
            continue
        segs.append((n, b * beat_s))
        pos += b
        k += 1
    return segs


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("midi", nargs="?", help="a .mid file")
    ap.add_argument("--out", default=DEFAULT_OUT, help="where to write (default: tune.h in the sketch)")
    ap.add_argument("--list", action="store_true", help="list the parts in the file and stop")
    ap.add_argument("--track", type=int, help="use this track (numbers from --list)")
    ap.add_argument("--channel", type=int, help="use this MIDI channel (1-16)")
    ap.add_argument("--all", action="store_true", help="use every part (the top note wins)")
    ap.add_argument("--shift", type=int, help="semitones to move it (default: octaves to suit a piezo)")
    ap.add_argument("--tempo", type=float, default=1.0, help="speed factor (1.1 = 10%% faster)")
    ap.add_argument("--max-seconds", type=float, default=300, help="cut it off after this long")
    ap.add_argument("--name", help="name shown in the serial monitor")
    ap.add_argument("--default", action="store_true", help="write the built-in tune instead")
    a = ap.parse_args()

    if a.default:
        segs, shift = fit_range(default_tune(), a.shift)
        write_header(a.out, to_ms(segs, a.tempo, a.max_seconds), a.name or "Jingle Bells (swing)",
                     f"Built-in: Jingle Bells (J. L. Pierpont, 1857, public domain), swung, {DEFAULT_BPM} bpm, shifted {shift:+d}.")
        return
    if not a.midi:
        ap.error("give a .mid file, or --default")
    notes, names = parse_midi(a.midi)
    if a.list:
        print(f"{len(notes)} notes. Parts (track, channel, how many notes, range, middle note):")
        for p in parts(notes, names):
            print(f'  --track {p["track"]:<3} --channel {p["channel"] + 1:<3} {p["count"]:5d} notes, '
                  f'{p["low"]}-{p["high"]}, middle {p["median"]}  {p["name"]}')
        return
    chosen, label = pick_melody(notes, names, a.track, a.channel, a.all)
    segs, shift = fit_range(skyline(chosen), a.shift)
    name = a.name or os.path.splitext(os.path.basename(a.midi))[0]
    write_header(a.out, to_ms(segs, a.tempo, a.max_seconds), name,
                 f'From "{os.path.basename(a.midi)}" ({label}), shifted {shift:+d} semitones, tempo x{a.tempo:g}.')


if __name__ == "__main__":
    main()
