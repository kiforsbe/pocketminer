"""Mastering: what a sound engineer does last, gently, with every take.

    python master.py --name Round_2      masters the takes of a round that have not been yet

The untouched sound stays beside it as take-<n>-raw.flac and .mp3, so the page can compare them.
Run it with the Python of ACE-Step, like music.py; music.py and flash.py do it by themselves.

Everything treats the tune as a whole and shifts nothing in time, so the places where a loop
jumps still fit together. In this order:

    1. An equaliser goes a third of the way towards the average tone of the tunes the owner
       already likes in the game, never by more than MOST_EQ. The very lowest rumble goes.
    2. Bass comes from the middle. Wide bass is loose, and vanishes on small loudspeakers.
    3. A slow, light compressor holds loud passages and quiet ones together.
    4. A limiter catches the peaks, so the tune can be as loud as the others and never clips.
"""
import argparse
from concurrent.futures import ThreadPoolExecutor
import json
from pathlib import Path
import re
import subprocess

import numpy as np

import music

LOUDNESS = -14.0  # LUFS; music.py brings the finished tune to the level of the others
CEILING = -1.0  # dB, also between the samples
# How the energy of the game's six older tunes is spread, in dB of all of it, for bands around
# these frequencies. Measured on 29 December 2026.
TONE = {28: -20.0, 57: -5.6, 113: -8.3, 225: -7.9, 445: -10.0, 890: -11.9, 1770: -15.5, 3500: -19.3, 7100: -19.6, 12600: -25.2}
SHARE = 0.35  # of the way there; a bluegrass band should not become a synthesizer
MOST_EQ = 2.5  # dB
MIDDLE_BELOW = 120  # Hz
RATIO, ATTACK, RELEASE = 1.7, 0.03, 0.25  # of the compressor; seconds
MOST_PRESSED = 3.0  # dB; a quiet tune with sudden accents would be squeezed flat otherwise
BLOCK = 64  # samples for each step of the compressor


def decibels(power):
    return 10 * np.log10(np.maximum(power, 1e-12))


def tone_of(sound, rate):
    """The energy in each band of TONE, in dB of all of it."""
    size = 8192
    window = np.hanning(size)[:, None]
    power = np.mean([np.abs(np.fft.rfft(sound[at:at + size] * window, axis=0)) ** 2 for at in range(0, len(sound) - size, size)], axis=0).sum(axis=1)
    hertz = np.fft.rfftfreq(size, 1 / rate)
    edges = [(middle / 2 ** 0.5, middle * 2 ** 0.5) for middle in TONE]
    return decibels(np.array([power[(hertz >= low) & (hertz < high)].sum() for low, high in edges]) / power.sum())


def equalise(sound, rate):
    """Tone and bass. Works on the whole tune at once, so nothing is delayed. Returns the sound
    and what was done to each band, in dB."""
    change = np.clip((np.array(list(TONE.values())) - tone_of(sound, rate)) * SHARE, -MOST_EQ, MOST_EQ)
    change = np.convolve(np.pad(change, 1, mode="edge"), [0.25, 0.5, 0.25], mode="valid")  # no steps from band to band
    change -= change.mean()
    padded = len(sound) + rate  # or the end would leak into the beginning
    hertz = np.fft.rfftfreq(padded, 1 / rate)
    curve = 10 ** (np.interp(np.log2(np.maximum(hertz, 1)), np.log2(list(TONE)), change) / 20)
    curve *= 1 / np.sqrt(1 + (24 / np.maximum(hertz, 0.1)) ** 6)  # no rumble
    wide = 1 / (1 + (MIDDLE_BELOW / np.maximum(hertz, 0.1)) ** 4)
    left, right = np.fft.rfft(sound[:, 0], padded), np.fft.rfft(sound[:, 1], padded)
    middle, side = (left + right) / 2 * curve, (left - right) / 2 * curve * wide
    return np.stack([np.fft.irfft(middle + side, padded), np.fft.irfft(middle - side, padded)], axis=1)[:len(sound)], change


