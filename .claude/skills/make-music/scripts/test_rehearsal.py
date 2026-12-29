"""Tests for the orders of the rehearsal room. Run: python -m unittest discover -s <this folder>"""
import pathlib
import tempfile
import threading
import unittest

import rehearsal

TAKES = [{"number": 1, "title": "Banjo", "madeWith": "ACE Music v1 Flash", "seconds": 100, "length": 89.68}, {"number": 2, "seconds": 60}]


class Orders(unittest.TestCase):
    def order(self, **said):
        return rehearsal.checked({"take": 1, **said}, TAKES)

    def test_a_part_says_what_was_done(self):
        self.assertEqual(self.order(kind="part", **{"from": 40, "to": 48.5})["how"], "0:40 to 0:48.5 played again")
        self.assertEqual(self.order(kind="part", **{"from": 80, "to": 90})["to"], 89.68, "an mp3 is a little longer than the tune")

    def test_what_cannot_be_done_is_refused(self):
        for said in [{"kind": "part", "from": 5, "to": 5.5}, {"kind": "part", "from": 50, "to": 40}, {"kind": "part", "from": float("nan"), "to": 40},
                     {"kind": "part", "from": 5, "to": 200}, {"kind": "part", "from": 0, "to": 8}, {"kind": "cut", "from": 0, "to": 85}, {"kind": "rest", "from": 0}, {"kind": "remix", "caption": " "},
                     {"kind": "remix", "caption": "Jazz", "bpm": 5}, {"kind": "like", "title": "New", "caption": "Jazz", "seconds": 60, "key": "H major"}, {"kind": "sing"}]:
            with self.subTest(said), self.assertRaises(ValueError):
                self.order(**said)
        with self.assertRaises(ValueError):
            rehearsal.checked({"take": 2, "kind": "again"}, TAKES)

    def test_a_new_tune_may_leave_tempo_and_key_open(self):
        order = self.order(kind="like", title="Shop", caption="Slow jazz", seconds="60", key="Bb major", bpm="")
        self.assertEqual((order["key"], order["bpm"], order["seconds"]), ("B♭ major", None, 60))

    def test_the_line_is_played_in_order_and_keeps_what_failed(self):
        played, finished = [], threading.Event()

        def work(order):
            played.append(order["how"])
            if len(played) == 3:
                finished.set()
            return "No card" if order["how"] == "b" else None
        line = rehearsal.Line(work)
        for how in "abc":
            line.add("Round", {"how": how})
        line.add("Round", {"how": "d"})
        line.forget(4)
        threading.Thread(target=line.play_on, daemon=True).start()
        self.assertTrue(finished.wait(5))
        while line.busy():
            pass
        self.assertEqual(played, ["a", "b", "c"])
        with self.assertRaises(ValueError):
            line.orders.append({"id": 99, "state": "playing", "name": "Other"})
            line.forget(99)
        self.assertEqual([(order["state"], order["trouble"]) for order in line.of("Round")], [("failed", "No card")])

    def test_the_line_outlives_the_room(self):
        with tempfile.TemporaryDirectory() as folder:
            file = pathlib.Path(folder) / "orders.json"
            first = rehearsal.Line(None, file)
            first.add("Round", {"how": "a"})
            first.add("Round", {"how": "b"})
            first.orders[0]["state"] = "playing"
            first.write_down()
            second = rehearsal.Line(None, file)
            self.assertEqual([order["state"] for order in second.of("Round")], ["failed", "waiting"])
            second.add("Round", {"how": "c"})
            self.assertEqual([order["id"] for order in second.of("Round")], [1, 2, 3])


if __name__ == "__main__":
    unittest.main()
