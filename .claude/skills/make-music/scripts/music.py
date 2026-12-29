"""Makes music for the game with ACE-Step 1.5, on the own graphics card.

    render   makes several complete takes of a tune, one after the other. A page opens at once
             and shows each take as soon as it is there, so listening starts early.
    finish   turns the chosen take into the intro, loop and outro that the game plays.

Run it with the Python of ACE-Step (see SKILL.md). Everything stays on this computer.

Every take is a whole tune, not a short clip: the fast model needs seconds for it, and a
longer version made later would be a different piece of music. So what is approved is exactly
what the game gets.
"""
import argparse
import contextlib
import json
import msvcrt
import os
from pathlib import Path
import shutil
import subprocess
import sys
import threading
import time

ACE = Path(os.environ.get("ACE_STEP_DIR", Path.home() / "source" / "ace-step"))
GAME = Path(__file__).resolve().parents[4]
TAKES = GAME / "tools" / "audio" / "takes"
LOUDNESS = -13  # LUFS, like the tunes that are there already
RATE = 44100
OUTRO = 6  # seconds; music.js fades it out after five
STRUCTURE = "[Intro]\n\n[Main Theme]\n\n[Variation]\n\n[Main Theme]\n\n[Outro]"

# Nothing is sent anywhere, and nothing is looked up online once the models are there.
os.environ.update(HF_HUB_OFFLINE="1", HF_HUB_DISABLE_TELEMETRY="1", TOKENIZERS_PARALLELISM="false",
                  ACESTEP_VAE_DECODE_CHUNK_SIZE="256")  # smaller pieces when the sound is written out: less memory at once


class Busy(Exception):
    """The band is playing for somebody else."""


@contextlib.contextmanager
def band(wait=True):
    """The band plays one round at a time. Claude's rounds and the orders from the page use the
    same card and the same files, so whoever comes second waits here, or gets Busy. Windows
    lets go of the lock by itself when a program ends, however it ends."""
    TAKES.mkdir(parents=True, exist_ok=True)
    with (TAKES / "band.lock").open("a+b") as door:
        while True:
            try:
                door.seek(0)
                msvcrt.locking(door.fileno(), msvcrt.LK_NBLCK, 1)
                break
            except OSError:
                if not wait:
                    raise Busy("The band is still playing.") from None
                time.sleep(1)
        try:
            yield
        finally:
            door.seek(0)
            msvcrt.locking(door.fileno(), msvcrt.LK_UNLCK, 1)


def put_in_place(target, text):
    """Writes a file that somebody else may be reading: they get the old one or the new one."""
    fresh = target.with_suffix(".new")
    fresh.write_text(text, encoding="utf-8")
    for _ in range(40):
        try:
            return fresh.replace(target)
        except PermissionError:  # it is being read this very moment
            time.sleep(0.05)


def save_takes(folder, takes):
    put_in_place(folder / "takes.json", json.dumps(takes, indent=1))


SHOWING = threading.Lock()  # the memory gauge writes the same file from a thread of its own


def show(folder, state):
    """Tells the listening page what there is. It loads this file again and again."""
    with SHOWING:
        put_in_place(folder / "state.js", f"show({json.dumps(state)});")


def last_state(folder):
    """What show() last said about a round, or None."""
    try:
        return json.loads((folder / "state.js").read_text(encoding="utf-8")[5:-2])
    except (OSError, ValueError):
        return None


def go_to(folder, state, stage, doing=None):
    """The next floor of the shaft on the page: load, plan, play, write or loop."""
    state.update(stage=stage, since=time.time(), doing=doing or state["doing"])
    show(folder, state)


def watch_memory(folder, state):
    """Keeps the gauge on the page honest while the models are busy."""
    while state["doing"]:
        asked = subprocess.run(["nvidia-smi", "--query-gpu=memory.used,memory.total", "--format=csv,noheader,nounits"], capture_output=True, text=True)
        if asked.returncode == 0:
            used, total = (int(number) / 1024 for number in asked.stdout.splitlines()[0].split(","))
            state.update(card=round(used, 1), cardTotal=round(total, 1))
            show(folder, state)
        time.sleep(1.5)


