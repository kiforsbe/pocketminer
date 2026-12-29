"""The rehearsal room: a small server for the page on which the takes are heard and judged.

    serve          keeps the room open at http://127.0.0.1:8124
    wait --name X  ends as soon as the user has pressed "Done" for this tune, and prints the votes
    votes --name X prints them now

A page opened from the disk may not save anything, hence the server. It only listens to this
computer, serves nothing but the folder with the takes, and needs nothing installed.
"""
import argparse
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
import re
import time

TAKES = Path(__file__).resolve().parents[4] / "tools" / "audio" / "takes"
HERE = Path(__file__).parent
PORT = 8124
NAME = re.compile(r"[\w-]{1,60}")


def votes_of(name):
    path = TAKES / name / "votes.json"
    return json.loads(path.read_text(encoding="utf-8")) if path.exists() else {"takes": {}, "done": 0}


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
        """{take, vote: 1, -1 or 0, note} for one take, or {done: true}."""
        name = self.path.strip("/").removesuffix("/votes")
        length = int(self.headers.get("Content-Length", 0))
        # Only our own page may vote, not some other site that is open in the browser.
        if self.headers.get("Origin") not in (f"http://127.0.0.1:{PORT}", f"http://localhost:{PORT}") or not NAME.fullmatch(name) or not (TAKES / name).is_dir() or length > 4000:
            return self.send_error(403)
        said = json.loads(self.rfile.read(length))
        votes = votes_of(name)
        if said.get("done"):
            votes["done"] = time.time()
        else:
            votes["takes"][str(int(said["take"]))] = {"vote": max(-1, min(1, int(said["vote"]))), "note": str(said.get("note", ""))[:500]}
        (TAKES / name / "votes.json").write_text(json.dumps(votes, indent=1, ensure_ascii=False), encoding="utf-8")
        self.answer("application/json", json.dumps(votes).encode())


def tell(name):
    takes = {take["number"]: take for take in json.loads((TAKES / name / "takes.json").read_text(encoding="utf-8"))}
    votes = votes_of(name)["takes"]
    for number, take in takes.items():
        vote = votes.get(str(number), {"vote": 0, "note": ""})
        print(f"take {number} {take.get('title') or ''}: {({1: 'thumbs up', -1: 'thumbs down'}).get(vote['vote'], 'no vote')}{' - ' + vote['note'] if vote['note'] else ''}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("what", choices=["serve", "wait", "votes"])
    parser.add_argument("--name")
    asked = parser.parse_args()
    if asked.what == "serve":
        TAKES.mkdir(parents=True, exist_ok=True)
        print(f"The rehearsal room is open: http://127.0.0.1:{PORT}", flush=True)
        ThreadingHTTPServer(("127.0.0.1", PORT), Room).serve_forever()
    elif asked.what == "wait":
        since = time.time()
        while votes_of(asked.name)["done"] < since:
            time.sleep(2)
        tell(asked.name)
    else:
        tell(asked.name)
