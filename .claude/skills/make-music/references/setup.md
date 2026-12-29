# How it was set up

| | |
| --- | --- |
| Program | [ACE-Step 1.5](https://github.com/ace-step/ACE-Step-1.5), MIT licence, in `%USERPROFILE%\source\ace-step` (or where `ACE_STEP_DIR` points) |
| Models | [ACE-Step/Ace-Step1.5](https://huggingface.co/ACE-Step/Ace-Step1.5), MIT licence, 10 GB in its `checkpoints` folder: the music model `acestep-v15-turbo` (4.8 GB), the planner `acestep-5Hz-lm-1.7B` (3.7 GB), a text reader (1.2 GB), the sound decoder (0.3 GB) |
| Loops | [PyMusicLooper](https://github.com/arkrow/PyMusicLooper), installed with `uv tool install pymusiclooper --python 3.12` |
| Also needed | `uv`, `git`, `ffmpeg`, Node, an NVIDIA card with 16 GB |

From nothing, in PowerShell:

```powershell
git clone --depth 1 https://github.com/ace-step/ACE-Step-1.5.git "$env:USERPROFILE\source\ace-step"
Set-Location "$env:USERPROFILE\source\ace-step"; uv sync --python 3.12
hf download ACE-Step/Ace-Step1.5 --local-dir "$env:USERPROFILE\source\ace-step\checkpoints"
uv tool install pymusiclooper --python 3.12
```

## Measured on an RTX 5060 Ti with 16 GB

| | |
| --- | --- |
| Graphics memory | 12.6 GB at the most, 1.3 of them for Windows |
| RAM | 2.5 GB while playing, up to 5 GB for a few seconds while loading |
| Loading | about 65 seconds, while the computer was busy with other things |
| A tune of 110 seconds | about a minute, then up to half a minute for its loop |

**Why RAM needed care.** ACE-Step loads its models into RAM first, some of them twice as large as needed, and moves them to the card afterwards. `straight_to_the_card` in `music.py` makes them go there at once. Never run two renders at the same time: together they do not fit.

**The tinny sound.** The owner finds everything from this model tinny. Checked on 29 December 2026, one tune and one seed each time:

- Models and settings are those of the makers' demo: turbo with 8 steps and shift 3, planner 1.7B, the official VAE.
- Loading straight to the card changes nothing: all weights and buffers are equal to a normal load.
- Sound in full precision was "maybe 1% better" and is now the default. Without the correction step, with shift 1, without the planner or with 16 steps it was worse.
- What is left is the model itself. For a 16 GB card the makers recommend `acestep-v15-sft` or `acestep-v15-xl-turbo` instead. In the listening test in `docs/plan.md` ACE-Step 1.5 had the lower instrumental score of the two local models tested (2.42, Stable Audio 3 Medium 3.02).

**The larger model.** `acestep-v15-xl-turbo` is said to sound better, but it is a download of 20 GB and takes about 10 GB of the card. It would only fit if the planner left the card first, which `music.py` does not do yet.

# ACE Music v1 Flash

The successor, on trial since 29 December 2026 because of the tinny sound. `flash.py` drives it, with the same plans, page and votes as `music.py`.

| | |
| --- | --- |
| Program | [ACE Music v1 Flash](https://github.com/ACE-Music/ACE-Music-V1-Flash), in `%USERPROFILE%\source\ace-music` (or where `ACE_MUSIC_DIR` points): `bin`, `runtime` (4.5 GB), `models` (8.7 GB), `songs` |
| Licence | [its own](https://huggingface.co/ACE-Music/ACE-Music-V1-Flash/blob/main/LICENSE), accepted by the owner. Tunes may be used in games; free below 500 000 dollars of revenue a year |
| Service | `127.0.0.1:23765`, this computer only. Its log is `~/.config/acemusic/service.log` |

From nothing: put `acemusic.exe` from the [releases](https://github.com/ACE-Music/ACE-Music-V1-Flash/releases) into `bin`, then in PowerShell:

```powershell
$env:ACEMUSIC_RUNTIME_DIR = "$env:USERPROFILE\source\ace-music\runtime"
& "$env:USERPROFILE\source\ace-music\bin\acemusic.exe" setup
& "$env:USERPROFILE\source\ace-music\bin\acemusic.exe" download --models "$env:USERPROFILE\source\ace-music\models"
```

- **Memory.** The loaded service keeps about 14 of the 16 GB, so ACE-Step 1.5 does not fit beside it. `flash.py render` stops it at the end unless told to `--keep` it; `flash.py stop` stops it by hand.
- **First start.** It plays a tune of its own to warm up before the first wish. That is not a fault.
