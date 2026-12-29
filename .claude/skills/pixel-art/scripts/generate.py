"""Generates one picture with the Codex CLI and copies it to where you want it.

python generate.py <prompt.txt> -o <out.png> [-i reference.png ...] [--style style.txt] [--dry-run]

The prompt goes to `codex exec` on standard input; Codex's own image tool draws the
picture and leaves it in <codex home>/generated_images/<session id>/. This script finds it
there. It takes roughly one minute, up to three for a full scene.

- References are numbered in the order given: the first -i is "Image 1" in the prompt.
- A header above a line of only `---` in the prompt file is not sent, so the files in
  references/prompts-used can be run as they are.
- If the prompt does not mention image_gen, the line that asks for it is put in front.
- --style adds the text of a shared file after the prompt (may be used several times).

The full output goes to <out>.log. It holds local paths and a session id: do not commit it.
Needs a Codex CLI that is logged in. Uses the read-only sandbox, so Codex changes no files.
"""
import argparse
import os
import re
import shutil
import subprocess
import sys
from pathlib import Path

OPENING = "Use the built-in image_gen tool exactly once. Do not run shell commands or edit files."


def read_prompt(path, styles):
    """The text to send: without the header, with the opening line and the shared style."""
    text = path.read_text(encoding="utf-8").replace("\r\n", "\n")
    if text.startswith("#"):  # only our own header, never a `---` further down in a prompt
        _, line, rest = text.partition("\n---\n")
        text = rest if line else text
    if "image_gen" not in text:
        text = f"{OPENING}\n{text}"
    return "\n".join([text.strip(), *(s.read_text(encoding="utf-8").strip() for s in styles)]) + "\n"


def stop(process):
    """Ends Codex and what it started. On Windows it runs below a .cmd that would die alone."""
    if os.name == "nt":
        subprocess.run(["taskkill", "/PID", str(process.pid), "/T", "/F"], capture_output=True)
    process.kill()


def main():
    options = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    options.add_argument("prompt", type=Path)
    options.add_argument("-o", "--out", type=Path, required=True)
    options.add_argument("-i", "--image", type=Path, action="append", default=[], help="reference picture, may be repeated")
    options.add_argument("--style", type=Path, action="append", default=[])
    options.add_argument("--model", default="gpt-6.3-astra", help="the Codex model that calls the image tool")
    options.add_argument("--timeout", type=int, default=400, help="seconds")
    options.add_argument("--force", action="store_true", help="overwrite an existing picture")
    options.add_argument("--dry-run", action="store_true", help="show the command and the prompt, generate nothing")
    chosen = options.parse_args()

    for path in [chosen.prompt, *chosen.image, *chosen.style]:
        if not path.is_file():
            sys.exit(f"Not found: {path}")
    if chosen.out.exists() and not chosen.force:
        sys.exit(f"{chosen.out} exists already. Choose another name or pass --force.")
    codex = shutil.which("codex")
    if not codex:
        sys.exit("The Codex CLI is not installed (npm install -g @openai/codex, then: codex login).")

    out = chosen.out.resolve()
    prompt = read_prompt(chosen.prompt, chosen.style)
    # Codex looks up relative pictures from its own folder, so they are always made absolute.
    pictures = [part for image in chosen.image for part in ("-i", str(image.resolve()))]
    command = [codex, "exec", "-m", chosen.model, "--skip-git-repo-check", "-s", "read-only", "-C", str(out.parent), *pictures, "-"]
    if chosen.dry_run:
        print(" ".join(command), prompt, sep="\n\n")
        return

    out.parent.mkdir(parents=True, exist_ok=True)
    log = out.with_suffix(".log")
    with open(log, "wb") as output:
        process = subprocess.Popen(command, stdin=subprocess.PIPE, stdout=output, stderr=subprocess.STDOUT)
        try:
            process.communicate(prompt.encode("utf-8"), timeout=chosen.timeout)
        except subprocess.TimeoutExpired:
            stop(process)
            sys.exit(f"No picture after {chosen.timeout} seconds. See {log}")

    said = log.read_text(encoding="utf-8", errors="replace")
    session = re.search(r"session id: ([0-9a-f-]+)", said, re.IGNORECASE)
    home = Path(os.environ.get("CODEX_HOME") or Path.home() / ".codex")
    folder = home / "generated_images" / session.group(1) if session else None
    found = sorted(folder.glob("*.png"), key=lambda p: p.stat().st_mtime) if folder and folder.is_dir() else []
    if not found:
        print(*said.strip().splitlines()[-8:], sep="\n", file=sys.stderr)
        sys.exit(f"Codex made no picture (exit code {process.returncode}). See {log}")
    shutil.copyfile(found[-1], out)
    print(f"{out}" + (f" (the newest of {len(found)})" if len(found) > 1 else ""))


if __name__ == "__main__":
    main()
