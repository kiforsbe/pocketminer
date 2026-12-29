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
