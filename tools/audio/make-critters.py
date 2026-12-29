"""Makes the sounds of the small creatures, the doorknob and Dolly: python tools/audio/make-critters.py

Calculated from simple waves like the jingles in make-jingles.py, only wetter.
"""
from pathlib import Path
import wave

import numpy as np

RATE = 44100
OUT = Path(__file__).resolve().parents[2] / "assets" / "sfx"
rng = np.random.default_rng(3)


def time(length):
    return np.arange(int(length * RATE)) / RATE


def glide(frequencies, length):
    """A sine whose pitch follows the list of frequencies."""
    t = time(length)
    pitch = np.interp(t / length, np.linspace(0, 1, len(frequencies)), frequencies)
    return np.sin(2 * np.pi * np.cumsum(pitch) / RATE)


def save(name, samples, loud=0.85):
    samples = samples / np.abs(samples).max() * loud
    samples[-300:] *= np.linspace(1, 0, 300)
    with wave.open(str(OUT / name), "wb") as file:
        file.setnchannels(1)
        file.setsampwidth(2)
        file.setframerate(RATE)
        file.writeframes((samples * 32767).astype("<i2").tobytes())
    print(f"{name}: {len(samples) / RATE:.2f} s")


def blob():
    """B-LOB: a soft thump, then a bubble that opens upwards."""
    length = 0.32
    t = time(length)
    thump = glide([190, 85, 70], length) * np.exp(-t / 0.05)
    bubble = glide([140, 130, 330, 520], length) * np.exp(-((t - 0.13) / 0.05) ** 2)
    wet = np.convolve(rng.uniform(-1, 1, len(t)), np.ones(9) / 9, "same") * np.exp(-t / 0.03)
    save("blob.wav", thump + bubble * 0.9 + wet * 0.7)


def squeak():
    """Two tiny squeaks."""
    length = 0.2
    t = time(length)
    first = glide([2300, 3100, 2700], length) * np.exp(-((t - 0.04) / 0.018) ** 2)
    second = glide([2600, 2700, 3500], length) * np.exp(-((t - 0.13) / 0.022) ** 2)
    save("squeak.wav", first + second * 0.8, 0.6)


def flutter():
    """Leathery wings, seven beats, going away."""
    length = 0.75
    t = time(length)
    air = np.convolve(rng.uniform(-1, 1, len(t)), np.ones(14) / 14, "same")
    beats = np.clip(np.sin(2 * np.pi * 10 * t), 0, 1) ** 3
    save("flutter.wav", air * beats * np.exp(-t / 0.35), 0.7)


def door():
    """The Dodgy Doorknob: a click, a creak that slides up, and a pop on the other side."""
    length = 0.5
    t = time(length)
    click = rng.uniform(-1, 1, len(t)) * np.exp(-t / 0.006)
    creak = np.sign(glide([90, 140, 420, 900], length)) * np.clip(np.sin(np.pi * t / 0.34), 0, 1) * (t < 0.34) * 0.35
    pop = glide([200, 700, 1100], length) * np.exp(-((t - 0.38) / 0.03) ** 2)
    save("door.wav", click * 0.8 + np.convolve(creak, np.ones(12) / 12, "same") + pop)


def baa():
    """Dolly: a wobbling, slightly offended bleat."""
    length = 0.62
    t = time(length)
    wobble = 1 + 0.07 * np.sign(np.sin(2 * np.pi * 9.5 * t)) * np.clip(t / 0.1, 0, 1)
    pitch = np.interp(t, [0, 0.06, 0.4, length], [330, 420, 385, 300]) * wobble
    phase = 2 * np.pi * np.cumsum(pitch) / RATE
    # Many overtones, the ones around 1100 and 2400 Hz loudest: that is what an open mouth does.
    voice = sum(np.sin(phase * n) / n ** 0.5 * (np.exp(-((n * 400 - 1100) / 420) ** 2) + 0.6 * np.exp(-((n * 400 - 2400) / 500) ** 2) + 0.12) for n in range(1, 12))
    tremble = 0.72 + 0.28 * np.sign(np.sin(2 * np.pi * 9.5 * t))
    save("baa.wav", voice * np.convolve(tremble, np.ones(500) / 500, "same") * np.interp(t, [0, 0.05, 0.42, length], [0, 1, 0.8, 0]), 0.7)


def boing():
    """A spring under four hooves."""
    length = 0.28
    t = time(length)
    save("boing.wav", glide([180, 420, 330, 520], length) * np.exp(-t / 0.1) * (1 + 0.5 * np.sin(2 * np.pi * 34 * t)), 0.6)


if __name__ == "__main__":
    blob()
    squeak()
    flutter()
    door()
    baa()
    boing()
