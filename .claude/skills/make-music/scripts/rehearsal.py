"""The rehearsal room: a small server for the page on which the takes are heard and judged.

    serve          keeps the room open at http://127.0.0.1:8124
    wait --name X  ends as soon as the user has pressed "Done" for this tune, and prints the votes
    votes --name X prints them now

The page also takes orders: play a part again, remix a take, and so on. They wait here in one
line, and flash.py carries them out one after the other.

A page opened from the disk may not save anything, hence the server. It only listens to this
computer, serves nothing but the folder with the takes, and needs nothing installed. Only the
orders need the Python of ACE-Step and ACE Music v1 Flash (see setup.md).
"""
import argparse
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import itertools
import json
import os
from pathlib import Path
import re
import subprocess
import threading
import time
import urllib.request

import music

TAKES = Path(__file__).resolve().parents[4] / "tools" / "audio" / "takes"
HERE = Path(__file__).parent
PORT = 8124
NAME = re.compile(r"[\w-]{1,60}")
PYTHON = Path(os.environ.get("ACE_STEP_DIR", Path.home() / "source" / "ace-step")) / ".venv" / "Scripts" / "python.exe"
KEY = re.compile(r"[A-G][♭#]? (major|minor)")
MOST_WAITING = 12


def votes_of(name):
    path = TAKES / name / "votes.json"
    return json.loads(path.read_text(encoding="utf-8")) if path.exists() else {"takes": {}, "done": 0}


# --- Orders --------------------------------------------------------------------

def clock(seconds):
    return f"{int(seconds // 60)}:{seconds % 60:04.1f}".removesuffix(".0")


def words(said, name, most):
    """A text from the page without loose spaces; ValueError when it is empty or too long."""
    text = " ".join(str(said[name]).split())
    if not 3 <= len(text) <= most:
        raise ValueError(f"Write between 3 and {most} letters.")
    return text


WORDS = {"from": "The start, in seconds,", "to": "The end, in seconds,", "bpm": "The tempo", "seconds": "The length"}


def between(said, name, least, most):
    number = float(said[name])
    if not least <= number <= most:  # also refuses "not a number"
        raise ValueError(f"{WORDS.get(name, name)} must be between {least:g} and {most:g}.")
    return number


def checked(said, takes):
    """What the page wants, as an order for flash.py: {take, kind, how, ...}. `how` tells people
    what was done. Raises ValueError with words for the user when it cannot be done."""
    take = next((take for take in takes if take["number"] == said["take"]), None)
    if not take or not str(take.get("madeWith", "")).startswith("ACE Music"):
        raise ValueError("Only takes by ACE Music can be changed.")
    kind, length = said["kind"], float(take.get("length") or take["seconds"])
    order = {"take": take["number"], "kind": kind, "title": take.get("title") or f"Take {take['number']}"}
    if kind in ("part", "cut"):
        # New music needs something to go on from. Only a cut may begin at the very start.
        begin, end = min(length, between(said, "from", 1 if kind == "part" else 0, length + 1)), min(length, between(said, "to", 0, length + 1))
        if end - begin < 1:
            raise ValueError("The part must be at least a second long.")
        if kind == "cut" and length - (end - begin) < 10:
            raise ValueError("At least ten seconds must be left.")
        return {**order, "from": begin, "to": end, "how": f"{clock(begin)} to {clock(end)} {'played again' if kind == 'part' else 'cut out'}"}
    if kind == "rest":
        begin = between(said, "from", 1, length - 1)
        return {**order, "from": begin, "how": f"played again from {clock(begin)} on"}
    if kind == "again":
        return {**order, "how": "another try"}
    bpm = round(between(said, "bpm", 30, 300)) if said.get("bpm") else None
    if kind == "remix":
        return {**order, "caption": words(said, "caption", 2000), "bpm": bpm, "how": "same melody, new style"}
    if kind == "like":
        key = str(said.get("key") or "").strip().replace("b ", "♭ ")
        if key and not KEY.fullmatch(key):
            raise ValueError("Write the key like this: D minor, F# major, Bb major.")
        return {**order, "title": words(said, "title", 80), "caption": words(said, "caption", 2000), "bpm": bpm, "key": key, "seconds": round(between(said, "seconds", 20, 300)), "how": "a new tune like it"}
    raise ValueError("Nobody here can do that.")


