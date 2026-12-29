"use strict";

// The credits: who made the game, as a list of blocks that roll by, where each block is and
// how fast they roll. The people and facts here must agree with CREDITS.md. How it all looks
// is in src/render/ui/credits.js; nothing here draws.
(() => {
  const { STEP } = PocketMiner;

  const KIM = "Kim Forsberg";

  // Kinds of blocks:
  //   logo      the name of the game, with a line below it
  //   heading   the title of a part
  //   role      a job on the left and the names of who did it on the right
  //   line      one line in the middle
  //   song      a tune and who made it
  //   cast      somebody from the game in the flesh. `figure` is his drawing in FIGURES in
  //             ui/credits.js and `tall` the pixels he needs; `as` and `notes` stand beside him
  //   parade    figures crossing the picture, one behind the other
  //   gap       nothing, so many pixels of it
  // Nothing is wrapped: a test checks that every line fits.
  const heading = (text) => ({ kind: "heading", text });
  const role = (job, ...names) => ({ kind: "role", job, names });
  const line = (text) => ({ kind: "line", text });
  const song = (title, maker) => ({ kind: "song", title, maker });
  const cast = (figure, tall, name, as, ...notes) => ({ kind: "cast", figure, tall, name, as, notes });
  const parade = (...figures) => ({ kind: "parade", figures });
  const gap = (pixels = 70) => ({ kind: "gap", pixels });

  const CREDITS = Object.freeze([
    { kind: "logo", text: "POCKET MINER", below: `A game by ${KIM}` },
    gap(),
    heading("Credits"),
    role("Director", KIM),
    role("Producer", KIM),
    role("First Co-Producer", "Claude"),
    role("Co-Producer", "GitHub Copilot"),
    role("Executive Producer", KIM),
    gap(),
    heading("Cast"),
    cast("miner", 56, "The Miner", "as himself", "Did all his own stunts.", "Regrets most of them."),
    cast("mole", 176, "The Mole", "as the shopkeeper", "Ticklish. You did not hear it from us."),
    cast("bailiff", 72, "The Bailiff", "as the consequences", "Walks through walls.", "Has never once used a door."),
    cast("agent", 248, "The Estate Agent", "as a weasel", "Is a weasel."),
    cast("gary", 112, "Gary", "as the large problem", "Would like to say hello to his mum."),
    cast("dad", 112, "Gary's Dad", "as the moustache", "Slept through the whole production."),
    cast("mum", 112, "Gary's Mum", "as Gary's mum", "Says hello back."),
    cast("grandma", 112, "Grandma Gary", "as the final word", "Knitted her own costume."),
    cast("kevin", 60, "Kevin", "as the nephew", "We still do not talk about Gary."),
    cast("dolly", 60, "Dolly", "as a sheep with a fuse", "Did every scene in one take.", "There was never a second."),
    cast("grub", 48, "A Grub", "as all the grubs", "Ate the script."),
    cast("bat", 48, "A Bat", "as a sleeping bat", "Please scroll quietly."),
    cast("crowd", 40, "Blob, Beetle, Mouse and Worm", "as the crowd", "Paid in moss."),
    cast("lift", 96, "The Lift", "as the way home", "A career of ups and downs."),
    cast("bare", 56, "The Trousers", "as security for a loan", "Could not be here today."),
    gap(),
    heading("Design and Development"),
    role("Game Design", KIM),
    role("Implementation", "Claude Code (Opus 5.6)"),
    role("Pictures", "GPT image generation in Codex", "and a heap of scripts"),
    role("Tester", KIM),
    gap(30),
    parade("miner", "bailiff"),
    gap(30),
    heading("The First Version"),
    role("Implementation", "GitHub Copilot"),
    role("Attract Mode AI", "Claude Fable 5"),
    role("Tester", "GitHub Copilot", "Claude Fable 5", KIM),
    role("Technical Support", "Microsoft Copilot"),
    role("Art Design", "GitHub Copilot", "Google Gemini"),
    gap(),
    heading("Creative Team"),
    role("Creative Director", KIM),
    role("Prompt Engineer", KIM),
    gap(),
    heading("Catering"),
    line(KIM),
    gap(30),
    parade("grub", "grub", "grub", "dolly"),
    gap(30),
    heading("Songs"),
    song("Pocket Miner Theme", "Suno"),
    song("Pocket Miner Theme 2", "Suno"),
    song("Pocket Miner Outro", "Suno"),
    song("Pickaxe Waltz", "Google Gemini"),
    song("Underground Hearth", "Google Gemini"),
    song("Absolute Zero I and II", "ACE Music v1 Flash"),
    song("Abyssal Crown I and II", "ACE Music v1 Flash"),
    song("Basalt Forge I and II", "ACE Music v1 Flash"),
    song("Damp Cellar I and II", "ACE Music v1 Flash"),
    song("Gary I and II", "ACE Music v1 Flash"),
    song("Gary's Dad", "ACE Music v1 Flash"),
    song("Gary's Mum", "ACE Music v1 Flash"),
    song("Grandma Gary I and II", "ACE Music v1 Flash"),
    song("Mammoth Freezer I and II", "ACE Music v1 Flash"),
    song("Mummy's Cellar I and II", "ACE Music v1 Flash"),
    song("Mushroom Mulch I and II", "ACE Music v1 Flash"),
    song("Permafrown I and II", "ACE Music v1 Flash"),
    song("Sand, Mostly I, II and III", "ACE Music v1 Flash"),
    song("Sandwich Stone I and II", "ACE Music v1 Flash"),
    song("Shale Shelf I and II", "ACE Music v1 Flash"),
    song("Spore Loser I and II", "ACE Music v1 Flash"),
    song("The Big Fungus I and II", "ACE Music v1 Flash"),
    song("The Hot Bit I and II", "ACE Music v1 Flash"),
    song("Topsoil Vein I and II", "ACE Music v1 Flash"),
    song("Yellow Snow I and II", "ACE Music v1 Flash"),
    line(`All of them produced by ${KIM}.`),
    line("None of them performed by the Bailiff. He offered."),
    gap(),
    heading("Supporting Tools"),
    line("PyMusicLooper"),
    line("Affinity"),
    line("ACE Music and ACE-Step"),
    line("A pickaxe"),
    gap(),
    heading("The Books"),
    line("The first version was made in 3 days, on a budget of 20€ in"),
    line("GitHub Copilot credits and 85€ in living expenses."),
    line("The bank would like to talk about that."),
    gap(),
    heading("Small Print"),
    line("No grubs were harmed. Some were popped."),
    line("No sheep was used twice."),
    line("The teeth were like that when we found them."),
    gap(24),
    line("GNU Affero General Public License v3"),
    line("Take the game apart, dig around in it, and share what you find."),
    gap(160),
    { kind: "logo", text: "Thanks for playing", below: "Now back to work. The bank is still waiting." },
  ]);

  const ROW = 18; // from one line of text to the next
  const HEIGHTS = Object.freeze({
    logo: () => 62,
    heading: () => 44,
    role: ({ names }) => names.length * ROW + 6,
    line: () => ROW,
    song: () => ROW * 2 + 8,
    cast: ({ tall }) => tall + 36, // some air, and the floor he stands on
    parade: () => 90,
    gap: ({ pixels }) => pixels,
  });

  // Where every block is: [{ ...block, y, height }], y counted from the top of the roll.
  function layOut(blocks) {
    let y = 0;
    return blocks.map((block) => {
      const placed = { ...block, y, height: HEIGHTS[block.kind](block) };
      y += placed.height;
      return placed;
    });
  }

  const CREDITS_ROLL = Object.freeze(layOut(CREDITS));

  const SLOW = 42; // pixels per second: every joke can be read, and nobody falls asleep
  const FAST = 260;
  const EASING = 8; // how quickly the speed changes; higher is more sudden
  const FIRST_LOOK = 0.62; // the roll begins with its top this far above the lower edge
  const LAST_LOOK = 6; // seconds the last words stay before the title comes back

  // How far the roll goes: until the last words are in the middle of the picture.
  function lastScroll(height) {
    const last = CREDITS_ROLL.at(-1);
    return last.y + last.height / 2 + height / 2;
  }

  // The state of the screen: `scroll` is how many pixels of the roll have come up over
  // the lower edge of the picture, `ended` for how many seconds it has been at the end.
  const startCredits = (height) => ({ scroll: Math.round(height * FIRST_LOOK), first: Math.round(height * FIRST_LOOK), speed: SLOW, ended: 0, letGo: false });

  // Rolls on by one STEP. `faster` and `up` are true while their buttons are held. Returns
  // true when it is over. The press that opened the screen counts only once it was let go.
  function rollCredits(credits, { faster, up }, height) {
    credits.letGo ||= !faster;
    const wanted = up ? -FAST : faster && credits.letGo ? FAST : SLOW;
    credits.speed += (wanted - credits.speed) * Math.min(1, EASING * STEP);
    const end = lastScroll(height);
    credits.scroll = Math.max(credits.first, Math.min(end, credits.scroll + credits.speed * STEP));
    credits.ended = credits.scroll >= end ? credits.ended + STEP : 0;
    return credits.ended >= LAST_LOOK;
  }

  Object.assign(PocketMiner, { CREDITS_ROLL, lastScroll, rollCredits, startCredits });
})();
