"""Makes music for the game with ACE Music v1 Flash, on the own graphics card.

It asks the service of the `acemusic` program for tunes and puts them on the same listening
page, in the same form, as music.py does. So votes and `music.py finish` work for both.
Everything stays on this computer: the service only listens here.

    render   one take for each wish in a plan (see SKILL.md), loops included
    start    loads the models into graphics memory; render does it by itself
    stop     frees the memory again

Run it with the Python of ACE-Step, like music.py.
"""
import argparse
import json
import os
from pathlib import Path
import subprocess
import sys
import threading
import time
import urllib.error
import urllib.request

import music

HOME = Path(os.environ.get("ACE_MUSIC_DIR", Path.home() / "source" / "ace-music"))
PROGRAM = HOME / "bin" / "acemusic.exe"
SERVICE = "http://127.0.0.1:23765"
LONGEST_WAIT = 600  # seconds for one tune; it normally takes one or two minutes
STAGES = {"plan": "plan", "abc": "plan", "music": "play"}  # of the program, and the floor on our page


def program(*words):
    environment = {**os.environ, "ACEMUSIC_RUNTIME_DIR": str(HOME / "runtime"), "NO_COLOR": "1"}
    return subprocess.run([str(PROGRAM), *words], env=environment, stdin=subprocess.DEVNULL)


def call(path, body=None):
    data = None if body is None else json.dumps(body).encode()
    with urllib.request.urlopen(urllib.request.Request(SERVICE + path, data=data), timeout=60) as reply:
        return json.load(reply)


def readiness():
    try:
        return call("/api/info").get("readiness")
    except (urllib.error.URLError, OSError):
        return None


def start(_=None):
    """Starts the service unless it is running, and waits until the models are loaded."""
    if readiness() == "ready":
        return
    if program("service", "start", "--models", str(HOME / "models"), "--out", str(HOME / "songs")).returncode != 0 or readiness() != "ready":
        sys.exit("The music service did not start. See ~/.config/acemusic/service.log")


def stop(_=None):
    program("service", "stop")


def play(wish, seed, report):
    """One tune. Returns (its id, the plan the model made). `report` gets the floors of the page."""
    song = call("/api/sessions", {
        "caption": wish["caption"], "lyrics": wish.get("structure") or "[Instrumental]", "duration": wish["seconds"], "seed": seed,
        **({"bpm": wish["bpm"]} if wish.get("bpm") else {}), **({"keyscale": wish["key"]} if wish.get("key") else {}), "timesignature": f"{wish.get('time', 4)}/4",
    })["id"]
    seen, plan, began = 0, {}, time.time()
    while True:
        page = call(f"/api/sessions/{song}/events?since={seen}")
        for event in page["events"]:
            seen = event["seq"]
            if event["event"] == "metadata":
                plan = event["metadata"]
            elif event["event"] == "lm_progress" and event.get("stage") in STAGES:
                report(STAGES[event["stage"]])
            elif event["event"] in ("decoder", "audio"):
                report("write")
            elif event["event"] in ("error", "warning"):
                print(f"{event['event']}: {event.get('message')}", flush=True)
        if page["status"] == "complete":
            return song, plan
        if page["status"] in ("failed", "stopped"):
            sys.exit(f"The tune ended as {page['status']}.")
        if time.time() - began > LONGEST_WAIT:
            sys.exit("This takes far too long. Is another program using the graphics card?")
        time.sleep(1)


def render(args):
    wishes = [{"structure": "", "key": "", "time": 4, "seconds": 110, "bpm": None, **wish} for wish in json.loads(Path(args.plan).read_text(encoding="utf-8"))]
    folder = music.TAKES / args.name
    folder.mkdir(parents=True, exist_ok=True)
    listing = folder / "takes.json"
    old = json.loads(listing.read_text(encoding="utf-8")) if listing.exists() else []
    state = {"name": args.name, "takes": old, "doing": "Waking up the new band", "coming": [wish["title"] for wish in wishes]}
    music.go_to(folder, state, "load")
    threading.Thread(target=music.watch_memory, args=(folder, state), daemon=True).start()
    if args.browser:
        subprocess.run(["cmd", "/c", "start", "", args.browser, f"http://127.0.0.1:8124/{args.name}/"], check=True)
    try:
        start()
        for wish in wishes:
            number = len(state["takes"]) + 1
            music.go_to(folder, state, "plan", f"Take {number}: {wish['title']}")
            seed = wish.get("seed", int.from_bytes(os.urandom(3), "big"))
            began = time.time()
            song, plan = play(wish, seed, lambda floor: floor != state["stage"] and music.go_to(folder, state, floor))
            target = folder / f"take-{number}.flac"
            with urllib.request.urlopen(f"{SERVICE}/api/sessions/{song}/flac") as sound:
                target.write_bytes(sound.read())
            music.encode(target, folder / f"take-{number}.mp3")
            take = {**wish, "bpm": plan.get("bpm") or wish["bpm"] or 0, "key": plan.get("keyscale") or wish["key"], "number": number, "seed": seed, "song": song, "file": f"take-{number}.mp3", "madeWith": "ACE Music v1 Flash"}
            state["takes"].append(take)
            state["coming"].pop(0)
            music.go_to(folder, state, "loop")
            played = time.time() - began
            take.update(music.find_loop(target) or {})
            listing.write_text(json.dumps(state["takes"], indent=1), encoding="utf-8")
            music.show(folder, state)
            print(f"DONE take {number}: {wish['title']}, {played:.0f} s, likeness of the loop {take.get('likeness', 'none')}, seed {seed}", flush=True)
    finally:
        state["doing"] = None
        music.show(folder, state)
        if not args.keep:
            stop()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    commands = parser.add_subparsers(required=True)
    make = commands.add_parser("render")
    make.add_argument("--name", required=True)
    make.add_argument("--plan", required=True)
    make.add_argument("--browser", help='opens the page in it, such as "msedge"')
    make.add_argument("--keep", action="store_true", help="leave the models loaded for the next round")
    make.set_defaults(run=render)
    commands.add_parser("start").set_defaults(run=start)
    commands.add_parser("stop").set_defaults(run=stop)
    chosen = parser.parse_args()
    chosen.run(chosen)
