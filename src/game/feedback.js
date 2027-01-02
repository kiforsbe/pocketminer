"use strict";

// Turns what happens in the game into sound, music and controller rumble.
//
// The rules of the game only leave events behind; this file decides how they
// sound and feel. Pictures are the business of src/render/effects.js.
(() => {
  const { LIFT_STOPS, LAYERS, SIREN_SECONDS, USUAL_VOLUME, centreOf, isFainting, layerAt, rumble, speechPlan, createPlaylist, regionOf } = PocketMiner;

  const sfx = (file, volume) => Object.freeze({ src: `assets/sfx/${file}.wav`, volume });
  const SOUNDS = Object.freeze({
    miningHitDirt: sfx("mining-hit-dirt", 0.3),
    miningHitSoft: sfx("mining-hit-soft", 0.3),
    miningHit: sfx("mining-hit", 0.3),
    blockBreak: sfx("block-break", 0.32),
    orePop: sfx("ore-pop", 0.3),
    coin: sfx("coin", 0.22),
    cashRegister: sfx("cash-register", 0.4),
    footstep: sfx("footstep", 0.12),
    jump: sfx("jump", 0.18),
    siren: sfx("halfway-siren", 0.45),
    countdown: sfx("shift-countdown", 0.4),
    tick: sfx("tick", 0.25),
    caught: sfx("player-death", 0.4),
    explode: sfx("bomb-explode", 0.3),
    chest: sfx("treasure-chest", 0.4),
    start: sfx("intro-start", 0.4),
    blob: sfx("blob", 0.5),
    door: sfx("door", 0.6),
    bombFuse: sfx("bomb-fuse", 0.25),
    baa: sfx("baa", 0.4),
    boing: sfx("boing", 0.25),
    squeak: sfx("squeak", 0.12),
    flutter: sfx("flutter", 0.35),
    fanfare: sfx("chest-fanfare", 0.55),
    reveal: sfx("chest-reveal", 0.55),
    jackpot: sfx("chest-jackpot", 0.6),
    stamp: sfx("stamp", 0.6),
    sold: sfx("mine-sold", 0.55),
    faint: sfx("faint", 0.6),
    ouch: sfx("ouch", 0.4),
    find: sfx("find", 0.35),
    creak: sfx("creak", 0.5),
    puff: sfx("puff", 0.45),
    snap: sfx("snap", 0.5),
    spit: sfx("spit", 0.35),
    boo: sfx("boo", 0.45),
    giggle: sfx("giggle", 0.35),
    cheat: sfx("cheat-code", 0.5),
  });

  const MUSIC = Object.freeze({ title: "Pocket Miner Theme", options: "Pocket Miner Theme", picture: "Pocket Miner Theme", password: "Pocket Miner Theme", enterPassword: "Pocket Miner Theme", replaceGame: "Pocket Miner Theme", demo: "Pocket Miner Theme 2", result: "Pickaxe_Waltz", skills: "Underground_Hearth", bombs: "Underground_Hearth", shop: "Underground_Hearth", cleared: "Underground_Hearth", agent: "Pickaxe_Waltz", mines: "Pickaxe_Waltz", perks: "Underground_Hearth", keepsakes: "Underground_Hearth", credits: "Pocket Miner Outro" });
  const BOSS_MUSIC = Object.freeze([["Gary", "Gary_II"], ["Garys_Dad"], ["Garys_Mum"], ["Grandma_Gary", "Grandma_Gary_II"]]); // by layer; they take turns from fight to fight
  const QUIET_SCREENS = Object.freeze(["pause", "map", "relics"]); // the tune goes on, softer
  const SIREN_MUSIC_RATE = 1.22; // the same tune, but now he is in a hurry
  // The music of a layer starts once he is this deep inside it and has stayed there this long.
  // Going back takes the same way beyond the border, so working along it changes nothing.
  const TRACK_CHANGE_BLOCKS = 5;
  const TRACK_CHANGE_SECONDS = 3;

  // Ore picked up in quick succession climbs a scale (semitones above the first).
  const SCALE = Object.freeze([0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24]);
  const STREAK_SECONDS = 1.1;
  const semitones = (steps) => 2 ** (steps / 12);
  // Who speaks on which screen: his voice in speech.js, and the function that knows his words.
  const TALKERS = Object.freeze({
    ...Object.fromEntries(["shop", "skills", "bombs", "relics", "perks", "keepsakes"].map((page) => [page, { voice: "mole", words: "keeperWords" }])),
    agent: { voice: "agent", words: "agentWords" }, mines: { voice: "agent", words: "minesWords" }, cleared: { voice: "bailiff", words: "bailiffWords" },
  });
  const NEAR_BAILIFF = 260; // his heartbeat is felt from this far

  const layerIndexAt = (row) => LAYERS.indexOf(layerAt(Math.max(0, row)));

  // The layer whose music fits when that of layer `playing` is on: another one only from
  // TRACK_CHANGE_BLOCKS beyond the border.
  function settledLayer(row, playing) {
    const [above, below] = [layerIndexAt(row - TRACK_CHANGE_BLOCKS), layerIndexAt(row + TRACK_CHANGE_BLOCKS)];
    return above > playing ? above : below < playing ? below : playing;
  }

  function createFeedback(audio) {
    let streak = 0;
    let streakLeft = 0;
    let trackLayer = 0;
    let trackShift = null; // the shift that tune belongs to
    let wasMuted = false;
    let fight = { boss: null, tune: null };
    const turns = new Map(); // layer -> which of the tunes of its boss is next
    let inNewLayer = 0;
    const playlist = createPlaylist();
    let untilHeartbeat = 0;
    let spokenAbout = null; // what somebody last talked about

    // Small changes in pitch keep the hundredth hit from sounding like the first.
    const varied = (spread = 0.12) => 1 - spread + Math.random() * spread * 2;

    // Each entry gets the event and `shake(strong, weak, milliseconds)` for the controller.
    const REACTIONS = {
      hit(event, shake) {
        audio.play(LAYERS[event.rock].hitSound, { rate: varied(), volume: event.order ? 0.5 : 1 });
        shake(0.12 + event.rock * 0.1, 0.25, 45); // harder rock kicks harder
      },
      break(event, shake) {
        audio.play("blockBreak", { rate: varied() - event.rock * 0.08, volume: 1 - (event.order ?? 0) * 0.2 });
        shake(0.3 + event.rock * 0.12, 0.4, 80);
        if (event.ore) {
          audio.play("orePop", { rate: varied(0.08) });
        }
      },
      collect(event, shake) {
        streak = streakLeft > 0 ? Math.min(SCALE.length - 1, streak + 1) : 0;
        streakLeft = STREAK_SECONDS;
        audio.play("coin", { rate: semitones(SCALE[streak]) * 0.8 });
        shake(0, 0.3, 30);
        if (event.full) {
          audio.play("countdown", { rate: 0.8 });
          shake(0.5, 0.5, 160);
        }
      },
      tube: () => audio.play("jump", { rate: 1.9 + Math.random() * 0.3, volume: 0.7 }), // fffwip
      deliver: () => audio.play("orePop", { rate: varied(0.2) + 0.3, volume: 0.6 }),
      ladder: () => audio.play("miningHitSoft", { rate: 1.6 + Math.random() * 0.2, volume: 0.7 }),
      creditLadder: () => audio.play("cashRegister", { rate: 0.8, volume: 0.5 }),
      step: () => audio.play("footstep", { rate: varied() }),
      jump: () => audio.play("jump", { rate: varied(0.05) * 0.85 }),
      land(_, shake) {
        audio.play("footstep", { rate: 0.7, volume: 2 });
        shake(0.25, 0, 60);
      },
      grubBite: () => audio.play("tick", { rate: 0.6 }),
      grubHit: () => audio.play("miningHitSoft", { rate: 1.3 }),
      grubPop(_, shake) {
        audio.play("chest", { rate: 1.2 });
        shake(0.6, 0.8, 200);
      },
      chestHit(_, shake) {
        audio.play("miningHitSoft", { rate: varied(0.06) * 0.8, volume: 1.4 });
        shake(0.3, 0.4, 70);
      },
      chestOpen({ kind }, shake) {
        audio.play("chest", { rate: kind === "gold" ? 0.9 : 1, volume: 1.4 });
        shake(0.7, 0.9, kind === "gold" ? 400 : 220);
      },
      stunt: () => audio.play("countdown", { rate: 1.5 }),
      stuntGo({ id }, shake) {
        audio.play("explode", { rate: { flop: 0.8, punch: 1.1, shout: 0.6, drill: 1.8 }[id], volume: 1.3 });
        shake(1, 0.8, id === "drill" ? 200 : 380);
      },
      skillChosen: () => audio.play("tick", { rate: 1.5 }),
      notReady: () => audio.play("miningHitSoft", { rate: 0.5, volume: 0.6 }),
      bonk(_, shake) {
        audio.play("miningHit", { rate: 0.5, volume: 2 });
        shake(1, 0.3, 220);
      },
      throw: ({ kind }) => audio.play(kind === "dolly" ? "baa" : "bombFuse", { rate: varied() }),
      noBombs: () => audio.play("miningHitSoft", { rate: 0.5, volume: 0.6 }),
      // The bigger the blast, the deeper.
      blast({ radius, kind }, shake) {
        audio.play("explode", { rate: Math.max(0.6, 1.45 - radius / 200), volume: kind === "slice" ? 0.6 : 1.3 });
        shake(Math.min(1, radius / 110), 0.7, 120 + radius);
      },
      baa: () => audio.play("baa", { rate: varied(), volume: 0.7 }),
      wildDolly: () => audio.play("baa", { rate: 0.9, volume: 1.4 }),
      puffed: () => audio.play("baa", { rate: 1.5 }),
      sheepJump: () => audio.play("boing", { rate: varied() }),
      teleport(_, shake) {
        audio.play("door", { rate: varied() });
        shake(0.5, 0.5, 160);
      },
      signUp: () => audio.play("miningHitSoft", { rate: 0.8 }),
      noSign: () => audio.play("miningHitSoft", { rate: 0.5, volume: 0.6 }),
      lunch: () => audio.play("orePop", { rate: 2, volume: 0.5 }),
      walled: () => audio.play("explode", { rate: 0.7 }),
      // Quick successions climb the same scale as ore does, just wetter.
      squish({ count }, shake) {
        audio.play("blob", { rate: 0.9 + (count % 10) * 0.05 });
        shake(0.2, 0.3, 60);
      },
      squishPrize: () => audio.play("chest", { rate: 1.4 }),
      unsquish: () => audio.play("blob", { rate: 1.7, volume: 0.35 }),
      hotFeet: () => audio.play("squeak", { rate: varied() * 0.6, volume: 0.6 }),
      scurry: ({ kind }) => kind === "mouse" && audio.play("squeak", { rate: varied() }),
      batWakes: () => audio.play("flutter", { rate: varied() }),
      pop: () => audio.play("explode", { rate: 1.6 + Math.random() * 0.5, volume: 0.45 }),
      crater(_, shake) {
        audio.play("explode", { rate: 0.55, volume: 1.6 });
        shake(1, 0.8, 420);
      },
      suck: () => audio.play("jump", { rate: 0.35, volume: 2 }),
      bang(_, shake) {
        audio.play("explode", { rate: 1.3 });
        shake(0.6, 0.6, 160);
      },
      fuse: () => audio.play("tick", { rate: 2, volume: 0.8 }),
      stomp(_, shake) {
        audio.play("explode", { rate: 0.9, volume: 0.8 });
        shake(0.9, 0.2, 180);
      },
      boing: () => audio.play("jump", { rate: 1.5, volume: 1.6 }),
      lucky: () => audio.play("coin", { rate: 1.7 }),
      sneeze: () => audio.play("orePop", { rate: 1.6 }),
      song: () => [0, 1, 2].forEach((chirp) => audio.play("tick", { rate: 2.4 + chirp * 0.5, volume: 0.7 })),
      moreTime: () => audio.play("tick", { rate: 0.8, volume: 2 }),
      bailiffFooled: () => audio.play("caught", { rate: 1.4, volume: 0.6 }),
      bossWake: () => audio.play("caught", { rate: 0.6 }),
      bossLeap: () => audio.play("jump", { rate: 0.4, volume: 2 }),
      bossLand(_, shake) {
        audio.play("explode", { rate: 0.7 });
        shake(1, 0.4, 260);
      },
      bossHit: ({ weak }) => audio.play("miningHitSoft", { rate: weak ? 1.5 : 1.1, volume: 1.3 }),
      bossBump(_, shake) {
        audio.play("caught", { rate: 1.3, volume: 0.8 });
        shake(0.9, 0.9, 260);
      },
      bossDown(_, shake) {
        audio.play("explode", { rate: 0.6, volume: 1.5 });
        audio.play("chest", { rate: 0.8, volume: 1.5 });
        shake(1, 1, 700);
      },
      chips: ({ made }) => audio.play(made ? "jackpot" : "find", { rate: made ? 1.1 : 1.6 }),
      tooth() {
        audio.play("jackpot", { rate: 1.25 });
      },
      siren(_, shake) {
        audio.play("siren");
        shake(0.8, 0.8, 500);
      },
      tick: () => audio.play("tick", { volume: 1.6 }),
      crumble: () => audio.play("miningHitDirt", { rate: 0.6, volume: 0.5 }),
      rockfall({ hurts }, shake) {
        audio.play("blockBreak", { rate: 0.7 });
        if (hurts) {
          shake(0.9, 0.5, 220);
        }
      },
      caught(_, shake) {
        audio.play("caught");
        shake(1, 1, 450);
      },
      over: ({ reason }) => reason !== "fainted" && audio.play(reason === "home" ? "cashRegister" : "caught"), // the sad tune has been played by then
      hurt(_, shake) {
        audio.play("ouch", { rate: varied() });
        shake(0.9, 0.6, 180);
      },
      faint: () => audio.play("faint"),
      find: ({ heals }) => audio.play("find", { rate: heals ? 0.8 : varied(0.05) }),
      creak: () => audio.play("creak"),
      boardsBreak(_, shake) {
        audio.play("blockBreak", { rate: 0.6 });
        audio.play("creak", { rate: 1.5, volume: 0.6 });
        shake(0.8, 0.4, 200);
      },
      click: () => audio.play("tick", { rate: 0.5, volume: 1.6 }),
      spores: () => audio.play("puff"),
      snap(_, shake) {
        audio.play("snap");
        shake(0.8, 0.8, 120);
      },
      trapOpens: () => audio.play("snap", { rate: 0.7, volume: 0.5 }),
      hatOn: () => audio.play("blob", { rate: 0.7 }),
      hatOff: () => audio.play("blob", { rate: 1.2 }),
      splat: () => audio.play("blob"),
      ratSees: () => audio.play("squeak", { rate: 1.4, volume: 1.5 }),
      robbed: () => audio.play("giggle", { rate: 1.3 }),
      deepBreath: () => audio.play("puff", { rate: 1.6, volume: 0.5 }),
      spit: () => audio.play("spit", { rate: varied() }),
      swat: () => audio.play("snap", { rate: 1.5, volume: 0.6 }),
      chestWakes: () => audio.play("creak", { rate: 1.4 }),
      chestHops: () => audio.play("blob", { rate: 0.6 * varied(), volume: 0.4 }),
      bite: () => audio.play("snap", { rate: 0.8 }),
      haunts: () => audio.play("boo", { rate: 0.8, volume: 0.6 }),
      boo: () => { audio.play("boo"); audio.play("giggle"); },
      monsterHit: () => audio.play("miningHitSoft", { rate: 1.3 }),
      monsterDown: () => audio.play("orePop", { rate: 0.8 }),
    };

    const MENU_SOUNDS = {
      move: () => audio.play("tick", { rate: 1.5, volume: 0.6 }),
      choose: () => audio.play("tick"),
      buy: () => audio.play("cashRegister", { rate: varied(0.06) }),
      pay: () => audio.play("coin", { rate: 0.8 }),
      chestShow: () => audio.play("fanfare"),
      chestLid: () => audio.play("chest"),
      reelStop: () => audio.play("cashRegister", { rate: 1.3, volume: 0.8 }),
      chestSkip: () => audio.stop("fanfare"),
      reveal: () => audio.play("reveal"),
      jackpot: () => audio.play("jackpot"),
      stamp: () => audio.play("stamp"),
      sold: () => audio.play("sold"),
      cheat: () => audio.play("cheat"),
      "tickle:mole": () => audio.play("squeak", { rate: 0.75 * varied(), volume: 0.7 }),
      "tickled:mole": () => { audio.play("squeak", { rate: 0.6 }); audio.play("boing", { rate: 0.8, volume: 0.6 }); },
      "tickled:agent": () => { audio.play("orePop", { rate: 0.7 }); audio.play("coin", { rate: 1.3 }); },
      "tickled:bailiff": () => { audio.play("boing", { rate: 1.3 }); audio.play("squeak", { rate: 0.45, volume: 0.6 }); },
      "tickle:agent": () => audio.play("coin", { rate: 0.8 * varied() }),
      "tickle:bailiff": () => audio.play("boing", { rate: 0.6 * varied(), volume: 0.7 }),
      refuse: () => audio.play("miningHitSoft", { rate: 0.6 }),
    };

    // Two beats that come faster as he gets closer. Felt before he is seen.
    function heartbeat({ miner, entities }, shake, seconds) {
      const bailiff = entities.first("bailiff");
      untilHeartbeat -= seconds;
      if (!bailiff || untilHeartbeat > 0) {
        return;
      }
      const { x, y } = centreOf(miner);
      const distance = Math.hypot(x - bailiff.position.x, y - bailiff.position.y);
      if (distance < NEAR_BAILIFF) {
        untilHeartbeat = 0.35 + (distance / NEAR_BAILIFF) * 0.8;
        shake(0.5 * (1 - distance / NEAR_BAILIFF) + 0.1, 0, 90);
      }
    }

    // The mole, the agent and the Bailiff mumble about whatever is chosen. They start over when
    // the selection moves, but not after every purchase, or holding the button would make
    // them stutter.
    function letThemTalk(session) {
      const talker = TALKERS[session.screen];
      const about = talker && session.selected ? PocketMiner.speechTopic(session) : null;
      if (about === spokenAbout) {
        return;
      }
      spokenAbout = about;
      if (about) {
        audio.speak(speechPlan(PocketMiner[talker.words](session), talker.voice)); // the lines live with the screens, which load later
      } else {
        audio.hush();
      }
    }

    // The tune of the next fight with the boss of a layer. The first one is drawn by lot.
    function bossTune(layer) {
      const tunes = BOSS_MUSIC[layer];
      if (!turns.has(layer)) {
        turns.set(layer, Math.floor(Math.random() * tunes.length));
      }
      return tunes[turns.get(layer) % tunes.length];
    }

    // One boss keeps his tune for the whole shift, also when he dozes off in between.
    function fightTune(boss) {
      if (fight.boss !== boss) {
        fight = { boss, tune: bossTune(boss.layer) };
        turns.set(boss.layer, turns.get(boss.layer) + 1);
      }
      return fight.tune;
    }

    // Fetches the tunes likely to be wanted after this one, so they do not start late.
    let fetchedAhead = "";
    function fetchAhead(tunes) {
      const key = tunes.join(" ");
      if (audio.settings.music && key !== fetchedAhead) {
        fetchedAhead = key;
        audio.prefetchMusic(tunes);
      }
    }

    // A place in the playlist, and the tune that will be heard there.
    const placeOf = (economy, layer) => `${economy.region} ${layer}`;
    const tuneAhead = (economy, layer) => playlist.peek(placeOf(economy, layer), regionOf(economy).tunes[layer]);

    // What may come after a screen with music of its own: the demo after the title, the top
    // of the mine after everything else.
    // The layer is the one the lift goes to first, where his next shift starts.
    function afterMenu({ screen, economy }) {
      const layer = layerIndexAt(LIFT_STOPS[economy.levels.lift]);
      return [screen === "title" ? MUSIC.demo : MUSIC.shop, tuneAhead(economy, layer)];
    }

    // From the mine: the boss of this layer, the next layer, and the pay slip and shop after.
    function afterLayer(economy, layer) {
      return [bossTune(layer), ...(regionOf(economy).tunes[layer + 1] ? [tuneAhead(economy, layer + 1)] : []), MUSIC.result, MUSIC.shop];
    }

    // Menus change tunes quickly. In the mine the tune follows the layer, but only when he is
    // well inside it and stays, so digging along a border does not make it flicker. An
    // awake boss has a tune of its own.
    function chooseMusic(session, seconds) {
      const { screen, shift } = session;
      const outCold = screen === "shift" && isFainting(shift); // the sad tune plays alone
      const inBreak = (screen === "relics" && session.relicsFrom === "pause") || (screen === "picture" && session.pictureFrom === "pause");
      audio.duckMusic(outCold ? 0 : QUIET_SCREENS.includes(screen) || inBreak ? 0.45 : screen === "chest" ? 0.3 : 1);
      const tune = inBreak ? null : MUSIC[screen === "relics" ? "skills" : screen];
      if (tune) {
        trackShift = null;
        audio.playMusic(tune);
        fetchAhead(afterMenu(session));
        return;
      }
      const row = Math.floor(shift.miner.position.y / 32);
      const begins = trackShift !== shift;
      const before = trackLayer;
      const layer = begins ? layerIndexAt(row) : settledLayer(row, trackLayer);
      inNewLayer = layer === trackLayer ? 0 : inNewLayer + seconds;
      if (inNewLayer > TRACK_CHANGE_SECONDS || begins) {
        trackLayer = layer;
        trackShift = shift;
      }
      const fighting = shift.entities.with("boss").find(({ boss }) => boss.mood !== "asleep");
      const rate = shift.timeLeft < SIREN_SECONDS && screen !== "demo" ? SIREN_MUSIC_RATE : 1;
      if (fighting) {
        audio.playMusic(fightTune(fighting.boss), { rate, loopOnly: true });
        return;
      }
      // A tune goes on where it was interrupted, by a boss, another layer or the end of the last
      // shift. When its turn is over in the middle of a shift, it ends with its loop.
      const starts = begins || trackLayer !== before;
      const region = regionOf(shift.economy);
      const { tune: name, fresh } = playlist.next(placeOf(shift.economy, trackLayer), region.tunes[trackLayer], { seconds, starts, mayChange: rate === 1, lengthOf: audio.lengthOf });
      audio.playMusic(name, { rate, calm: !begins, resume: !fresh, seam: fresh && !starts });
      fetchAhead(afterLayer(shift.economy, trackLayer));
    }

    return {
      // Call once per simulation step, after updateSession.
      update(session, gamepad, seconds) {
        const shake = (strong, weak, milliseconds) => {
          if (session.settings.vibration && session.screen !== "demo") {
            rumble(gamepad, { strong, weak, milliseconds });
          }
        };
        const loudness = (level) => (session.muted ? 0 : (level / USUAL_VOLUME) ** 1.5); // ears notice small steps at the quiet end
        Object.assign(audio.settings, { sound: loudness(session.settings.sound), music: loudness(session.settings.music) });
        if (session.muted && !wasMuted) {
          audio.silence();
        }
        wasMuted = session.muted;
        streakLeft -= seconds;
        for (const event of session.events) {
          REACTIONS[event.type]?.(event, shake);
        }
        for (const sound of session.sounds) {
          MENU_SOUNDS[sound]?.();
        }
        if (session.screen === "shift") {
          heartbeat(session.shift, shake, seconds);
        }
        letThemTalk(session);
        chooseMusic(session, seconds);
      },
    };
  }

  Object.assign(PocketMiner, { BOSS_MUSIC, MUSIC, SOUNDS, createFeedback });
})();
