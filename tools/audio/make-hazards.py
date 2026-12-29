"""Makes the sounds of hearts, traps, finds and monsters: python tools/audio/make-hazards.py

Simple waves, like those of make-jingles.py, whose tools it borrows. `faint` is the sad tune
when he passes out: a muted trombone that gives up. It lasts as long as FAINT_SECONDS in
src/game/systems/health.js.
"""
import importlib.util
from pathlib import Path

import numpy as np

spec = importlib.util.spec_from_file_location("jingles", Path(__file__).with_name("make-jingles.py"))
jingles = importlib.util.module_from_spec(spec)
spec.loader.exec_module(jingles)
RATE, Track, bell, noise, note, shape = jingles.RATE, jingles.Track, jingles.bell, jingles.noise, jingles.note, jingles.shape


def seconds(length):
    return np.arange(int(length * RATE)) / RATE


def swept(frequencies, length, wave=np.sin):
    """A tone that moves through these frequencies in equal steps of time."""
    moving = np.interp(seconds(length), np.linspace(0, length, len(frequencies)), frequencies)
    return wave(2 * np.pi * np.cumsum(moving) / RATE)


def trombone(start, end, length, wobble=0.0):
    """Many overtones behind a mute that opens and closes: wah."""
    t = seconds(length)
    pitch = np.interp(t, [0, 0.06, length * 0.6, length], [start * 0.97, start, start, end]) * (1 + wobble * np.sin(2 * np.pi * 5.5 * t))
    phase = 2 * np.pi * np.cumsum(pitch) / RATE
    opening = np.clip(np.sin(np.pi * np.minimum(1, t / (length * 0.85))), 0, 1)
    sound = sum(np.sin(phase * n) * np.exp(-(n - 1) * (0.62 - 0.38 * opening)) for n in range(1, 11))
    edge = np.minimum(1, t / 0.03) * np.minimum(1, (length - t) / 0.08)
    return sound * edge * 0.5


def faint():
    track = Track(2.7)
    for at, name, length in [(0.0, "A#3", 0.4), (0.44, "A3", 0.4), (0.88, "G#3", 0.4)]:
        track.add(at, trombone(note(name), note(name) * 0.985, length), 0.8)
    track.add(1.32, trombone(note("G3"), note("F3"), 1.25, wobble=0.018), 0.9)
    track.add(1.32, bell(note("G2"), 1.2, 0.5), 0.35)
    track.save("faint.wav")


def ouch():
    track = Track(0.34)
    track.add(0, swept([420, 180, 120], 0.22, np.sin) * shape(0.22, 0.003, 0.09), 0.9)
    track.add(0, noise(0.12, 0.03, 6), 0.8)
    track.save("ouch.wav")


def find():
    track = Track(0.7)
    for index, name in enumerate(["E5", "B5", "E6"]):
        track.add(index * 0.07, bell(note(name), 0.5, 0.16), 0.5)
    track.save("find.wav")


def creak():
    """Wood complains in small jerks that come faster and faster."""
    track = Track(0.62)
    at, gap = 0.0, 0.052
    while at < 0.42:
        track.add(at, swept([310 + at * 260, 240 + at * 200], 0.03, np.sin) * shape(0.03, 0.001, 0.012), 0.8)
        track.add(at, noise(0.02, 0.006, 3), 0.35)
        at += gap
        gap *= 0.93
    track.save("creak.wav")


def puff():
    track = Track(0.75)
    t = seconds(0.65)
    track.add(0, np.convolve(jingles.rng.uniform(-1, 1, len(t)), np.ones(9) / 9, "same") * np.minimum(1, t / 0.02) * np.exp(-t / 0.2), 1.6)
    track.add(0, swept([150, 60], 0.12) * shape(0.12, 0.003, 0.05), 0.7)
    track.save("puff.wav")


def snap():
    track = Track(0.4)
    track.add(0, noise(0.05, 0.008, 1), 1.0)
    for frequency in (1240, 1870, 2930):
        track.add(0.004, np.sin(2 * np.pi * frequency * seconds(0.3)) * shape(0.3, 0.001, 0.06), 0.3)
    track.add(0, swept([190, 80], 0.1) * shape(0.1, 0.001, 0.04), 0.9)
    track.save("snap.wav")


def spit():
    track = Track(0.26)
    track.add(0, swept([260, 620, 180], 0.12) * shape(0.12, 0.004, 0.05), 0.7)
    track.add(0.01, noise(0.12, 0.03, 4), 0.9)
    track.save("spit.wav")


def boo():
    """A hollow voice with a slow tremble."""
    track = Track(1.3)
    t = seconds(1.1)
    moving = np.interp(t, [0, 0.35, 1.1], [210, 290, 170]) * (1 + 0.02 * np.sin(2 * np.pi * 6 * t))
    phase = 2 * np.pi * np.cumsum(moving) / RATE
    track.add(0, (np.sin(phase) + 0.35 * np.sin(phase * 2) + 0.12 * np.sin(phase * 3)) * np.minimum(1, t / 0.15) * np.minimum(1, (1.1 - t) / 0.4), 0.6)
    track.save("boo.wav")


def giggle():
    """Short, dry chuckles from the dark."""
    track = Track(0.7)
    for index in range(5):
        track.add(index * 0.1, swept([520 - index * 35, 400 - index * 35], 0.07) * shape(0.07, 0.006, 0.03), 0.6)
    track.save("giggle.wav")


if __name__ == "__main__":
    for make in (faint, ouch, find, creak, puff, snap, spit, boo, giggle):
        make()
