"""Makes music for the game with ACE Music v1 Flash, on the own graphics card.

It asks the service of the `acemusic` program for tunes and puts them on the same listening
page, in the same form, as music.py does. So votes and `music.py finish` work for both.
Everything stays on this computer: the service only listens here.

    render   one take for each wish in a plan (see SKILL.md), loops included
    order    one change to a take, ordered on the page; rehearsal.py calls it
    start    loads the models into graphics memory; render does it by itself
    stop     frees the memory again, at once
    rest     the same, but only when nothing is being played

Run it with the Python of ACE-Step, like music.py.
"""
import argparse
import contextlib
import json
import os
from pathlib import Path
import subprocess
import sys
import threading
import time
import urllib.error
import urllib.parse
import urllib.request

import music
from master import put_down

HOME = Path(os.environ.get("ACE_MUSIC_DIR", Path.home() / "source" / "ace-music"))
PROGRAM = HOME / "bin" / "acemusic.exe"
SERVICE = "http://127.0.0.1:23765"
MADE_WITH = "ACE Music v1 Flash"
LONGEST_WAIT = 600  # seconds for one tune; it normally takes one or two minutes
STAGES = {"plan": "plan", "abc": "plan", "music": "play"}  # of the program, and the floor on our page


def program(*words):
    environment = {**os.environ, "ACEMUSIC_RUNTIME_DIR": str(HOME / "runtime"), "NO_COLOR": "1"}
    return subprocess.run([str(PROGRAM), *words], env=environment, stdin=subprocess.DEVNULL)


def call(path, body=None):
    data = None if body is None else json.dumps(body).encode()
    try:
        with urllib.request.urlopen(urllib.request.Request(SERVICE + path, data=data), timeout=60) as reply:
            return json.load(reply)
    except urllib.error.HTTPError as refusal:  # it says why in its answer
        sys.exit(f"The music program refused: {refusal.read().decode(errors='replace')[:300]}")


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


def follow(song, report):
    """Waits until a tune is complete. Returns the plan the model made. `report` gets the floors of the page."""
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
            return plan
        if page["status"] in ("failed", "stopped"):
            sys.exit(f"The tune ended as {page['status']}.")
        if time.time() - began > LONGEST_WAIT:
            sys.exit("This takes far too long. Is another program using the graphics card?")
        time.sleep(1)


def begin(wish, seed):
    """Asks for a new tune. Returns its id."""
    return call("/api/sessions", {
        "caption": wish["caption"], "lyrics": wish.get("structure") or "[Instrumental]", "duration": wish["seconds"], "seed": seed,
        **({"bpm": wish["bpm"]} if wish.get("bpm") else {}), **({"keyscale": wish["key"]} if wish.get("key") else {}), "timesignature": f"{wish.get('time', 4)}/4",
    })["id"]


@contextlib.contextmanager
def session(name, coming):
    """The folder of a round and what its page shows, with the memory gauge running."""
    folder = music.TAKES / name
    folder.mkdir(parents=True, exist_ok=True)
    listing = folder / "takes.json"
    state = {"name": name, "takes": json.loads(listing.read_text(encoding="utf-8")) if listing.exists() else [], "doing": "Waking up the new band", "coming": coming}
    music.go_to(folder, state, "load")
    threading.Thread(target=music.watch_memory, args=(folder, state), daemon=True).start()
    try:
        yield folder, state
    finally:
        state["doing"] = None
        music.show(folder, state)


def record(folder, state, wish, begin_with):
    """Plays one tune, and puts it on the page and in takes.json. begin_with(seed) returns its id."""
    number = max((take["number"] for take in state["takes"]), default=0) + 1
    music.go_to(folder, state, "plan", f"Take {number}: {wish['title']}")
    seed = wish.get("seed", int.from_bytes(os.urandom(3), "big"))
    began = time.time()
    song = begin_with(seed)
    plan = follow(song, lambda floor: floor != state["stage"] and music.go_to(folder, state, floor))
    with urllib.request.urlopen(f"{SERVICE}/api/sessions/{song}/flac") as sound:
        (folder / f"take-{number}-raw.flac").write_bytes(sound.read())
    music.go_to(folder, state, "write")
    facts = put_down(folder, number)
    target = folder / f"take-{number}.flac"
    import soundfile
    take = {**wish, "bpm": plan.get("bpm") or wish["bpm"] or 0, "key": plan.get("keyscale") or wish["key"], "number": number, "seed": seed, "song": song,
            "file": f"take-{number}.mp3", "length": round(soundfile.info(target).duration, 2), "madeWith": MADE_WITH, **facts}
    state["takes"].append(take)
    del state["coming"][:1]
    music.save_takes(folder, state["takes"])
    music.go_to(folder, state, "loop")
    played = time.time() - began
    take.update(music.find_loop(target) or {})
    music.save_takes(folder, state["takes"])
    music.show(folder, state)
    print(f"DONE take {number}: {wish['title']}, {played:.0f} s, likeness of the loop {take.get('likeness', 'none')}, seed {seed}", flush=True)