def compress(sound, rate):
    """Turns down what is louder than usual, slowly. Returns the sound and by how many dB at most
    and on average."""
    from scipy.signal import butter, sosfilt
    heard = sosfilt(butter(2, 110, "high", fs=rate, output="sos"), sound, axis=0)  # or every bass drum would push the band down
    steps = -(-len(sound) // BLOCK)
    power = np.pad((heard ** 2).mean(axis=1), (0, steps * BLOCK - len(sound))).reshape(steps, BLOCK).mean(axis=1)
    level = decibels(power)
    limit = np.percentile(level, 60)
    wanted = np.maximum(np.maximum(level - limit, 0) * (1 / RATIO - 1), -MOST_PRESSED)
    quick, slow = (1 - np.exp(-BLOCK / rate / seconds) for seconds in (ATTACK, RELEASE))
    gain = np.empty(steps)
    now = 0.0
    for step, goal in enumerate(wanted):
        now += (goal - now) * (quick if goal < now else slow)
        gain[step] = now
    smooth = np.interp(np.arange(len(sound)), np.arange(steps) * BLOCK + BLOCK / 2, gain)
    return sound * 10 ** (smooth / 20)[:, None], (float(-gain.min()), float(-gain.mean()))


def limit(sound, rate):
    """Never louder than CEILING. Looks ahead and turns down in a soft curve around each peak."""
    from scipy.ndimage import minimum_filter1d
    from scipy.signal import resample_poly
    between = np.abs(resample_poly(sound, 4, 1, axis=0)).max(axis=1)[:len(sound) * 4].reshape(-1, 4).max(axis=1)
    around = int(rate * 0.012) | 1
    needed = np.minimum(1, 10 ** (CEILING / 20) / np.maximum(between, 1e-9))
    held = np.pad(minimum_filter1d(needed, around * 2 + 1), around, mode="edge")
    curve = np.hanning(around * 2 + 3)[1:-1]
    return sound * np.convolve(held, curve / curve.sum(), mode="valid")[:, None]


def loudness(sound, rate):
    """LUFS of a whole tune."""
    said = subprocess.run(["ffmpeg", "-hide_banner", "-nostats", "-f", "f32le", "-ar", str(rate), "-ac", "2", "-i", "-", "-af", "ebur128", "-f", "null", "-"],
                          input=sound.astype(np.float32).tobytes(), capture_output=True, check=True).stderr.decode(errors="replace")
    return float(re.findall(r"I:\s+(-?[\d.]+) LUFS", said)[-1])


def mastered(sound, rate):
    """The finished sound, and { loudness, rawLoudness, eq, pressed } of what was done."""
    before = loudness(sound, rate)
    done, change = equalise(sound.astype(np.float64), rate)
    done, pressed = compress(done, rate)
    loud = done * 10 ** ((LOUDNESS - loudness(done, rate)) / 20)
    done = limit(loud, rate)
    after = loudness(done, rate)
    return done.astype(np.float32), {"loudness": round(after, 1), "rawLoudness": round(before, 1), "eq": [round(float(each), 1) for each in change], "pressed": [round(each, 1) for each in pressed]}


def put_down(folder, number):
    """Masters take-<number>-raw.flac into take-<number>.flac, with an mp3 of both for the page.
    Returns what to remember about the take."""
    import soundfile
    raw, target = folder / f"take-{number}-raw.flac", folder / f"take-{number}.flac"
    sound, rate = music.read(raw)
    done, facts = mastered(sound, rate)
    soundfile.write(target, done, rate, subtype="PCM_24")
    music.encode(raw, raw.with_suffix(".mp3"))
    music.encode(target, target.with_suffix(".mp3"))
    return {**facts, "raw": raw.with_suffix(".mp3").name}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--name", required=True)
    parser.add_argument("--again", action="store_true", help="also those that have been mastered, after a change here")
    asked = parser.parse_args()
    folder = music.TAKES / asked.name

    def treat(take):
        number = take["number"]
        if not (folder / f"take-{number}-raw.flac").exists():
            (folder / f"take-{number}.flac").rename(folder / f"take-{number}-raw.flac")
        take.update(put_down(folder, number))
        print(f"take {number}: {take['rawLoudness']} to {take['loudness']} LUFS, equaliser {take['eq']}, pressed by {take['pressed'][0]} dB at most, {take['pressed'][1]} on average", flush=True)
    with music.band():
        takes = json.loads((folder / "takes.json").read_text(encoding="utf-8"))
        with ThreadPoolExecutor(3) as hands:
            list(hands.map(treat, [take for take in takes if asked.again or "raw" not in take]))
        music.save_takes(folder, takes)
        state = music.last_state(folder) or {"name": folder.name, "coming": [], "doing": None}
        music.show(folder, {**state, "takes": takes})