def straight_to_the_card(kind, torch):
    """Lets a transformers class read its file right into graphics memory. ACE-Step would load
    it into RAM first, twice as large as needed, which filled this computer to the last byte.
    """
    original = kind.from_pretrained.__func__

    def from_pretrained(cls, *args, **options):
        options.pop("torch_dtype", None)
        options.update(dtype=torch.bfloat16, device_map={"": 0})
        return original(cls, *args, **options)
    kind.from_pretrained = classmethod(from_pretrained)


def load_models():
    """Both models straight into the memory of the graphics card, nothing parked in RAM."""
    sys.path.insert(0, str(ACE))
    os.chdir(ACE)
    import torch
    from transformers import AutoModel, AutoModelForCausalLM
    straight_to_the_card(AutoModel, torch)
    straight_to_the_card(AutoModelForCausalLM, torch)
    from acestep.handler import AceStepHandler
    from acestep.llm_inference import LLMHandler

    if not torch.cuda.is_available():
        sys.exit("No NVIDIA card found.")
    free = torch.cuda.mem_get_info()[0] / 2**30
    if free < 12:
        sys.exit(f"Only {free:.1f} GB of graphics memory are free, 12 are needed. Close games and other big programs, and free the card with: flash.py stop")
    dit, planner = AceStepHandler(), LLMHandler()
    message, good = dit.initialize_service(project_root=str(ACE), config_path="acestep-v15-turbo", device="cuda", offload_to_cpu=False, offload_dit_to_cpu=False)
    if not good:
        sys.exit(message)
    dit.vae.to(torch.float32)  # writes the sound in full precision; costs little and sounds a trace better
    message, good = planner.initialize(checkpoint_dir=str(ACE / "checkpoints"), lm_model_path="acestep-5Hz-lm-1.7B", backend="pt", device="cuda", offload_to_cpu=False)
    if not good:
        sys.exit(message)
    return dit, planner


def wishes_from(args):
    """What is to be played, one entry for each take: [{title, caption, structure, bpm, key, time, seconds}]."""
    usual = {"title": None, "structure": STRUCTURE, "key": "", "time": 4, "seconds": 110}
    if args.plan:
        return [{**usual, **wish} for wish in json.loads(Path(args.plan).read_text(encoding="utf-8"))]
    if not (args.caption and args.bpm):
        sys.exit("Say --caption and --bpm, or give a --plan.")
    wish = {**usual, "title": args.title, "structure": args.structure, "caption": args.caption, "bpm": args.bpm, "key": args.key, "time": args.time, "seconds": args.seconds}
    return [wish] * args.takes


def render(args):
    with band():
        render_all(args)


def render_all(args):
    from master import put_down
    wishes = wishes_from(args)
    folder = TAKES / args.name
    folder.mkdir(parents=True, exist_ok=True)
    old = json.loads((folder / "takes.json").read_text(encoding="utf-8")) if (folder / "takes.json").exists() else []
    state = {"name": args.name, "takes": old, "doing": "Waking up the band", "coming": [wish["title"] or f"Take {len(old) + index + 1}" for index, wish in enumerate(wishes)]}
    go_to(folder, state, "load")
    threading.Thread(target=watch_memory, args=(folder, state), daemon=True).start()
    if not args.quiet:
        page = f"http://127.0.0.1:8124/{args.name}/"  # rehearsal.py serves it
        if args.browser:
            subprocess.run(["cmd", "/c", "start", "", args.browser, page], check=True)
        else:
            os.startfile(page)
    began = time.time()
    dit, planner = load_models()
    print(f"models loaded in {time.time() - began:.0f} s", flush=True)

    import torch
    for index, wish in enumerate(wishes):
        number = max((take["number"] for take in state["takes"]), default=0) + 1
        go_to(folder, state, "plan", f"Take {number}{': ' + wish['title'] if wish['title'] else ''}")

        def report(_=None, desc="", **__):  # the program's own progress messages
            stage = "write" if "Decoding" in desc else "play" if "Generating" in desc and "Phase" not in desc or "Preparing inputs" in desc else None
            if stage and stage != state["stage"]:
                go_to(folder, state, stage)
        seed = wish.get("seed", args.seed + index if args.seed >= 0 else int.from_bytes(os.urandom(3), "big"))
        began = time.time()
        source, error = play(dit, planner, wish, seed, folder / "raw", report)
        if error:
            state["doing"] = None
            show(folder, state)
            sys.exit(error)
        source.replace(folder / f"take-{number}-raw.flac")
        take = {**wish, "number": number, "seed": seed, "file": f"take-{number}.mp3", **put_down(folder, number)}
        state["takes"].append(take)
        state["coming"].pop(0)
        save_takes(folder, state["takes"])
        go_to(folder, state, "loop")  # it can be heard now; looking for the loop takes longer than playing
        cut = find_loop(folder / f"take-{number}.flac")
        if cut:
            take.update(cut)
        save_takes(folder, state["takes"])
        show(folder, state)
        print(f"take {number}: {time.time() - began:.0f} s, {f"loop {cut['from']:.1f} to {cut['to']:.1f} s, likeness {cut['likeness']:.2f}" if cut else 'no loop found'}, seed {seed}", flush=True)
    state["doing"] = None
    show(folder, state)
    print(f"most graphics memory used: {torch.cuda.max_memory_reserved() / 2**30:.1f} GB\n{folder}")


