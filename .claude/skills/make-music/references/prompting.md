# How to write for ACE-Step 1.5

Collected from the official guides and the better community ones (sources at the end), and from what was tried for this game. Nobody seems to have measured much of this, so trust the ears of the user more than any rule here. What was heard in our own takes stands under *Tried here*; add to it.

## The caption: the portrait of the whole tune

By far the most important input. **Write flowing prose that tells how the tune sounds and develops**, 40 to 80 words. All 200 examples of the makers (`examples/text2music` in the program's folder) are written like that, 154 to 724 characters long, and so was what the model learned from. A list of keywords gave poor music here. After about 150 words the text is cut off. Combine: **style, mood, three to five instruments, how they sound, how it was recorded, how it develops.**

- Specific beats vague: "bouncy tuba and pizzicato strings" instead of "funny music".
- Words for texture help: warm, dry, punchy, lo-fi, crisp, dusty.
- Styles that contradict each other make mud. Turn them into a story instead: "starts with a lonely banjo, then a brass band marches in".
- Leave out tempo, key and beat. They have their own settings, and a caption that says something else confuses the model.
- **A pattern that works:** "A [mood] [style] instrumental that [picture]. [Instrument] plays [what kind of melody] over [rhythm]. [Second instrument] takes over in the middle. The recording is [texture]. The energy [stays steady]."
- **Ask for a melody:** "a simple, catchy melody", "answered by a glockenspiel". Otherwise there are only sounds.
- The words "instrumental", "video game soundtrack", "BGM", "score" and "underscoring" pull away from singing, while "song", "ballad", "pop" and "folk song" pull towards it.
- One main style and one flavour. Three or more collapse into something average.
- Name the exact instrument: "honky-tonk upright piano" instead of "piano", "muted trombone" instead of "brass". Rare ones only come when named.
- For a loop also say "steady energy". Speed words such as "slow" must fit the bpm setting.

## The structure: the script

One tag to a line, with an empty line between them. A dash adds one detail: `[Main Theme - accordion]`, `[Breakdown - only bass and drums]`. Five to seven tags for two minutes. Usual ones: Intro, Main Theme, Variation, Build, Breakdown, Climax, Outro. What stands here must fit the caption. Never write words outside the brackets: they would be sung. The guides disagree whether tags alone can lead to humming; if it happens, use the single line `[Instrumental]` as the whole structure.

For a good loop let the main theme come back: `[Intro] [Main Theme] [Variation] [Main Theme] [Variation] [Main Theme] [Outro]`. PyMusicLooper then looks for two places that sound alike.

## Settings the script has already chosen

8 steps and shift 3 (clear outline first, details later), as the guides advise for the turbo model; no guidance, because it has none. The planner thinks about melody, form and what was left open, but may not rewrite the caption.

**Working with seeds:** make three takes with the same words before changing the words. Then change one thing. The same seed with a slightly different caption keeps much of the character.

## Numbers

| | Slow, deep, eerie | Walking, working | Busy, chased, boss |
| --- | --- | --- | --- |
| bpm | 60 to 80 | 90 to 120 | 130 to 180 |

Minor keys for the depths, major for daylight and the shop. `--time 3` for a waltz, `6` for a jig. 100 to 120 seconds give a loop of about a minute; below 60 there is no room for one.

## The sound of this game

Comic, warm, a little shabby, and nostalgic like the 16-bit days, but played by real instruments: banjo, tuba, accordion, upright bass, clarinet, honky-tonk piano, brushed drums, anvil and pickaxe as percussion. The deeper he digs, the darker and stranger it gets: low brass, music box, choir pads, metallic echoes. It plays for hours below other sounds, so avoid piercing leads and constant crashes.

| For | A caption to start from |
| --- | --- |
| Digging | A cheerful bluegrass instrumental that sounds like a good day at work. A bright, fingerpicked banjo plays a simple, catchy melody over a bouncing upright bass and softly brushed drums. A fiddle takes over the tune in the middle, then banjo and fiddle play it together. The recording is warm, dry and close, like a small band in a wooden room. The energy stays steady and friendly from beginning to end. |
| A boss | A driving instrumental boss battle theme in the style of a 16-bit video game soundtrack. A fast, arpeggiated synth introduces a heroic, memorable melody played by a bright synth lead over a galloping bassline and tight rock drums. Crunchy electric guitars join for the chorus and double the melody. The arrangement is clear and punchy, with every part easy to hear, and it keeps its high energy throughout. |
| The depths | A playful, mysterious instrumental that tiptoes through a dark cave. Pizzicato strings and a plucked double bass set a slow, sneaking groove with finger snaps and a soft shaker. A clarinet plays a sly, curious melody, answered by a glockenspiel. The sound is intimate and spacious, with gentle cave reverb. |

## When it is not right

| What is heard | What to change |
| --- | --- |
| Humming or singing | Say "instrumental" in the first sentence and give the melody to an instrument by name; then `[Instrumental]` as the only structure |
| Mud, everything at once | Fewer instruments, remove the style that fits least |
| Boring | One more turn in the structure, one odd instrument |
| The jump back can be heard | More seconds, the main theme more often, steadier energy; or simply another take |
| Good, but one thing | Same `--seed`, change only that word |

## Only with ACE Music v1 Flash

From the makers' [prompting guide](https://github.com/ACE-Music/ACE-Music-V1-Flash/blob/main/docs/PROMPTING.md) and [their own skill](https://github.com/ACE-Music/ACE-Music-V1-Flash/tree/main/skills/acemusic). Replace, retake, remix and cutting were tried on 29 December 2026 and work; a part of eight seconds took about five seconds. The page has a button for each.

- Prose and lists of tags both work. Their examples have about 350 characters. Say "instrumental"; a structure of tags alone gives no singing.
- Tempo, key and beat are fixed by the settings. The command line has none for them, which is why `flash.py` talks to the service directly.
- Nearly right? Try a few seeds before rewriting the caption.
- A tune that is good but for one place need not be made again. `song` in `takes.json` is its id:
  - `acemusic replace ID --from 28 --to 33` writes only that part again.
  - `acemusic retake ID --at 30` keeps the beginning and writes the rest again.
  - `acemusic remix ID "new style" --instrumental` keeps the melody and changes the style.
  - `acemusic run "..." --style ID` takes the style of another tune. **Do not use it for the game:** it needs an extra model that its authors allow for research, learning and personal use only. Start from the description of the tune instead (*New tune like this* on the page).
- `acemusic examples` lists 200 captions of the makers, 40 of them instrumental.

## Tried here

| Tune | What was asked | What came |
| --- | --- | --- |
| Gary_Stomp | A list of keywords: villain march, stomping tuba, frantic xylophone, clown horns, silly but menacing, 132 bpm | Three takes, all thrown out by the user. Too much at once, and not written as prose |
| Round_2 | Three directions as prose: bluegrass, 16-bit rock, sneaking clarinet | All thrown out by the user: "tinny", "the audio is messed up" |
| Flash_1 | The same prose captions, but played by ACE Music v1 Flash | "SO MUCH BETTER", said after the first tunes. So the captions were fine and the old model was the problem |
| | Votes on that round | Fantasy RPG with chiptune: up, "decent for like jungle at night". 16-bit boss rock: up, "could work". Bluegrass: down, "nah, not my style". Sneaking in the depths: "maybe dark mines 1st level?". **So lean on 16-bit game music and chiptune blends, and leave folk bands alone** |
| Bosses_1 | Six boss fights as prose: 16-bit action, a melody "instantly memorable", two instruments that take turns, "the energy stays high from the first second to the last", 138 to 164 bpm | All six up, no remarks. The bosses play only the loop, so the intro does not matter there |

## Sources

- [Official tutorial](https://github.com/ace-step/ACE-Step-1.5/blob/main/docs/en/Tutorial.md) and [musician's guide](https://github.com/ace-step/ACE-Step-1.5/blob/main/docs/en/ace_step_musicians_guide.md): caption, structure, settings
- [deAPI, prompt guide](https://deapi.ai/blog/ace-step-1-5-prompting-guide-how-to-write-tags-structure-lyrics-and-generate-better-music): order and number of words, exact instruments, 300 characters
- [z.tools, instrumental prompts](https://z.tools/blog/ace-step-instrumental-prompts): keeping voices out, words for game music. Says itself that it is untested
- [Rikunarita, complete guide](https://note.com/rikunarita/n/n5c9d53950b27?hl=en): shift, details behind a dash in a tag
