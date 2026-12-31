"""The emblems of the permanent upgrades that are bought with gold teeth, and the diamond
that big skills cost.

Run: python tools/art/make-perks.py

They come from generated pictures on flat magenta in tools/art/source.
"""
from importlib import import_module

from pixels import save

relics = import_module("make-relics")


def perks():
    """Biceps, charm, luggage, lift, tube, lawyer, keepsake, geology, fingers: the order of PERKS in src/game/estate.js."""
    return relics.no_crumbs(relics.together([
        relics.row("perks-1", [(0, 700), (700, 1460), (1460, 2172)], 80, 38, 79),
        relics.row("perks-2", [(0, 720), (720, 1400), (1400, 2172)], 80, 38, 79),
        relics.row("perks-3", [(0, 730)], 80, 38, 79),
        relics.row("perks-4", [(0, 1254)], 80, 38, 79, block=18),
        relics.row("perks-3", [(1430, 2172)], 80, 38, 79),
    ]))


def diamond():
    return relics.row("diamond", [(0, 1254)], 24, 10, 23)


if __name__ == "__main__":
    save(diamond(), "sprites/things/diamond.png")
    save(perks(), "sprites/shop/perks.png")