class Line:
    """The orders waiting to be played, first come, first served. One that failed stays until
    the user has read why. `file` keeps the line while the room is closed."""

    def __init__(self, work, file=None):
        self.orders, self.news, self.work, self.file = [], threading.Condition(), work, file
        if file and file.exists():
            self.orders = json.loads(file.read_text(encoding="utf-8"))
        for order in self.orders:
            if order["state"] == "playing":
                order.update(state="failed", trouble="The room was closed while this was being played.")
        self.numbers = itertools.count(max((order["id"] for order in self.orders), default=0) + 1)

    def write_down(self):
        if self.file:
            music.put_in_place(self.file, json.dumps(self.orders, indent=1))

    def add(self, name, order):
        with self.news:
            if sum(each["state"] != "failed" for each in self.orders) >= MOST_WAITING:
                raise ValueError("That is a long line already. Wait until some are done.")
            self.orders.append({**order, "id": next(self.numbers), "name": name, "token": os.urandom(8).hex(), "state": "waiting"})
            self.write_down()
            self.news.notify()

    def forget(self, number):
        with self.news:
            order = next((order for order in self.orders if order["id"] == number), None)
            if order and order["state"] == "playing":
                raise ValueError("This one is already being played.")
            self.orders = [each for each in self.orders if each is not order]
            self.write_down()

    def of(self, name):
        with self.news:
            return [dict(order) for order in self.orders if order["name"] == name]

    def busy(self):
        with self.news:
            return any(order["state"] != "failed" for order in self.orders)

    def play_on(self):
        while True:
            with self.news:
                while not (order := next((each for each in self.orders if each["state"] == "waiting"), None)):
                    self.news.wait()
                order["state"] = "playing"
                self.write_down()
            trouble = self.work(order)
            with self.news:
                if trouble:
                    order.update(state="failed", trouble=trouble)
                else:
                    self.orders.remove(order)
                self.write_down()


def carry_out(order):
    """Has flash.py play an order. Returns what went wrong, or None."""
    if not PYTHON.exists():
        return "The Python of ACE-Step is not there. See setup.md."
    done = subprocess.run([str(PYTHON), str(HERE / "flash.py"), "order", "--name", order["name"]], input=json.dumps(order), capture_output=True, text=True, encoding="utf-8", errors="replace")
    if done.returncode == 0:
        return None
    return (done.stderr.strip().splitlines() or ["It ended without a word."])[-1][:300]


LINE = Line(carry_out)  # "serve" puts the saved one in its place


def tidy_up():
    """A round that was cut off still says that the band is playing. Nobody is, when the lock is free."""
    try:
        with music.band(wait=False):
            for file in TAKES.glob("*/state.js"):
                state = music.last_state(file.parent)
                if state and state.get("doing"):
                    music.show(file.parent, {**state, "doing": None, "coming": []})
    except music.Busy:
        pass


def band():
    """"ready" with the models on the card, "working", "waking", or "away" when they are not loaded."""
    try:
        with urllib.request.urlopen("http://127.0.0.1:23765/api/info", timeout=1) as answer:
            info = json.load(answer)
        return "working" if info.get("busy") else "ready" if info.get("readiness") == "ready" else "waking"
    except (OSError, ValueError):
        return "away"


