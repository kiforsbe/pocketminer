---
name: make-music
description: Makes new music for Pocket Miner on the user's own graphics card with ACE-Step 1.5 or ACE Music v1 Flash, from a wish in plain words to a finished tune in the game. Use it when the user asks for new, other or more music, a theme for a boss, layer or screen, or wants a tune changed.
---

# Make music

The user says what they want to hear. You do everything else: write the prompt, render, let them listen, and put the approved take into the game. Never ask for tempo, key or other technical things; choose them.

## Steps

1. **Turn the wish into settings.** Read [references/prompting.md](references/prompting.md) first: captions are flowing prose, not a list of keywords. For something new write a plan with **three clearly different directions**, one take each. Three takes of one idea are no choice if the idea is wrong.

   ```json
   [{"title": "Digging tune, bluegrass", "bpm": 112, "key": "G major", "seconds": 110, "caption": "...", "structure": "[Intro - banjo]\n\n[Main Theme - banjo]\n\n[Outro]"}]
   ```

2. **Open the rehearsal room**, once per session, as a background command: `python .claude/skills/make-music/scripts/rehearsal.py serve`. It only listens to this computer. Tell the user its process number and how to stop it.
3. **Render**, also in the background. The page opens by itself (`--browser msedge` for a certain browser), and every take can be heard as soon as it is there:

   ```powershell
   & "$env:USERPROFILE\source\ace-step\.venv\Scripts\python.exe" .claude\skills\make-music\scripts\music.py render --name "Round_2" --plan tools\audio\takes\round2.json
   ```

   Several takes of one caption: `--caption`, `--structure`, `--bpm`, `--key`, `--seconds`, `--takes 3` instead of `--plan`.
   **The newer model.** `flash.py render` takes the same `--name` and `--plan` and uses ACE Music v1 Flash. It is on trial, because the owner finds everything from ACE-Step 1.5 tinny. It holds the graphics memory while it is loaded (see setup.md), so never run both. Votes and `music.py finish` work for its takes too.
4. **Wait for the votes** in the background: `python .claude/skills/make-music/scripts/rehearsal.py wait --name "Round_2"`. It ends when the user presses *Done* on the page, and prints thumbs and remarks. Write what was learned about the user's taste under *Tried here* in prompting.md.
   - **A thumb up with a remark:** render again under the same name with the seed of that take and only that one thing changed. Takes are added, never replaced.
   - **Only thumbs down:** do not polish. Ask for one sentence or an existing tune as an example, and try other directions.
5. **Approved.** Every take is the complete tune, so nothing has to be rendered again:

   ```powershell
   & "$env:USERPROFILE\source\ace-step\.venv\Scripts\python.exe" .claude\skills\make-music\scripts\music.py finish --name "Round_2" --take 1 --tune "Banjo_Shift"
   ```

   It writes intro, loop and outro to `tools/audio/loops`, a `.json` with the settings beside them, and the packed tune to `assets/music`. Several can be finished at the same time. A take without a place to jump back plays to its end and begins again; say so to the user, because it can be heard.
6. **Let the game play it.** Add the name to `TUNES` in `tools/audio/pack-music.mjs`, and use it: `tunes` of a region in `src/game/estate.js` for a layer (several take turns), `MUSIC` or `BOSS_MUSIC` in `src/game/feedback.js` for screens and bosses. Run `node --test tests/game/files.test.js tests/engine`. Add it to the documents where tunes are listed.

## What the page can do

- Newest take on top. A tune that is still to come has a placeholder in its place.
- **"..." on a take by ACE Music:** redo a part, redo from a point on, cut a part out, same melody in a new style, a new tune like it, or another try. These orders do not need you: `rehearsal.py` keeps them in a line and `flash.py order` plays them. They become takes of the same round, with `madeFrom` and `how` in `takes.json`, and `votes` tells them too.
- **Original** switches to the sound before the mastering, at the same place and equally loud.
- **Free the memory** unloads the models when nothing is being played.

## Mastering

`master.py` treats every new take by itself: a careful equaliser, bass to the middle, a light compressor and a limiter. What it does and why stands at its top. The untouched sound stays beside it as `take-<n>-raw.flac`. After a change to it, `master.py --name Round_2 --again` treats a round again. If the owner likes an original better, say so in *Tried here*.

## Good to know

- **Nothing goes over the internet.** The script forbids it once the models are there.
- **Memory.** Both models live in graphics memory only. The script stops with a clear message if less than 12 GB are free. When it ends, all memory is free again. The numbers measured on this computer are in [references/setup.md](references/setup.md).
- **No streaming.** The model makes a tune as a whole, so nothing can be heard before a take is complete. The first take on the page is the early preview.
- **Loops.** PyMusicLooper finds where to jump back. A likeness below 0.85 may be heard; *Hear the jump* on the page plays just that place, and *Loop forever* plays it as the game would.
- **Do not ask it to imitate a living artist or a known song.** Describe the sound instead.
