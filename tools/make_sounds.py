#!/usr/bin/env python3
"""
Makes Ant Colony's two sounds, both played only with the "Sounds" setting on (off by default: the piece is ambient):

  patter.snd  a soft patter when food the person dropped lands on the grass
  edge.snd    a soft, low, round knock when the wheel reaches either end of the ground (the view nudges too)

    python3 ant-colony/tools/make_sounds.py

A .snd file is plain sound samples with no header: 16-bit, little-endian, one channel, 44100 a second (what the
BUSY Bar firmware's own converter, scripts/audio.py, writes). The sounds are computed outright. The patter: four small
taps, each a puff of muffled noise over a low knock, coming closer together and fading, like a seed landing and
settling. The edge: a low wooden knock, two soft notes a fifth apart, gone in a quarter of a second.

Level: "loud" (the highest RMS over any 100 ms, as .tools/sound_levels.py measures it) is -20 dBFS for the patter and
-21 for the edge, in the soft house range (-24 to -17) and quiet enough for a dark room (-26 to -20). Peaks stay well
under -1 dBFS.
"""

import math
import random
import struct
from pathlib import Path

RATE = 44100
OUT = Path(__file__).resolve().parent.parent / "src/sounds"
LOUD_DB = -20.0
EDGE_DB = -21.0
PEAK_DB = -1.0


def tap(amp, knock_hz, rnd):
    """One small tap: muffled noise (no hiss, no rumble) over a short low knock, with a soft start."""
    count = int(RATE * 0.045)
    lowpass = 1 - math.exp(-2 * math.pi * 2200 / RATE)
    highpass = math.exp(-2 * math.pi * 260 / RATE)
    low = 0.0
    prev_in = 0.0
    prev_out = 0.0
    out = []
    for i in range(count):
        t = i / RATE
        envelope = min(1.0, t / 0.0015) * math.exp(-t / 0.006)
        low += lowpass * (rnd.uniform(-1, 1) - low)
        high = highpass * (prev_out + low - prev_in)
        prev_in, prev_out = low, high
        knock = math.sin(2 * math.pi * knock_hz * t) * min(1.0, t / 0.002) * math.exp(-t / 0.011)
        out.append(amp * (2.2 * high * envelope + 0.55 * knock))
    return out


def lay(parts):
    """Lays sounds on a timeline: parts are (start in seconds, samples)."""
    length = max(int(RATE * start) + len(samples) for start, samples in parts) + int(RATE * 0.01)
    out = [0.0] * length
    for start, samples in parts:
        offset = int(RATE * start)
        for i, value in enumerate(samples):
            out[offset + i] += value
    return out


def loudest(samples):
    """The highest RMS over any 100 ms, as .tools/sound_levels.py measures it (on the whole sound when shorter)."""
    w = RATE // 10
    squares = [s * s for s in samples]
    if len(samples) <= w:
        return math.sqrt(sum(squares) / len(samples))
    total = sum(squares[:w])
    best = total
    for i in range(w, len(samples)):
        total += squares[i] - squares[i - w]
        best = max(best, total)
    return math.sqrt(best / w)


def patter():
    rnd = random.Random(11)
    # A seed lands, bounces twice and settles: each tap softer, sooner and a little higher than the one before.
    taps = [(0.000, 1.00, 190), (0.070, 0.55, 205), (0.112, 0.34, 215), (0.141, 0.20, 225)]
    samples = lay([(start, tap(amp, hz, rnd)) for start, amp, hz in taps])
    gain = 10 ** (LOUD_DB / 20) / loudest(samples)
    samples = [s * gain for s in samples]
    peak = max(abs(s) for s in samples)
    assert 20 * math.log10(peak) <= PEAK_DB, f"peak {20 * math.log10(peak):.1f} dBFS"
    return samples


def edge():
    rnd = random.Random(5)
    count = int(RATE * 0.23)
    out = []
    for i in range(count):
        t = i / RATE
        attack = min(1.0, t / 0.002)
        # D3 and A3, the higher one fading first, over a muffled click at the start.
        note = 0.65 * math.sin(2 * math.pi * 147 * t) * math.exp(-t / 0.07) + 0.4 * math.sin(2 * math.pi * 220 * t) * math.exp(-t / 0.045)
        click = rnd.uniform(-1, 1) * math.exp(-t / 0.003) * 0.25
        out.append(attack * (note + click))
    gain = 10 ** (EDGE_DB / 20) / loudest(out)
    samples = [s * gain for s in out]
    peak = max(abs(s) for s in samples)
    assert 20 * math.log10(peak) <= PEAK_DB, f"peak {20 * math.log10(peak):.1f} dBFS"
    return samples


def write(name, samples):
    data = b"".join(struct.pack("<h", int(round(max(-1.0, min(1.0, s)) * 32767))) for s in samples)
    (OUT / name).write_bytes(data)
    peak = max(abs(s) for s in samples)
    print(f"  src/sounds/{name}: {len(samples) / RATE * 1000:.0f} ms, {len(data)} bytes, "
          f"loud {20 * math.log10(loudest(samples)):.1f} dBFS, peak {20 * math.log10(peak):.1f} dBFS")


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    write("patter.snd", patter())
    write("edge.snd", edge())


if __name__ == "__main__":
    main()