def play(dit, planner, wish, seed, folder, report):
    """One tune. Returns the path of its sound, and what went wrong or None. The settings are
    the usual ones of the program; only the shift is the one its makers advise for turbo."""
    from acestep.inference import GenerationConfig, GenerationParams, generate_music
    result = generate_music(dit, planner, GenerationParams(
        task_type="text2music", caption=wish["caption"], lyrics=wish["structure"], instrumental=True, vocal_language="unknown",
        bpm=wish["bpm"], keyscale=wish["key"], timesignature=str(wish["time"]), duration=wish["seconds"],
        inference_steps=8, shift=3.0, seed=seed, thinking=True, use_cot_caption=False, use_cot_language=False,
    ), GenerationConfig(batch_size=1, use_random_seed=False, seeds=[seed], audio_format="flac"), save_dir=str(folder), progress=report)
    return (Path(result.audios[0]["path"]), None) if result.success else (None, result.error)


# --- Finding the loop --------------------------------------------------------

def read(path):
    import soundfile
    return soundfile.read(path, always_2d=True, dtype="float32")


def find_loop(path):
    """Where PyMusicLooper would jump back, as {from, to, likeness}; it also made the loops of
    the first tunes. Among places that sound equally good the longer loop wins, because it
    takes longer to get tired of.
    """
    import soundfile
    info = soundfile.info(path)
    looper = shutil.which("pymusiclooper") or str(Path.home() / ".local" / "bin" / "pymusiclooper")
    try:
        found = subprocess.run([looper, "export-points", "--path", str(path), "--alt-export-top", "40", "--no-read-tags",
                                "--min-loop-duration", str(round(info.duration * 0.3)), "--max-loop-duration", str(round(info.duration * 0.9))], capture_output=True, text=True)
    except OSError:  # it is not installed; the take is still a good take
        return None
    # Each line: start and end in samples, difference in notes, difference in loudness, score.
    points = [line.split() for line in found.stdout.splitlines() if len(line.split()) == 5 and line.split()[0].isdigit()]
    if not points:
        return None
    begin, end, *_, score = max(points, key=lambda point: float(point[4]) + 0.05 * (int(point[1]) - int(point[0])) / info.frames)
    return {"from": int(begin) / info.samplerate, "to": int(end) / info.samplerate, "likeness": round(float(score), 3), "length": round(info.duration, 2)}