class Room(SimpleHTTPRequestHandler):
    def __init__(self, *args, **options):
        super().__init__(*args, directory=str(TAKES), **options)

    def log_message(self, *_):
        pass

    def answer(self, kind, body, status=200):
        self.send_response(status)
        self.send_header("Content-Type", kind)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        path = self.path.split("?")[0].strip("/")
        if self.headers.get("Host") not in (f"127.0.0.1:{PORT}", f"localhost:{PORT}"):
            return self.send_error(403)
        if path == "":
            tunes = sorted((folder for folder in TAKES.iterdir() if (folder / "takes.json").exists() or (folder / "state.js").exists()), key=lambda folder: -folder.stat().st_mtime)
            links = "".join(f'<li><a href="/{folder.name}/">{folder.name.replace("_", " ")}</a></li>' for folder in tunes)
            return self.answer("text/html; charset=utf-8", f"<title>Rehearsals</title><body style='font:18px system-ui;background:#17121f;color:#f4ecdd;margin:2rem'><style>a{{color:#ffc93c}}</style><h1>Rehearsals</h1><ul>{links}</ul>".encode())
        if NAME.fullmatch(path):
            if not self.path.split("?")[0].endswith("/"):
                self.send_response(302)
                self.send_header("Location", f"/{path}/")
                return self.end_headers()
            return self.answer("text/html; charset=utf-8", (HERE / "listen.html").read_bytes())
        if path.endswith("/votes") and NAME.fullmatch(path[:-6]):
            return self.answer("application/json", json.dumps(votes_of(path[:-6])).encode())
        if path.endswith("/orders") and NAME.fullmatch(path[:-7]):
            return self.answer("application/json", json.dumps({"band": band(), "orders": LINE.of(path[:-7])}).encode())
        if path.endswith((".mp3", "state.js")):
            return self.send_part()
        self.send_error(404)

    def send_part(self):
        """A file or the piece of it that was asked for; without pieces a player cannot jump."""
        path = Path(self.translate_path(self.path))
        if not path.is_file():
            return self.send_error(404)
        size = path.stat().st_size
        wanted = re.fullmatch(r"bytes=(\d+)-(\d*)", self.headers.get("Range", ""))
        begin, end = (int(wanted[1]), int(wanted[2] or size - 1)) if wanted else (0, size - 1)
        end = min(end, size - 1)
        self.send_response(206 if wanted else 200)
        self.send_header("Content-Type", "audio/mpeg" if path.suffix == ".mp3" else "text/javascript; charset=utf-8")
        self.send_header("Accept-Ranges", "bytes")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(end - begin + 1))
        if wanted:
            self.send_header("Content-Range", f"bytes {begin}-{end}/{size}")
        self.end_headers()
        with path.open("rb") as file:
            file.seek(begin)
            try:
                self.wfile.write(file.read(end - begin + 1))
            except ConnectionError:
                pass  # the player had heard enough

    def do_POST(self):
        """To votes: {take, vote: 1, -1 or 0, note} for one take, or {done: true}.
        To orders: {take, kind, ...} as in checked(), {forget: id}, or {rest: true} to free the card."""
        name, _, what = self.path.strip("/").partition("/")
        length = int(self.headers.get("Content-Length", 0))
        # Only our own page may vote, not some other site that is open in the browser.
        if self.headers.get("Origin") not in (f"http://127.0.0.1:{PORT}", f"http://localhost:{PORT}") or not NAME.fullmatch(name) or not (TAKES / name).is_dir() or length > 9000 or what not in ("votes", "orders"):
            return self.send_error(403)
        said = json.loads(self.rfile.read(length))
        if what == "orders":
            return self.take_order(name, said)
        votes = votes_of(name)
        if said.get("done"):
            votes["done"] = time.time()
        else:
            votes["takes"][str(int(said["take"]))] = {"vote": max(-1, min(1, int(said["vote"]))), "note": str(said.get("note", ""))[:500]}
        (TAKES / name / "votes.json").write_text(json.dumps(votes, indent=1, ensure_ascii=False), encoding="utf-8")
        self.answer("application/json", json.dumps(votes).encode())


    def take_order(self, name, said):
        try:
            if "forget" in said:
                LINE.forget(said["forget"])
            elif said.get("rest"):
                done = subprocess.run([str(PYTHON), str(HERE / "flash.py"), "rest"], capture_output=True, text=True)
                if LINE.busy() or done.returncode:
                    raise ValueError((done.stderr.strip().splitlines() or ["The band is still playing."])[-1])
            else:
                LINE.add(name, checked(said, json.loads((TAKES / name / "takes.json").read_text(encoding="utf-8"))))
        except ValueError as trouble:
            return self.answer("application/json", json.dumps({"trouble": str(trouble)}).encode(), 400)
        except (KeyError, TypeError, OSError, subprocess.SubprocessError):
            return self.answer("application/json", json.dumps({"trouble": "That did not work."}).encode(), 400)
        self.answer("application/json", json.dumps({"band": band(), "orders": LINE.of(name)}).encode())


def tell(name):
    takes = {take["number"]: take for take in json.loads((TAKES / name / "takes.json").read_text(encoding="utf-8"))}
    votes = votes_of(name)["takes"]
    for number, take in takes.items():
        vote = votes.get(str(number), {"vote": 0, "note": ""})
        made = f" (from take {take['madeFrom']}: {take['how']})" if take.get("madeFrom") else ""
        print(f"take {number} {take.get('title') or ''}{made}: {({1: 'thumbs up', -1: 'thumbs down'}).get(vote['vote'], 'no vote')}{' - ' + vote['note'] if vote['note'] else ''}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("what", choices=["serve", "wait", "votes"])
    parser.add_argument("--name")
    asked = parser.parse_args()
    if asked.what == "serve":
        TAKES.mkdir(parents=True, exist_ok=True)
        tidy_up()
        LINE = Line(carry_out, TAKES / "orders.json")
        threading.Thread(target=LINE.play_on, daemon=True).start()
        print(f"The rehearsal room is open: http://127.0.0.1:{PORT}", flush=True)
        ThreadingHTTPServer(("127.0.0.1", PORT), Room).serve_forever()
    elif asked.what == "wait":
        since = time.time()
        while votes_of(asked.name)["done"] < since:
            time.sleep(2)
        tell(asked.name)
    else:
        tell(asked.name)
