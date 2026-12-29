# Credits

Idea, design, direction and playtesting: [kiforsbe](https://github.com/kiforsbe).

Much of this game was made with the help of AI. What came from where:

| What | Made with |
| --- | --- |
| Code of this version | Claude Code (Opus 5.6) |
| Code of the first version | GitHub Copilot; the miner who played its demo: Claude Fable 5 |
| Pictures | GPT image generation in Codex, then cleaned and put together by the scripts in `tools/art`. Rock, ore and many small things are drawn by those scripts alone. Every prompt is in `.claude/skills/pixel-art/references/prompts-used` |
| *Pocket Miner Theme*, *Theme 2* and *Pocket Miner Outro* | Suno |
| *Crucible of the Deep*, *Grand Payout*, *Iron Throat*, *Morning Shift at the Quarry*, *Pickaxe Waltz*, *Underground Hearth*, *Vein of Obsidian* | Google Gemini |
| *Absolute Zero*, *Abyssal Crown*, *Basalt Forge*, *Damp Cellar*, *Mammoth Freezer*, *Mummy's Cellar*, *Mushroom Mulch*, *Permafrown*, *Sand, Mostly*, *Sandwich Stone*, *Shale Shelf*, *Spore Loser*, *The Big Fungus*, *The Hot Bit*, *Topsoil Vein*, *Yellow Snow* | ACE Music v1 Flash, on the owner's own graphics card |
| Sounds of animals, chests, doors, stamps, boings, traps and passing out | The scripts `tools/audio/make-critters.py`, `make-jingles.py` and `make-hazards.py` |
| The other sounds in `assets/sfx` | Not written down |

Tools: PyMusicLooper for the loops, Affinity for early art, ACE-Step for the first tries at new music.

Licence: GNU Affero General Public License v3, see [LICENSE](LICENSE). Tunes and pictures made with AI services are also under the terms of those services.

The game shows all this too, with the cast in person: *Credits* on the title screen. Its text is in `src/game/credits.js`; change both together.
