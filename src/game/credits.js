"use strict";

// The credits: who made the game, as a list of blocks that roll by, where each block is and
// how fast they roll. The people and facts here must agree with CREDITS.md. How it all looks
// is in src/render/ui/credits.js; nothing here draws.
(() => {
  const { live, say } = PocketMiner;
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
  // Names of people, songs and tools are written here. Everything else is a key to src/lang.
  const said = (block, field, key, ...args) => live(block, field, () => say(key, ...args));
  const heading = (id) => said({ kind: "heading" }, "text", `credits.heading.${id}`);
  const role = (job, ...names) => said({ kind: "role", names }, "job", `credits.role.${job}`);
  const line = (text) => ({ kind: "line", text });
  const saidLine = (key, ...args) => said({ kind: "line" }, "text", key, ...args);
  const song = (title, maker) => ({ kind: "song", title, maker });
  // The words of one of the cast are [name, as, ...notes].
  const cast = (figure, tall) => {
    const words = () => say(`credits.cast.${figure}`);
    const block = { kind: "cast", figure, tall };
    live(block, "name", () => words()[0]);
    live(block, "as", () => words()[1]);
    return live(block, "notes", () => words().slice(2));
  };
  const parade = (...figures) => ({ kind: "parade", figures });
  const gap = (pixels = 70) => ({ kind: "gap", pixels });

  const CREDITS = Object.freeze([
    said({ kind: "logo", text: "POCKET MINER" }, "below", "credits.by", KIM),
    gap(),
    heading("credits"),
    role("director", KIM),
    role("producer", KIM),
    role("firstCo", "Claude"),
    role("co", "GitHub Copilot"),
    role("executive", KIM),
    gap(),
    heading("cast"),
    cast("miner", 56),
    cast("mole", 176),
    cast("bailiff", 72),
    cast("agent", 248),
    cast("gary", 112),
    cast("dad", 112),
    cast("mum", 112),
    cast("grandma", 112),
    cast("kevin", 60),
    cast("dolly", 60),
    cast("grub", 48),
    cast("bat", 48),
    cast("crowd", 40),
    cast("lift", 96),
    cast("bare", 56),
    gap(),
    heading("design"),
    role("gameDesign", KIM),
    role("implementation", "Claude Code (Opus 5.6)"),
    live(role("pictures"), "names", () => ["GPT image generation in Codex", say("credits.scripts")]),
    role("tester", KIM),
    gap(30),
    parade("miner", "bailiff"),
    gap(30),
    heading("first"),
    role("implementation", "GitHub Copilot"),
    role("attract", "Claude Fable 5"),
    role("tester", "GitHub Copilot", "Claude Fable 5", KIM),
    role("support", "Microsoft Copilot"),
    role("art", "GitHub Copilot", "Google Gemini"),
    gap(),
    heading("team"),
    role("creative", KIM),
    role("prompt", KIM),
    gap(),
    heading("catering"),
    line(KIM),
    gap(30),
    parade("grub", "grub", "grub", "dolly"),
    gap(30),
    heading("songs"),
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
    saidLine("credits.produced", KIM),
    saidLine("credits.notBailiff"),
    gap(),
    heading("tools"),
    line("PyMusicLooper"),
    line("Affinity"),
    line("ACE Music and ACE-Step"),
    saidLine("credits.pickaxe"),
    gap(),
    heading("books"),
    ...[0, 1, 2].map((index) => live({ kind: "line" }, "text", () => say("credits.books")[index])),
    gap(),
    heading("small"),
    saidLine("credits.noGrubs"),
    saidLine("credits.noSheep"),
    saidLine("credits.teeth"),
    gap(24),
    line("GNU Affero General Public License v3"),
    saidLine("credits.share"),
    gap(160),
    said(said({ kind: "logo" }, "text", "credits.thanks"), "below", "credits.bankWaits"),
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
      // Not a copy, which would keep the words of one language.
      Object.assign(block, { y, height: HEIGHTS[block.kind](block) });
      y += block.height;
      return block;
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