def render(args):
    wishes = [{"structure": "", "key": "", "time": 4, "seconds": 110, "bpm": None, **wish} for wish in json.loads(Path(args.plan).read_text(encoding="utf-8"))]
    with music.band():
        try:
            with session(args.name, [wish["title"] for wish in wishes]) as (folder, state):
                if args.browser:
                    subprocess.run(["cmd", "/c", "start", "", args.browser, f"http://127.0.0.1:8124/{args.name}/"], check=True)
                start()
                for wish in wishes:
                    record(folder, state, wish, lambda seed: begin(wish, seed))
        finally:
            if not args.keep:
                stop()


# --- Orders from the page ----------------------------------------------------

def song_of(take):
    """The id of a take in the library of the program. The first round did not write it down."""
    if take.get("song"):
        return take["song"]
    for song in call("/api/sessions?q=" + urllib.parse.quote(take["caption"][:60]))["sessions"]:
        if song["seed"] == take["seed"]:
            return song["id"]
    sys.exit("The music program no longer has this take.")


def fulfil(order, take):
    """What the page asked for, as (wish, begin_with) for record(). rehearsal.py has checked the order."""
    wish = {key: take[key] for key in ("title", "caption", "structure", "bpm", "key", "time", "seconds")}
    wish.update(madeFrom=take["number"], how=order["how"], order=order["token"])  # by the token the page finds the placeholder
    kind = order["kind"]
    if kind == "again":
        return wish, lambda seed: begin(wish, seed)
    if kind == "like":
        wish.update({key: order[key] for key in ("title", "caption", "bpm", "key", "seconds")})
        return wish, lambda seed: begin(wish, seed)
    song = song_of(take)
    if kind in ("part", "cut"):
        change = {"seconds": order["from"], "until": order["to"], **({"length": 0} if kind == "cut" else {})}
        return wish, lambda seed: call(f"/api/sessions/{song}/retake", {**change, "seed": seed})["id"]
    if kind == "rest":
        return wish, lambda seed: call(f"/api/sessions/{song}/retake", {"seconds": order["from"], "seed": seed})["id"]
    # A remix follows the score of the take. The plan gets the new style word for word, as the
    # program's own command does it, or the model drifts back to what it knows better.
    score = call(f"/api/sessions/{song}/score", {})
    if not score.get("abc"):
        sys.exit("This take has no score, so there is no melody to keep.")
    wish.update(caption=order["caption"], bpm=order["bpm"] or take["bpm"])
    return wish, lambda seed: call("/api/sessions", {
        "caption": wish["caption"], "plan_caption": wish["caption"], "abc": True, "music": True, "seed": seed, "score": score["abc"],
        "duration": round(score["seconds"], 2), "lyrics": take["structure"] or "[Instrumental]", **({"score_bpm": order["bpm"]} if order["bpm"] else {}),
    })["id"]


def order(args):
    """One order, read from standard input. The models stay loaded for the next one."""
    wanted = json.load(sys.stdin)
    with music.band():
        listing = music.TAKES / args.name / "takes.json"
        takes = json.loads(listing.read_text(encoding="utf-8")) if listing.exists() else []
        take = next((take for take in takes if take["number"] == wanted["take"]), None)
        if not take:
            sys.exit("This take is no longer there.")
        with session(args.name, []) as (folder, state):
            start()
            record(folder, state, *fulfil(wanted, take))


def rest(_=None):
    """Frees the card, but never while a round is being played."""
    try:
        with music.band(wait=False):
            stop()
    except music.Busy as trouble:
        sys.exit(str(trouble))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    commands = parser.add_subparsers(required=True)
    make = commands.add_parser("render")
    make.add_argument("--name", required=True)
    make.add_argument("--plan", required=True)
    make.add_argument("--browser", help='opens the page in it, such as "msedge"')
    make.add_argument("--keep", action="store_true", help="leave the models loaded for the next round")
    make.set_defaults(run=render)
    change = commands.add_parser("order")
    change.add_argument("--name", required=True)
    change.set_defaults(run=order)
    commands.add_parser("rest").set_defaults(run=rest)
    commands.add_parser("start").set_defaults(run=start)
    commands.add_parser("stop").set_defaults(run=stop)
    chosen = parser.parse_args()
    chosen.run(chosen)