def parts(path, cut):
    """Intro, loop and outro. The end of the loop melts into what comes before its start.

    A take without a place to jump back plays to its end and begins again: its loop is the
    whole tune, turned so that it starts just after the intro.
    """
    import numpy as np
    sound, rate = read(path)
    if "from" not in cut:
        start, ending = rate // 2, int(2 * rate)
        sound[-ending:] *= np.linspace(1, 0, ending)[:, None]
        return {"intro": sound[:start].copy(), "loop": np.concatenate([sound[start:], sound[:start]]), "outro": sound[-OUTRO * rate:].copy()}, rate
    first, second = int(cut["from"] * rate), int(cut["to"] * rate)
    melt = int(0.06 * rate)
    intro, loop, outro = sound[:first].copy(), sound[first:second].copy(), sound[second:second + OUTRO * rate].copy()  # the game never plays more of it
    turn = np.linspace(0, np.pi / 2, melt)[:, None]
    loop[-melt:] = loop[-melt:] * np.cos(turn) + sound[first - melt:first] * np.sin(turn)
    ending = min(len(outro), int(1.5 * rate))
    outro[-ending:] *= np.linspace(1, 0, ending)[:, None]
    return {"intro": intro, "loop": loop, "outro": outro}, rate


def encode(source, target, gain=None):
    volume = ["-af", f"volume={gain}dB"] if gain is not None else []
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", str(source), *volume, "-ar", str(RATE), "-b:a", "160k", str(target)], check=True)


def finish(args):
    """Writes tools/audio/loops/<tune>-intro, -loop and -outro.mp3 and packs them for the game."""
    import soundfile
    folder = TAKES / args.name
    take = next((take for take in json.loads((folder / "takes.json").read_text(encoding="utf-8")) if take["number"] == args.take), None)
    if not take:
        sys.exit(f"There is no take {args.take}.")
    if "from" not in take:
        print("No place to jump back was found in this take, so it plays to its end and begins again.")
    tune = args.tune or args.name
    source = folder / f"take-{args.take}.flac"
    measured = subprocess.run(["ffmpeg", "-hide_banner", "-nostats", "-i", str(source), "-af", "loudnorm=print_format=json", "-f", "null", "-"], capture_output=True, text=True, check=True).stderr
    level, _ = json.JSONDecoder().raw_decode(measured[measured.rindex("{"):])  # some versions of ffmpeg go on talking after it
    # One gain for all three parts, or the seams would be steps; and never louder than full.
    gain = min(LOUDNESS - float(level["input_i"]), -0.6 - float(level["input_tp"]))
    pieces, rate = parts(source, take)
    for part, sound in pieces.items():
        wav = folder / f"{tune}-{part}.wav"  # named after the tune, so several can be finished at once
        soundfile.write(wav, sound, rate, subtype="FLOAT")
        encode(wav, GAME / "tools" / "audio" / "loops" / f"{tune}-{part}.mp3", gain)
        wav.unlink()
        print(f"{tune}-{part}.mp3: {len(sound) / rate:.1f} s")
    (GAME / "tools" / "audio" / "loops" / f"{tune}.json").write_text(json.dumps({"madeWith": "ACE-Step 1.5 turbo", **take}, indent=1), encoding="utf-8")
    subprocess.run(["node", str(GAME / "tools" / "audio" / "pack-music.mjs"), tune], check=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    commands = parser.add_subparsers(required=True)
    make = commands.add_parser("render")
    make.add_argument("--name", required=True, help="short name of the tune, also its folder")
    make.add_argument("--plan", help="a JSON file with several different wishes, one take of each; see SKILL.md")
    make.add_argument("--title", help="a few words for the listening page")
    make.add_argument("--caption", help="what it sounds like, see references/prompting.md")
    make.add_argument("--structure", default=STRUCTURE)
    make.add_argument("--bpm", type=int)
    make.add_argument("--key", default="", help='such as "D minor"')
    make.add_argument("--time", type=int, default=4, choices=[2, 3, 4, 6], help="beats in a bar")
    make.add_argument("--seconds", type=int, default=110)
    make.add_argument("--takes", type=int, default=3)
    make.add_argument("--seed", type=int, default=-1)
    make.add_argument("--quiet", action="store_true", help="do not open the listening page")
    make.add_argument("--browser", help='such as "msedge"; left out, the usual one of this computer')
    make.set_defaults(run=render)
    end = commands.add_parser("finish")
    end.add_argument("--name", required=True)
    end.add_argument("--take", type=int, required=True)
    end.add_argument("--tune", help="name in the game, if different")
    end.set_defaults(run=finish)
    chosen = parser.parse_args()
    chosen.run(chosen)
