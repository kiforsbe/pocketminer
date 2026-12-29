"use strict";

// The game's own letters: a chunky 5x7 pixel font, drawn from the pictures in
// this file, plus the few text helpers every screen needs (measuring, wrapping
// and writing money).
//
// Canvas text is always smoothed, which would break the rule that one art pixel
// is one picture pixel, so letters are painted as small squares instead. A
// finished string is kept as a little picture and reused, because painting
// letters square by square every frame would be slow.
(() => {
  // Each block is a row of letters: first their names, then their pixels, "#"
  // for ink. Letters may have any width. Rows 1-7 are the letter itself and
  // rows 8-9, when present, hang below the line (g, j, p, q, y).
  const LETTER_SHEET = [`
A     B     C     D     E    F    G     H     I   J     K     L    M
.###. ####. .###. ####. #### #### .#### #...# ### ..### #...# #... #.....#
#...# #...# #...# #...# #... #... #.... #...# .#. ...#. #..#. #... ##...##
#...# #...# #.... #...# #... #... #.... #...# .#. ...#. #.#.. #... #.#.#.#
##### ####. #.... #...# ###. ###. #..## ##### .#. ...#. ##... #... #..#..#
#...# #...# #.... #...# #... #... #...# #...# .#. ...#. #.#.. #... #.....#
#...# #...# #...# #...# #... #... #...# #...# .#. #..#. #..#. #... #.....#
#...# ####. .###. ####. #### #... .#### #...# ### .##.. #...# #### #.....#
`, `
N      O     P     Q     R     S     T     U     V     W       X     Y     Z
#....# .###. ####. .###. ####. .#### ##### #...# #...# #.....# #...# #...# #####
##...# #...# #...# #...# #...# #.... ..#.. #...# #...# #.....# #...# #...# ....#
#.#..# #...# #...# #...# #...# #.... ..#.. #...# #...# #.....# .#.#. .#.#. ...#.
#..#.# #...# ####. #...# ####. .###. ..#.. #...# #...# #..#..# ..#.. ..#.. ..#..
#...## #...# #.... #.#.# #.#.. ....# ..#.. #...# .#.#. #.#.#.# .#.#. ..#.. .#...
#....# #...# #.... #..#. #..#. ....# ..#.. #...# .#.#. ##...## #...# ..#.. #....
#....# .###. #.... .##.# #...# ####. ..#.. .###. ..#.. #.....# #...# ..#.. #####
`, `
a     b     c    d     e     f    g     h     i j   k    l  m       n
..... #.... .... ....# ..... ..## ..... #.... # ..# #... #. ....... .....
..... #.... .... ....# ..... .#.. ..... #.... . ... #... #. ....... .....
.###. ####. .### .#### .###. .#.. .#### ####. # ..# #..# #. ######. ####.
....# #...# #... #...# #...# ###. #...# #...# # ..# #.#. #. #..#..# #...#
.#### #...# #... #...# ##### .#.. #...# #...# # ..# ##.. #. #..#..# #...#
#...# #...# #... #...# #.... .#.. #...# #...# # ..# #.#. #. #..#..# #...#
.#### ####. .### .#### .###. .#.. .#### #...# # ..# #..# .# #..#..# #...#
..... ..... .... ..... ..... .... ....# ..... . ..# .... .. ....... .....
..... ..... .... ..... ..... .... .###. ..... . ##. .... .. ....... .....
`, `
o     p     q     r    s    t    u     v     w       x     y     z
..... ..... ..... .... .... .#.. ..... ..... ....... ..... ..... ....
..... ..... ..... .... .... .#.. ..... ..... ....... ..... ..... ....
.###. ####. .#### #.## .### ###. #...# #...# #..#..# #...# #...# ####
#...# #...# #...# ##.. #... .#.. #...# #...# #..#..# .#.#. #...# ...#
#...# #...# #...# #... .##. .#.. #...# #...# #..#..# ..#.. #...# .##.
#...# #...# #...# #... ...# .#.. #...# .#.#. #..#..# .#.#. #...# #...
.###. ####. .#### #... ###. ..## .#### ..#.. .##.##. #...# .#### ####
..... #.... ....# .... .... .... ..... ..... ....... ..... ....# ....
..... #.... ....# .... .... .... ..... ..... ....... ..... .###. ....
`, `
0     1    2     3     4     5     6     7     8     9
.###. .##. .###. .###. ...## ##### .###. ##### .###. .###.
#...# ###. #...# #...# ..#.# #.... #...# ....# #...# #...#
#...# .##. ....# ....# .#..# ####. #.... ...#. #...# #...#
#...# .##. ...#. ..##. #...# ....# ####. ...#. .###. .####
#...# .##. ..#.. ....# ##### ....# #...# ..#.. #...# ....#
#...# .##. .#... #...# ....# #...# #...# ..#.. #...# #...#
.###. #### ##### .###. ....# .###. .###. ..#.. .###. .###.
`, `
! " # $ % & ' ( ) * + , - . /
#. #.# .#.#. ..#.. ##..# .##.. # .# #. ..... ..... .. .... .. ...#
#. #.# .#.#. .#### ##..# #..#. # #. .# #.#.# ..... .. .... .. ...#
#. #.# ##### #.#.. ...#. #..#. . #. .# .###. ..#.. .. .... .. ..#.
#. ... .#.#. .###. ..#.. .##.. . #. .# ##### ##### .. #### .. ..#.
#. ... ##### ..#.# .#... #.#.# . #. .# .###. ..#.. .. .... .. .#..
.. ... .#.#. ####. #..## #..#. . #. .# #.#.# ..... ## .... ## .#..
#. ... .#.#. ..#.. #..## .##.# . .# #. ..... ..... ## .... ## #...
.. ... ..... ..... ..... ..... . .. .. ..... ..... .# .... .. ....
.. ... ..... ..... ..... ..... . .. .. ..... ..... #. .... .. ....
`, `
: ; < = > ? @ [ \\ ] ^ _ \` { | } ~
.. .. ...# .... #... .###. .###. ## #... ## ..#.. .... #. ..# # #.. .....
.. .. ..#. .... .#.. #...# #...# #. #... .# .#.#. .... .# .#. # .#. .....
## ## .#.. #### ..#. ....# #.### #. .#.. .# #...# .... .. .#. # .#. .#...
## ## #... .... ...# ...#. #.#.# #. .#.. .# ..... .... .. #.. # ..# #.#.#
.. .. .#.. #### ..#. ..#.. #.### #. ..#. .# ..... .... .. .#. # .#. ...#.
## ## ..#. .... .#.. ..... #.... #. ..#. .# ..... .... .. .#. # .#. .....
## ## ...# .... #... ..#.. .###. ## ...# ## ..... #### .. ..# # #.. .....
.. .# .... .... .... ..... ..... .. .... .. ..... .... .. ... . ... .....
.. #. .... .... .... ..... ..... .. .... .. ..... .... .. ... . ... .....
`, `
€ × → ← ↑ ↓ • … Å Ä Ö å ä ö
..###. ..... ...#... ...#... ..#.. ..#.. ... ..... ..#.. #...# #...# ..#.. #...# #...#
.#...# ..... ...##.. ..##... .###. ..#.. ... ..... .#.#. ..... ..... ..... ..... .....
####.. #...# ######. .###### ##### ..#.. .#. ..... .###. .###. .###. .###. .###. .###.
.#.... .#.#. ####### ####### ..#.. ..#.. ### ..... #...# #...# #...# ....# ....# #...#
####.. ..#.. ######. .###### ..#.. ##### .#. ..... ##### ##### #...# .#### .#### #...#
.#...# .#.#. ...##.. ..##... ..#.. .###. ... ..... #...# #...# #...# #...# #...# #...#
..###. #...# ...#... ...#... ..#.. ..#.. ... #.#.# #...# #...# .###. .#### .#### .###.
`];

  const LETTER_HEIGHT = 7;
  const BELOW_LINE = 2; // rows a "g" hangs below the line
  const SPACE_WIDTH = 3;
  const UNKNOWN = "?"; // drawn for a character the font does not have
  const KEPT_STRINGS = 400; // enough for the fullest screen several times over

  const inkRuns = (row, y) => [...row.matchAll(/#+/g)].map((ink) => ({ x: ink.index, y, length: ink[0].length }));

  // Turns the sheet into, per letter, its width and a list of ink runs
  // {x, y, length}, so a horizontal line is one rectangle instead of many.
  function readLetters() {
    const letters = new Map([[" ", { width: SPACE_WIDTH, runs: [] }]]);
    for (const block of LETTER_SHEET) {
      const [names, ...rows] = block.trim().split("\n").map((line) => line.trim().split(/\s+/));
      names.forEach((name, index) => {
        const picture = rows.map((row) => row[index]);
        letters.set(name, { width: picture[0].length, runs: picture.flatMap(inkRuns) });
      });
    }
    return letters;
  }

  const LETTERS = readLetters();

  const letterOf = (character) => LETTERS.get(character) ?? LETTERS.get(UNKNOWN);

  // Bold letters are one font pixel wider: every stroke is drawn thicker sideways.
  const advanceOf = (character, bold) => letterOf(character).width + 1 + (bold && character !== " " ? 1 : 0);

  function textWidth(text, { scale = 1, bold = false } = {}) {
    let width = 0;
    for (const character of String(text)) {
      width += advanceOf(character, bold);
    }
    return Math.max(0, width - 1) * scale; // no gap after the last letter
  }

  const textHeight = (scale = 1) => LETTER_HEIGHT * scale;

  // Breaks text into lines no wider than `width`. "\n" always starts a new line;
  // a single word that is too long keeps a line of its own.
  function wrapText(text, width, options = {}) {
    const lines = [];
    for (const paragraph of String(text).split("\n")) {
      let line = "";
      for (const word of paragraph.split(" ").filter(Boolean)) {
        const longer = line ? `${line} ${word}` : word;
        if (line && textWidth(longer, options) > width) {
          lines.push(line);
          line = word;
        } else {
          line = longer;
        }
      }
      lines.push(line);
    }
    return lines;
  }

  // Finished strings, oldest first, so the one unused the longest is dropped.
  const kept = new Map();

  function pictureOf(text, style) {
    const key = `${style.color}|${style.shade}|${style.outline}|${style.scale}|${style.bold}|${text}`;
    let picture = kept.get(key);
    if (picture) {
      kept.delete(key); // put back below, as the newest
    } else {
      picture = paintString(text, style, kept.size >= KEPT_STRINGS ? dropOldest() : document.createElement("canvas"));
    }
    kept.set(key, picture);
    return picture;
  }

  // Counting money makes new strings all the time; reusing the old canvas keeps
  // that from filling the memory.
  function dropOldest() {
    const [key, { canvas }] = kept.entries().next().value;
    kept.delete(key);
    return canvas;
  }

  // Big letters carry a thicker outline, or it would look thin beside them.
  const outlineWidth = ({ outline, scale }) => (outline ? Math.max(1, scale - 1) : 0);

  function paintString(text, style, canvas) {
    const { color, shade, outline, scale, bold } = style;
    const edge = outlineWidth(style);
    canvas.width = textWidth(text, style) + edge * 2;
    canvas.height = (LETTER_HEIGHT + BELOW_LINE) * scale + edge * 2;
    const context = canvas.getContext("2d");
    if (outline) {
      context.fillStyle = outline;
      eachRun(text, style, ({ x, y, length }) => context.fillRect(x * scale, y * scale, length * scale + edge * 2, scale + edge * 2));
    }
    eachRun(text, style, ({ x, y, length }) => {
      // `shade` colours the lower half, like the game's logo.
      context.fillStyle = shade && y >= LETTER_HEIGHT / 2 ? shade : color;
      context.fillRect(x * scale + edge, y * scale + edge, length * scale, scale);
    });
    return { canvas, edge };
  }

  function eachRun(text, { bold }, visit) {
    let left = 0;
    for (const character of text) {
      for (const run of letterOf(character).runs) {
        visit({ x: left + run.x, y: run.y, length: run.length + (bold ? 1 : 0) });
      }
      left += advanceOf(character, bold);
    }
  }

  // Draws one line of text. `y` is the top of the letters and `x` the left
  // edge, middle or right edge, depending on `align`. The outline lies outside.
  function drawText(context, text, x, y, { color = "#fff4d6", shade = null, outline = "#1a1020", scale = 1, align = "left", bold = false } = {}) {
    const line = String(text);
    if (!line) {
      return;
    }
    const style = { color, shade, outline, scale, bold };
    const width = textWidth(line, style);
    const left = align === "center" ? x - width / 2 : align === "right" ? x - width : x;
    const { canvas, edge } = pictureOf(line, style);
    context.drawImage(canvas, Math.round(left) - edge, Math.round(y) - edge);
  }

  const MONEY_UNITS = ["", "k", "M", "B", "T", "Qa", "Qi", "Sx", "Sp", "Oc", "No", "Dc"];
  const WHOLE_BELOW = 10000; // up to here every euro still matters to the player

  // Short money, three digits long: 950€, 12.3k€, 4.56M€. Always rounded down,
  // so the game never claims you have more than you do.
  function formatMoney(euros) {
    const sign = euros < 0 ? "-" : "";
    const amount = Math.floor(Math.abs(euros));
    if (amount < WHOLE_BELOW) {
      return `${sign}${amount}€`;
    }
    let unit = 0;
    let size = 1;
    while (unit < MONEY_UNITS.length - 1 && amount / size >= 1000) {
      unit += 1;
      size *= 1000;
    }
    const value = amount / size;
    const decimals = value < 10 ? 2 : value < 100 ? 1 : 0;
    // The tiny extra repairs divisions like 1.15 becoming 1.1499999.
    const short = Math.floor(value * 10 ** decimals + 1e-6) / 10 ** decimals;
    return `${sign}${short}${MONEY_UNITS[unit]}€`;
  }

  // Money to the last euro, for the mortgage: there even a small payment must
  // be seen to make a difference. 14992 becomes "14 992€".
  const formatFullMoney = (euros) => (euros >= 1e7 ? formatMoney(euros) : `${String(Math.floor(euros)).replace(/\B(?=(\d{3})+$)/g, " ")}€`);

  const hasLetter = (character) => LETTERS.has(character);

  Object.assign(PocketMiner, { drawText, textWidth, textHeight, wrapText, hasLetter, formatMoney, formatFullMoney });
})();
