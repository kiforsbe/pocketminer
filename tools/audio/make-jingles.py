"""Makes the sounds of the golden chest: python tools/audio/make-jingles.py

Everything is calculated from simple waves, in the spirit of an old game console with a
bell on top. The timing of the fanfare fits the show in src/render/ui/chest.js: the
reels stop at 1.2, 1.7 and 2.2 seconds and the prizes appear at 2.7.
"""
from pathlib import Path
import wave

import numpy as np

RATE = 44100
OUT = Path(__file__).resolve().parents[2] / "assets" / "sfx"
rng = np.random.default_rng(7)


def note(name):
    """The frequency of a note such as 'C5' or 'F#4'."""
    names = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"]
    return 440 * 2 ** ((names.index(name[:-1]) - 9) / 12 + int(name[-1]) - 4)


def shape(length, attack=0.004, fade=0.3):
    """Loudness over time: a quick start, then dying away with `fade` seconds."""
    t = np.arange(int(length * RATE)) / RATE
    return np.minimum(1, t / attack) * np.exp(-t / fade)


def pulse(frequency, length, width=0.25, fade=0.3):
    t = np.arange(int(length * RATE)) / RATE
    return np.where((t * frequency) % 1 < width, 1.0, -1.0) * shape(length, fade=fade) * 0.5


def bell(frequency, length, fade=0.5):
    t = np.arange(int(length * RATE)) / RATE
    parts = [(1, 1), (2.76, 0.45), (5.4, 0.25), (8.9, 0.12)]
    return sum(strength * np.sin(2 * np.pi * frequency * factor * t) for factor, strength in parts) * shape(length, 0.002, fade) * 0.5


def noise(length, fade, smooth=1):
    raw = rng.uniform(-1, 1, int(length * RATE))
    return np.convolve(raw, np.ones(smooth) / smooth, "same") * shape(length, 0.003, fade)


class Track:
    def __init__(self, length):
        self.samples = np.zeros(int(length * RATE))

    def add(self, at, sound, volume=1.0):
        start = int(at * RATE)
        end = min(len(self.samples), start + len(sound))
        self.samples[start:end] += sound[: end - start] * volume

    def chord(self, at, names, length, volume=0.3, fade=0.5):
        for name in names:
            self.add(at, pulse(note(name), length, fade=fade), volume)
            self.add(at, bell(note(name) * 2, length, fade), volume * 0.5)

    def save(self, name):
        # A short echo makes it sound like a cave with good acoustics.
        for delay, volume in ((0.11, 0.25), (0.23, 0.12)):
            shifted = int(delay * RATE)
            self.samples[shifted:] += self.samples[:-shifted] * volume
        samples = np.tanh(self.samples * 1.1)
        samples *= 0.89 / np.abs(samples).max()
        samples[-2000:] *= np.linspace(1, 0, 2000)
        with wave.open(str(OUT / name), "wb") as file:
            file.setnchannels(1)
            file.setsampwidth(2)
            file.setframerate(RATE)
            file.writeframes((samples * 32767).astype("<i2").tobytes())
        print(f"{name}: {len(samples) / RATE:.2f} s")


def fanfare():
    """A creak, a climb that keeps promising more, and a drum roll."""
    track = Track(2.75)
    track.add(0, noise(0.3, 0.12, 24), 1.1)  # the lid gives way
    steps = ["G4", "C5", "E5", "G5", "A4", "D5", "F5", "A5", "B4", "E5", "G5", "B5", "C5", "E5", "G5", "C6"]
    at = 0.3
    for index, name in enumerate(steps * 2):
        if at > 2.55:
            break
        lift = 2 ** ((index // 8) / 6)
        track.add(at, pulse(note(name) * lift, 0.16, 0.25 if index % 2 else 0.5, 0.09), 0.3 + index * 0.008)
        track.add(at, bell(note(name) * lift * 2, 0.3, 0.12), 0.14)
        at += 0.095 - index * 0.0012  # hurries more and more
    for beat in range(48):
        track.add(1.0 + beat * 0.035, noise(0.05, 0.018, 6), 0.1 + beat * 0.008)
    for low, name in enumerate(["C3", "D3", "E3", "F3", "G3"]):
        track.add(0.3 + low * 0.48, pulse(note(name), 0.46, 0.5, 0.35), 0.35)
    track.save("chest-fanfare.wav")


def reveal():
    """Ta-daa: two short chords and a long one with glitter."""
    track = Track(1.7)
    track.chord(0, ["C4", "G4", "C5", "E5"], 0.13, 0.25, 0.1)
    track.chord(0.14, ["D4", "A4", "D5", "F5"], 0.13, 0.25, 0.1)
    track.chord(0.28, ["E4", "G4", "C5", "E5", "G5"], 1.3, 0.24, 0.45)
    track.add(0.28, pulse(note("C3"), 1.0, 0.5, 0.4), 0.4)
    track.add(0.28, noise(1.2, 0.35), 0.16)
    for index in range(10):
        track.add(0.4 + index * 0.06, bell(note("C6") * 2 ** (rng.choice([0, 4, 7, 12, 16]) / 12), 0.4, 0.15), 0.13)
    track.save("chest-reveal.wav")


def jackpot():
    """All three! The same, but it cannot stop itself."""
    track = Track(3.0)
    melody = [("C5", 0), ("C5", 0.12), ("C5", 0.24), ("G5", 0.36), ("E5", 0.62), ("G5", 0.76), ("C6", 0.9)]
    for name, at in melody:
        track.add(at, pulse(note(name), 0.3, 0.25, 0.2), 0.5)
        track.add(at, pulse(note(name) * 0.749, 0.3, 0.25, 0.2), 0.3)
        track.add(at, bell(note(name) * 2, 0.4, 0.2), 0.2)
    track.chord(0.9, ["C4", "G4", "C5", "E5", "G5"], 1.9, 0.22, 0.8)
    for index in range(34):
        track.add(0.9 + index * 0.05, bell(note("C6") * 2 ** (rng.choice([0, 4, 7, 12, 16, 19]) / 12), 0.35, 0.1), 0.16)
    track.add(0.9, noise(1.6, 0.5), 0.2)
    for at, name in ((0, "C3"), (0.36, "G2"), (0.62, "A2"), (0.9, "C3")):
        track.add(at, pulse(note(name), 0.5, 0.5, 0.35), 0.45)
    track.save("chest-jackpot.wav")


if __name__ == "__main__":
    fanfare()
    reveal()
    jackpot()
