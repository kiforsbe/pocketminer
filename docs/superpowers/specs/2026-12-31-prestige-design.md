# Prestige: geodes, rare teeth and a shop that closes

Status: approved and built. Two things changed while building, both by the owner: the gemstone became **diamonds**
(5 chips make one) instead of geodes, and the first sales offer **small and medium mines** besides the large one.
The numbers that count are in `docs/game-design.md`. Lines marked *(call)* were filled in by the assistant.

## Why

Prestige is selling a mine. Today the perks page stays open for the rest of the game, and gold teeth
buy both perks and big skills, so a sale is no special moment. After it, only prestige itself should be
permanent.

**Not wanted:** bosses that return within a mine, new skills, a change to how mines are sold or offered.

## What the owner decided

- The prestige shop is only there right after prestige.
- Big skills are bought with another currency, a gemstone. They start over in every mine.
- The first time a boss is beaten it surely drops a tooth, after that less and less often. Ordinary
  enemies and other things drop one extremely rarely.
- A perk lets him choose relics to keep. Apart from that and the perks, everything starts over.
- Perks must be powerful enough to make a sale really worth it, such as 100% more ore value or digging power.

## Rules

| | Geodes | Gold teeth |
| --- | --- | --- |
| From | golden chests 1, bosses 2, 3, 4, 5 | sales, and the rare finds below |
| Buy | big skills: 1, 2, 2, 4, 6 | perks |
| When sold | gone, with the skills | kept |

The amounts and prices of geodes are the same in every mine, as they start over *(call)*. Money still
raises skill levels.

| Source of a tooth *(all call, except that the first boss is certain)* | Chance |
| --- | ---: |
| A boss, first time | 100% |
| The same boss again | 50%, 25%, 12.5%, 6.25%, then 5% |
| Golden chest | 2% |
| Wooden chest, lost thing | 0.5% |
| Monster, grub | 0.2% |

- Kills are counted for each of the four bosses over all mines, because they do not return in a mine *(call)*.
- A found tooth counts 5 times as much per grade, as now *(call)*. It has its own sound, sparkle and words.
- Sales pay as now.

**The shop.** Signing leads to it. It has no tab, and leaving closes it until the next sale. With
teeth left for a perk, leaving asks once more *(call)*. Closing the game does not close the shop. Unspent teeth wait.

**The perk *Sentimental value*** *(call: name, price)*. Each level keeps one relic, at most 3; prices start at
5, 30 and 180 teeth. It counts for the sale just made. After the perks he picks from the relics of the mine he
sold. They keep their level. A fusion comes apart, but its parts can be picked at level 3 *(call)*. The old mine
keeps its own relics for visits *(call)*.

**All perks** *(call: everything but the doubling; prices are starting points for the simulator)*

| Perk | Now | New, per level | First price | Levels |
| --- | --- | --- | ---: | ---: |
| Family biceps | power x 1.15 | power x 2 | 3 | no end |
| Natural charm | ore price x 1.15 | ore price x 2 | 3 | no end |
| Packed luggage | 2 levels of power, speed and bag | 5 levels of each | 2 | 4 |
| Lift heirloom | lift one stop deeper | the same | 3 | 3 |
| Pneumatic tube | 0.5 nuggets a second | the same | 4 | 6 |
| Family lawyer | first missed bill is forgiven | the same | 3 | 1 |
| Sentimental value | - | keep one relic | 5 | 3 |
| Geology degree | - | every mine starts with 3 geodes; at level 5 that pays for every skill | 2 | 5 |
| Sticky fingers | - | take two of the three prizes in a golden chest | 25 | 1 |

A level a player already has counts as a level of the new, stronger perk.

## Approaches for picking relics

1. **A step of its own after the perks (recommended).** He knows how many he may keep, and a perk just bought
   counts at once. Costs one more screen.
2. **At the agent, before signing.** No new screen, but a perk bought after the sale would come one mine late.
3. **Automatic, the strongest first.** Least work, but the owner asked to choose.

## Saves and passwords *(all call)*

- `SAVE_VERSION` stays. Skills he has stay until he sells. Unspent teeth stay, and he once gets geodes for them
  as well (teeth ÷ 5^grade), since they may have been meant for a skill.
- A save in a bought mine without a shift worked opens the shop. Mines he sold earlier keep their skills.
- A password brings perks back as teeth, so entering one from a later mine opens the shop once. Unspent geodes
  and boss counts are not in it; boss counts follow from the mines sold.

## Balance

A trial with doubling at 4 x 7^L teeth and nothing else changed (seeds 17-20, average shifts per mine):

| Mine | 1 | 2 | 3 | 4 | 5 | 6 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Now | 29.0 | 10.5 | 15.3 | 12.3 | 10.3 | 9.0 |
| Doubling | 29.0 | 14.0 | 6.5 | 6.5 | 2.3 | 2.3 |
| Doubling, upgrades dearer (130 instead of 88 per grade) | 29.0 | 17.8 | 20.0 | 8.8 | 5.5 | 4.0 |

So the first sale has to buy a doubling sooner, and later mines need tougher rock and a bigger loan, or they
are over at once. Aim: mine 2 takes at most half as long as mine 1, later ones 25 to 60% of it, and none
less than 5 shifts. This replaces the old targets.

## Done when

Tests cover both currencies, the odds, the reset, the closing shop, picking relics, old saves and passwords;
the long economy test passes; the flow is played in Edge; all documents agree.
