"use strict";

// The game's own letters, drawn from the pictures in this file, plus the few text
// helpers every screen needs (measuring, wrapping and writing money). It must not
// know about any screen.
//
// There are two alphabets. The body letters are 10 pixels high with strokes two
// pixels wide, so they can be read from a sofa; they are `scale: 1`. The headline
// letters are drawn 7 high and only ever used enlarged with rounded steps, for
// headings and numbers; see SIZES.
//
// Canvas text is always smoothed, which would break the rule that one art pixel
// is one picture pixel, so letters are painted as small squares instead. A
// finished string is kept as a little picture and reused, because painting
// letters square by square every frame would be slow.
(() => {
  // Each block is a row of letters: first their names, then their pixels, "#"
  // for ink. Letters may have any width. Rows 1-10 are the letter itself and rows
  // 11-13, when present, hang below the line (g, j, p, q, y).
  const BODY_SHEET = [`
A        B        C        D        E       F       G        H        I    J
..####.. #######. .######. ######.. ####### ####### .######. ##....## #### .....##
.######. ######## ######## #######. ####### ####### ######## ##....## .##. .....##
###..### ##....## ##....## ##...### ##..... ##..... ##....## ##....## .##. .....##
##....## ##....## ##...... ##....## ##..... ##..... ##...... ##....## .##. .....##
##....## #######. ##...... ##....## ######. ######. ##..#### ######## .##. .....##
######## #######. ##...... ##....## ######. ######. ##..#### ######## .##. .....##
######## ##....## ##...... ##....## ##..... ##..... ##....## ##....## .##. .....##
##....## ##....## ##....## ##...### ##..... ##..... ##....## ##....## .##. ##...##
##....## ######## ######## #######. ####### ##..... ######## ##....## .##. #######
##....## #######. .######. ######.. ####### ##..... .######. ##....## #### .#####.
`, `
K        L       M          N        O        P        Q        R        S
##...### ##..... ##......## ##....## .######. #######. .######. #######. .######.
##..###. ##..... ###....### ###...## ######## ######## ######## ######## ########
##.###.. ##..... ####..#### ####..## ##....## ##....## ##....## ##....## ##....##
#####... ##..... ########## #####.## ##....## ##....## ##....## ##....## ###.....
####.... ##..... ##.####.## ##.##### ##....## ##....## ##....## ######## #######.
####.... ##..... ##..##..## ##..#### ##....## ######## ##....## #######. .#######
#####... ##..... ##......## ##...### ##....## #######. ##.##.## ##.###.. .....###
##.###.. ##..... ##......## ##....## ##....## ##...... ##..#### ##..###. ##....##
##..###. ####### ##......## ##....## ######## ##...... #######. ##...### ########
##...### ####### ##......## ##....## .######. ##...... .####.## ##....## .######.
`, `
T        U        V        W          X        Y        Z
######## ##....## ##....## ##......## ##....## ##....## ########
######## ##....## ##....## ##......## ###..### ##....## ########
...##... ##....## ##....## ##......## .######. ###..### .....###
...##... ##....## ##....## ##......## ..####.. .######. ....###.
...##... ##....## ##....## ##..##..## ...##... ..####.. ...###..
...##... ##....## ###..### ##..##..## ...##... ...##... ..###...
...##... ##....## .##..##. ##.####.## ..####.. ...##... .###....
...##... ##....## .######. ########## .######. ...##... ###.....
...##... ######## ..####.. ####..#### ###..### ...##... ########
...##... .######. ...##... ###....### ##....## ...##... ########
`, `
a       b       c      d       e       f     g       h       i  j    k       l
....... ##..... ...... .....## ....... ..### ....... ##..... ## ..## ##..... ##.
....... ##..... ...... .....## ....... .#### ....... ##..... ## ..## ##..... ##.
....... ##..... ...... .....## ....... .##.. ....... ##..... .. .... ##..... ##.
.#####. ######. .##### .###### .#####. ##### .###### ######. ## ..## ##..### ##.
.###### ####### ###### ####### ####### ##### ####### ####### ## ..## ##.###. ##.
.....## ##...## ##.... ##...## ##...## .##.. ##...## ##...## ## ..## #####.. ##.
.###### ##...## ##.... ##...## ####### .##.. ##...## ##...## ## ..## ####... ##.
##...## ##...## ##.... ##...## ##..... .##.. ##...## ##...## ## ..## #####.. ##.
####### ####### ###### ####### ####### .##.. ####### ##...## ## ..## ##.###. ###
.###### ######. .##### .###### .#####. .##.. .###### ##...## ## ..## ##..### .##
....... ....... ...... ....... ....... ..... .....## ....... .. ..## ....... ...
....... ....... ...... ....... ....... ..... ####### ....... .. #### ....... ...
....... ....... ...... ....... ....... ..... ######. ....... .. ###. ....... ...
`, `
m          n       o       p       q       r     s      t     u       v
.......... ....... ....... ....... ....... ..... ...... ..... ....... ........
.......... ....... ....... ....... ....... ..... ...... .##.. ....... ........
.......... ....... ....... ....... ....... ..... ...... .##.. ....... ........
#########. ######. .#####. ######. .###### ##.## .##### ##### ##...## ##....##
########## ####### ####### ####### ####### ##### ###### ##### ##...## ##....##
##..##..## ##...## ##...## ##...## ##...## ###.. ##.... .##.. ##...## ###..###
##..##..## ##...## ##...## ##...## ##...## ##... .####. .##.. ##...## .##..##.
##..##..## ##...## ##...## ##...## ##...## ##... ....## .##.. ##...## .######.
##..##..## ##...## ####### ####### ####### ##... ###### .#### ####### ..####..
##..##..## ##...## .#####. ######. .###### ##... #####. ..### .###### ...##...
.......... ....... ....... ##..... .....## ..... ...... ..... ....... ........
.......... ....... ....... ##..... .....## ..... ...... ..... ....... ........
.......... ....... ....... ##..... .....## ..... ...... ..... ....... ........
`, `
w          x       y       z
.......... ....... ....... .......
.......... ....... ....... .......
.......... ....... ....... .......
##......## ##...## ##...## #######
##..##..## ###.### ##...## #######
##..##..## .#####. ##...## ...###.
##..##..## ..###.. ##...## ..###..
##.####.## .#####. ##...## .###...
.########. ###.### ####### #######
..##..##.. ##...## .###### #######
.......... ....... .....## .......
.......... ....... ####### .......
.......... ....... ######. .......
`, `
0       1      2       3       4        5       6       7       8       9
.#####. ..##.. .#####. .#####. ....###. ####### .#####. ####### .#####. .#####.
####### .###.. ####### ####### ...####. ####### ####### ####### ####### #######
##...## ####.. ##...## ##...## ..##.##. ##..... ##...## .....## ##...## ##...##
##...## ..##.. .....## .....## .##..##. ######. ##..... ....### ##...## ##...##
##...## ..##.. ....### ..####. ##...##. ####### ######. ....##. .#####. #######
##...## ..##.. ...###. ..####. ######## .....## ####### ...###. ####### .######
##...## ..##.. ..###.. .....## ######## .....## ##...## ...##.. ##...## .....##
##...## ..##.. .###... ##...## .....##. ##...## ##...## ..###.. ##...## ##...##
####### ###### ####### ####### .....##. ####### ####### ..##... ####### #######
.#####. ###### ####### .#####. .....##. .#####. .#####. ..##... .#####. .#####.
`, `
!  "     #       $        %         &         '  (    )    *        +      ,   -     .  /
## ##.## .##.##. ...##... ###....## ..####... ## ..## ##.. ........ ...... ... ..... .. ....##
## ##.## .##.##. .####### ###....## .##..##.. ## .### ###. ...##... ...... ... ..... .. ....##
## ##.## ####### ######## ###...### .##..##.. ## ##.. ..## ##.##.## ...... ... ..... .. ...##.
## ..... ####### ##.##... .....###. ..####... .. ##.. ..## .######. ..##.. ... ..... .. ...##.
## ..... .##.##. #######. ....###.. .####.... .. ##.. ..## ..####.. ..##.. ... ..... .. ..##..
## ..... .##.##. .####### ...###... ##.###.## .. ##.. ..## .######. ###### ... ##### .. ..##..
## ..... ####### ...##.## ..###.... ##..####. .. ##.. ..## ##.##.## ###### ... ##### .. .##...
.. ..... ####### ######## ###...### ##...###. .. ##.. ..## ...##... ..##.. ... ..... .. .##...
## ..... .##.##. #######. ##....### ########. .. .### ###. ........ ..##.. .## ..... ## ##....
## ..... .##.##. ...##... ##....### .####..## .. ..## ##.. ........ ...... .## ..... ## ##....
.. ..... ....... ........ ......... ......... .. .... .... ........ ...... .## ..... .. ......
.. ..... ....... ........ ......... ......... .. .... .... ........ ...... ##. ..... .. ......
.. ..... ....... ........ ......... ......... .. .... .... ........ ...... ... ..... .. ......
`, `
:  ;   <      =      >      ?       @         [    \\      ]    ^        _        \`   {     |  }     ~
.. ... ...... ...... ...... .#####. .#######. #### ##.... #### ...##... ........ ##. ..### ## ###.. ........
.. ... ...... ...... ...... ####### ##.....## #### ##.... #### ..####.. ........ .## .#### ## ####. ........
.. ... ...### ...... ###... ##...## ##..##### ##.. .##... ..## .##..##. ........ ... .##.. ## ..##. ........
## .## ..###. ###### .###.. .....## ##.##..## ##.. .##... ..## ##....## ........ ... .##.. ## ..##. ........
## .## .###.. ###### ..###. ....### ##.##..## ##.. ..##.. ..## ........ ........ ... ###.. ## ..### .###..##
.. ... ###... ...... ...### ...###. ##.##..## ##.. ..##.. ..## ........ ........ ... ###.. ## ..### ########
.. ... .###.. ###### ..###. ...##.. ##..##### ##.. ...##. ..## ........ ........ ... .##.. ## ..##. ##..###.
.. ... ..###. ###### .###.. ....... ##....... ##.. ...##. ..## ........ ........ ... .##.. ## ..##. ........
## .## ...### ...... ###... ...##.. ##.....## #### ....## #### ........ ........ ... .#### ## ####. ........
## .## ...... ...... ...... ...##.. .#######. #### ....## #### ........ ######## ... ..### ## ###.. ........
.. .## ...... ...... ...... ....... ......... .... ...... .... ........ ######## ... ..... ## ..... ........
.. ##. ...... ...... ...... ....... ......... .... ...... .... ........ ........ ... ..... ## ..... ........
.. ... ...... ...... ...... ....... ......... .... ...... .... ........ ........ ... ..... .. ..... ........
`, `
€         ×       →          ←          ↑        ↓        •    …
..######. ....... .......... .......... ...##... ...##... .... ........
.######## ....... .....##... ...##..... ..####.. ...##... .... ........
.##....## ##...## .....###.. ..###..... .######. ...##... .... ........
.##...... ###.### .....####. .####..... ######## ...##... .##. ........
#######.. .#####. ########## ########## ...##... ...##... #### ........
.##...... ..###.. ########## ########## ...##... ...##... #### ........
#######.. .#####. .....####. .####..... ...##... ######## .##. ........
.##....## ###.### .....###.. ..###..... ...##... .######. .... ........
.######## ##...## .....##... ...##..... ...##... ..####.. .... ##.##.##
..######. ....... .......... .......... ...##... ...##... .... ##.##.##
`, `
Å        Ä        Ö        å       ä       ö
..####.. .##..##. .##..##. ..###.. .##.##. .##.##.
..#..#.. .##..##. .##..##. ..#.#.. .##.##. .##.##.
..####.. ........ ........ ..###.. ....... .......
.######. .######. .######. .#####. .#####. .#####.
##....## ######## ######## .###### .###### #######
##....## ##....## ##....## .....## .....## ##...##
######## ######## ##....## .###### .###### ##...##
##....## ##....## ##....## ##...## ##...## ##...##
##....## ##....## ######## ####### ####### #######
##....## ##....## .######. .###### .###### .#####.
`];

  // Laid out the same way, with 7 rows for the letter and 2 below the line.
  const HEADLINE_SHEET = [`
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
0     1   2     3     4     5     6     7     8     9
.###. .#. .###. .###. ...## ##### .###. ##### .###. .###.
#...# ##. #...# #...# ..#.# #.... #...# ....# #...# #...#
#...# .#. ....# ....# .#..# ####. #.... ...#. #...# #...#
#...# .#. ...#. ..##. #...# ....# ####. ...#. .###. .####
#...# .#. ..#.. ....# ##### ....# #...# ..#.. #...# ....#
#...# .#. .#... #...# ....# #...# #...# ..#.. #...# #...#
.###. ### ##### .###. ....# .###. .###. ..#.. .###. .###.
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

  // Letters of other languages that cannot be put together from the ones above: laid out
  // like the sheets, but each block as high as it needs, from the top row down.
  const BODY_EXTRA = [`
Æ           Ø        Ð         Þ        Œ            ß       ¿       ¡  «        »
..######### .######. .######.. ##...... .########## .####.. ...##.. ## ........ ........
.########## ######## ########. ##...... ########### ##..##. ...##.. ## ........ ........
###..##.... ##...### .##...### #######. ##...##.... ##..##. ....... .. ...##.## ##.##...
##...##.... ##..#### .##....## ######## ##...##.... ##..##. ...##.. ## ..##.##. .##.##..
##...###### ##.##.## ####...## ##....## ##...###### ##.##.. ...##.. ## .##.##.. ..##.##.
########### ##.##.## ####...## ##....## ##...###### ##..##. ..##... ## .##.##.. ..##.##.
########... ####..## .##....## ######## ##...##.... ##...## .##.... ## ..##.##. .##.##..
##...##.... ###...## .##...### #######. ##...##.... ##...## ##...## ## ...##.## ##.##...
##...###### ######## ########. ##...... ########### ##.#### ####### ## ........ ........
##...###### .######. .######.. ##...... .########## ##.###. .#####. ## ........ ........
`, `
æ          ø        ð       þ       œ
.......... ....... .##.##. ##..... ..........
.......... ....... ..###.. ##..... ..........
.......... ....... .##.##. ##..... ..........
.###..###. .#####. .###### ######. .###..###.
########## ####### ####### ####### ##########
....##..## ##..### ##...## ##...## ##..##..##
.######### ##.#.## ##...## ##...## ##..######
##..##.... ###..## ##...## ##...## ##..##....
########## ####### ####### ####### ##########
.###..###. .#####. .#####. ######. .###..###.
.......... ....... ....... ##..... ..........
.......... ....... ....... ##..... ..........
.......... ....... ....... ##..... ..........
`, `
„     “     ”     ’
..... ##.## ##.## ##
..... #..#. ##.## ##
..... ##.## #..#. #.
..... ..... ..... ..
..... ..... ..... ..
..... ..... ..... ..
..... ..... ..... ..
##.## ..... ..... ..
##.## ..... ..... ..
#..#. ..... ..... ..
`];

  const HEADLINE_EXTRA = [`
Æ       Ø     Ð      Þ     Œ       ß    ¿   ¡ «     »     „   “   ”   ’
.###### .###. .###.. #.... .###### .##. .#. # ..... ..... ... #.# #.# #
#..#... #..## .#..#. ####. #..#... #..# ... . ..#.# #.#.. ... #.# #.# #
#..#... #.#.# .#...# #...# #..#... #.#. .#. # .#.#. .#.#. ... ... ... .
####### #.#.# ###..# #...# #..#### #..# #.. # #.#.. ..#.# ... ... ... .
#..#... ##..# .#...# ####. #..#... #..# #.. # .#.#. .#.#. ... ... ... .
#..#... #...# .#..#. #.... #..#... #.#. #.# # ..#.# #.#.. #.# ... ... .
#..#### .###. .###.. #.... .###### #... .#. # ..... ..... #.# ... ... .
`, `
æ       ø     ð     þ     œ
....... ..... .#.#. #.... .......
....... ..... ..#.. #.... .......
.##.##. .###. .###. ####. .##.##.
...#..# #..## ...## #...# #..#..#
.###### #.#.# .#### #...# #..####
#..#... ##..# #...# #...# #..#...
.##.### .###. .###. ####. .##.###
....... ..... ..... #.... .......
....... ..... ..... #.... .......
`];

  // The marks put on letters, and the letters that get them. A marked capital is drawn
  // shorter under its mark, like Å. Ä and Ö of the sheets are replaced by these.
  const MARKS = Object.freeze({
    body: { acute: ["..##", ".##."], grave: ["##..", ".##."], circumflex: [".##.", "#..#"], diaeresis: ["##..##"], tilde: [".##..#", "#..##."], cedilla: [".##.", "..##", "###."] },
    headline: { acute: [".#", "#."], grave: ["#.", ".#"], circumflex: [".#.", "#.#"], diaeresis: ["#.#"], tilde: [".#.#", "#.#."], cedilla: [".#", "#."] },
  });
  const MARKED = Object.freeze({
    acute: "ÁAáaÉEéeÍIíiÓOóoÚUúuÝYýy",
    grave: "ÀAàaÈEèeÙUùu",
    circumflex: "ÂAâaÊEêeÎIîiÔOôoÛUûu",
    diaeresis: "ÄAäaËEëeÏIïiÖOöoÜUüu",
    tilde: "ÑNñn",
    cedilla: "ÇCçc",
  });
  const NO_BREAK = "\u00a0"; // a space that wrapText does not break at, as French wants before "?"

  const UNKNOWN = "?"; // drawn for a character the font does not have
  const KEPT_STRINGS = 400; // enough for the fullest screen several times over

  const inkRuns = (row, y) => [...row.matchAll(/#+/g)].map((ink) => ({ x: ink.index, y, length: ink[0].length }));

  // Turns the sheet into, per letter, its width and a list of ink runs
  // {x, y, length}, so a horizontal line is one rectangle instead of many.
  function readLetters(sheet, spaceWidth) {
    const letters = new Map([[" ", { width: spaceWidth, runs: [] }]]);
    for (const block of sheet) {
      const [names, ...rows] = block.trim().split("\n").map((line) => line.trim().split(/\s+/));
      names.forEach((name, index) => {
        const picture = rows.map((row) => row[index]);
        letters.set(name, { width: picture[0].length, runs: picture.flatMap(inkRuns), picture });
      });
    }
    return letters;
  }

  // A letter `by` rows lower: rows are dropped where the one above looks the same, from the
  // longest such run first, so the shape survives.
  function shortened(rows, by) {
    const left = [...rows];
    for (let dropped = 0; dropped < by; dropped += 1) {
      let best = { at: 1, run: 0 };
      for (let at = 1, run = 0; at < left.length; at += 1) {
        run = left[at] === left[at - 1] ? run + 1 : 0;
        if (run > best.run) {
          best = { at, run };
        }
      }
      left.splice(best.at, 1);
    }
    return left;
  }

  // Both strings in the middle of the wider one's width, as {padded, width}.
  function centred(parts) {
    const width = Math.max(...parts.map((rows) => rows[0].length));
    return parts.map((rows) => {
      const left = Math.floor((width - rows[0].length) / 2);
      return rows.map((row) => ".".repeat(left) + row + ".".repeat(width - row.length - left));
    });
  }

  // The letter `plain` with a mark: above it, or for a cedilla hanging from it.
  function markedRows(plain, mark, { height, capital, smallTop }) {
    const blank = ".".repeat(plain[0].length);
    if (mark === "cedilla") {
      const [letter, hook] = centred([plain.slice(0, height), MARKS[height > 7 ? "body" : "headline"].cedilla]);
      return [...letter, ...hook];
    }
    const marks = MARKS[height > 7 ? "body" : "headline"][mark];
    // A capital should stay taller than a small letter, so there is a gap only under the dots,
    // which would grow into the letter without one.
    const gap = mark === "diaeresis" ? [blank] : [];
    const top = marks.length + gap.length;
    // A small letter has room above it already; only the dot of the "i" must go.
    const body = capital ? shortened(plain.slice(0, height), top) : plain.slice(smallTop, height);
    const empty = ".".repeat(marks[0].length);
    const over = [...marks, ...gap.map(() => empty), ...Array(height - top - body.length).fill(empty)];
    const [above, below] = centred([over, [...body, ...plain.slice(height)]]);
    return [...above, ...below];
  }

  // Adds the letters of other languages to an alphabet read from its sheet.
  function addLetters({ letters, height }, extra, smallTop) {
    for (const [name, letter] of readLetters(extra, 0)) {
      if (name !== " ") {
        letters.set(name, letter);
      }
    }
    for (const [mark, pairs] of Object.entries(MARKED)) {
      for (let index = 0; index < pairs.length; index += 2) {
        const [name, base] = [pairs[index], pairs[index + 1]];
        const rows = markedRows(letters.get(base).picture, mark, { height, capital: base !== base.toLowerCase(), smallTop });
        letters.set(name, { width: rows[0].length, runs: rows.flatMap(inkRuns) });
      }
    }
    letters.set(NO_BREAK, letters.get(" "));
  }

  // `height` is the letter itself and `below` the rows a "g" hangs under the line.
  const BODY = { letters: readLetters(BODY_SHEET, 4), height: 10, below: 3 };
  const HEADLINE = { letters: readLetters(HEADLINE_SHEET, 3), height: 7, below: 2 };
  // The number is the first row of a small letter, above which only dots and marks go.
  addLetters(BODY, BODY_EXTRA, 3);
  addLetters(HEADLINE, HEADLINE_EXTRA, 2);

  // What each `scale` means: an alphabet and how many times it is enlarged. The steps are
  // deliberately smaller than the numbers say: letters of 10, 14, 20 and 30 pixels.
  const SIZES = Object.freeze({
    1: { ...BODY, zoom: 1 }, 2: { ...HEADLINE, zoom: 2 }, 3: { ...BODY, zoom: 2 }, 4: { ...BODY, zoom: 3 },
  });

  const letterOf = (size, character) => size.letters.get(character) ?? size.letters.get(UNKNOWN);

  // Bold letters are one font pixel wider: every stroke is drawn thicker sideways.
  const advanceOf = (size, character, bold) => letterOf(size, character).width + 1 + (bold && character !== " " && character !== NO_BREAK ? 1 : 0);

  // The width before enlarging, without a gap after the last letter.
  function plainWidth(text, size, bold) {
    let width = 0;
    for (const character of text) {
      width += advanceOf(size, character, bold);
    }
    return Math.max(0, width - 1);
  }

  // How wide a line of text is, in pixels.
  const textWidth = (text, { scale = 1, bold = false } = {}) => plainWidth(String(text), SIZES[scale], bold) * SIZES[scale].zoom;

  // How high its capitals are, in pixels. A "g" hangs a little lower.
  const textHeight = (scale = 1) => SIZES[scale].height * SIZES[scale].zoom;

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
  const outlineWidth = ({ outline, scale }) => (outline ? Math.max(1, SIZES[scale].zoom - 1) : 0);

  // The ink of a whole line as rows of true and false, enlarged with rounded
  // steps instead of big blocks. Every pixel of the game has the same size, so big letters
  // need real detail. This is the known Scale2x rule: a corner between two neighbours of
  // the same kind is filled or cut. Three times as large works the same way on thirds.
  function smoothInk(text, style) {
    const size = SIZES[style.scale];
    const { zoom } = size;
    const width = plainWidth(text, size, style.bold) + 1;
    const small = Array.from({ length: size.height + size.below }, () => Array(width).fill(false));
    eachRun(text, style, ({ x, y, length }) => small[y].fill(true, x, x + length));
    const at = (x, y) => small[y]?.[x] ?? false;
    const square = squareColumns(text, style);
    return Array.from({ length: small.length * zoom }, (_, bigY) => Array.from({ length: width * zoom }, (__, bigX) => {
      const [x, y] = [Math.floor(bigX / zoom), Math.floor(bigY / zoom)];
      const [partX, partY] = [bigX % zoom, bigY % zoom];
      const inMiddle = zoom === 3 && (partX === 1 || partY === 1);
      if (zoom === 1 || inMiddle || square.has(x)) {
        return at(x, y);
      }
      const side = at(x + (partX ? 1 : -1), y);
      const otherSide = at(x + (partX ? -1 : 1), y);
      const upright = at(x, y + (partY ? 1 : -1));
      const otherUpright = at(x, y + (partY ? -1 : 1));
      return side === upright && side !== otherUpright && upright !== otherSide ? side : at(x, y);
    }));
  }

  // Rounding fills the corners of a plus until it looks like an arrow, so it stays square.
  function squareColumns(text, { scale, bold }) {
    const columns = new Set();
    let left = 0;
    for (const character of text) {
      const advance = advanceOf(SIZES[scale], character, bold);
      for (let x = left; character === "+" && x < left + advance; x += 1) {
        columns.add(x);
      }
      left += advance;
    }
    return columns;
  }

  // The same ink as runs {x, y, length}, now in real pixels.
  function bigRuns(text, style) {
    return smoothInk(text, style).flatMap((row, y) => inkRuns(row.map((ink) => (ink ? "#" : ".")).join(""), y));
  }

  function paintString(text, style, canvas) {
    const { color, shade, outline } = style;
    const height = textHeight(style.scale);
    const edge = outlineWidth(style);
    canvas.width = textWidth(text, style) + edge * 2;
    canvas.height = height + SIZES[style.scale].below * SIZES[style.scale].zoom + edge * 2;
    const context = canvas.getContext("2d");
    const runs = bigRuns(text, style);
    if (outline) {
      context.fillStyle = outline;
      runs.forEach(({ x, y, length }) => context.fillRect(x, y, length + edge * 2, 1 + edge * 2));
    }
    for (const { x, y, length } of runs) {
      // `shade` colours the lower half, like the game's logo.
      context.fillStyle = shade && y >= height / 2 ? shade : color;
      context.fillRect(x + edge, y + edge, length, 1);
    }
    return { canvas, edge };
  }

  function eachRun(text, { scale, bold }, visit) {
    let left = 0;
    for (const character of text) {
      for (const run of letterOf(SIZES[scale], character).runs) {
        visit({ x: left + run.x, y: run.y, length: run.length + (bold ? 1 : 0) });
      }
      left += advanceOf(SIZES[scale], character, bold);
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
  // so the game never claims you have more than you do. When the names run out: 4.7e39€.
  function formatMoney(euros) {
    const sign = euros < 0 ? "-" : "";
    const amount = Math.floor(Math.abs(euros));
    if (amount < WHOLE_BELOW) {
      return `${sign}${amount}€`;
    }
    if (amount >= 10 ** (MONEY_UNITS.length * 3)) {
      const zeros = Math.floor(Math.log10(amount) + 1e-9);
      return `${sign}${PocketMiner.decimal(Math.floor((amount / 10 ** zeros) * 10 + 1e-6) / 10)}e${zeros}€`;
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
    return `${sign}${PocketMiner.written(short)}${MONEY_UNITS[unit]}€`;
  }

  // The same for things that are not euros, such as gold teeth: 87, 12.3k.
  const formatCount = (count) => formatMoney(count).slice(0, -1);

  // Money to the last euro, for the mortgage: there even a small payment must
  // be seen to make a difference. 14992 becomes "14 992€".
  const formatFullMoney = (euros) => (euros >= 1e7 ? formatMoney(euros) : `${String(Math.floor(euros)).replace(/\B(?=(\d{3})+$)/g, " ")}€`);

  // Whether both alphabets have this character.
  const hasLetter = (character) => BODY.letters.has(character) && HEADLINE.letters.has(character);

  Object.assign(PocketMiner, { drawText, textWidth, textHeight, smoothInk, wrapText, hasLetter, formatCount, formatMoney, formatFullMoney });
})();
