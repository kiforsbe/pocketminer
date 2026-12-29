# Credits

Idea, design, direction and playtesting: [kiforsbe](https://github.com/kiforsbe).

Much of this game was made with the help of AI. What came from where:

| What | Made with |
| --- | --- |
| Code of this version | Claude Code (Opus 5.6) |
| Code of the first version | GitHub Copilot; the miner who played its demo: Claude Fable 5 |
| Pictures | GPT image generation in Codex, then cleaned and put together by the scripts in `tools/art`. Rock, ore and many small things are drawn by those scripts alone. Every prompt is in `.claude/skills/pixel-art/references/prompts-used` |
| *Pocket Miner Theme*, *Theme 2* and *Pocket Miner Outro* | Suno |
| *Pickaxe Waltz*, *Underground Hearth* | Google Gemini |
| *Absolute Zero I and II*, *Abyssal Crown I and II*, *Basalt Forge I and II*, *Damp Cellar I and II*, *Gary I and II*, *Gary's Dad*, *Gary's Mum*, *Grandma Gary I and II*, *Mammoth Freezer I and II*, *Mummy's Cellar I and II*, *Mushroom Mulch I and II*, *Permafrown I and II*, *Sand, Mostly I, II and III*, *Sandwich Stone I and II*, *Shale Shelf I and II*, *Spore Loser I and II*, *The Big Fungus I and II*, *The Hot Bit I and II*, *Topsoil Vein I and II*, *Yellow Snow I and II* | ACE Music v1 Flash, on the owner's own graphics card |
| Sounds of animals, chests, doors, stamps, boings, traps and passing out | The scripts `tools/audio/make-critters.py`, `make-jingles.py` and `make-hazards.py` |
| The other sounds in `assets/sfx` | Not written down |

Tools: PyMusicLooper for the loops, Affinity for early art, ACE-Step for the first tries at new music.

Licence: GNU Affero General Public License v3, see [LICENSE](LICENSE). Tunes and pictures made with AI services are also under the terms of those services.

The game shows all this too, with the cast in person: *Credits* on the title screen. Its text is in `src/game/credits.js`; change both together.
