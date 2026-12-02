import unittest

from build_boards import clue_credit, supported_clue_credit
from recognition import honor_strength, npb_credit, recognition


class RecognitionTests(unittest.TestCase):
    def test_recent_breakout_beats_faded_long_career(self):
        seasons = {
            ("hitting", 2025, 1): {"homeRuns": 32, "hits": 170, "stolenBases": 26},
            ("hitting", 2026, 1): {"homeRuns": 39, "hits": 180, "stolenBases": 30},
            ("hitting", 2023, 2): {"homeRuns": 22, "hits": 160},
        }
        careers = {("hitting", 1): {"homeRuns": 70, "hits": 360},
                   ("hitting", 2): {"homeRuns": 170, "hits": 1100}}
        self.assertGreater(recognition(1, "hitting", 2026, seasons, careers, {}, {}),
                           recognition(2, "hitting", 2026, seasons, careers, {}, {}))

    def test_honors_are_bounded_and_count_unique_all_star_years(self):
        selections = {("ALAS", 2024), ("NLAS", 2024), ("ALAS", 2025)}
        self.assertEqual(honor_strength(selections, 2026), honor_strength({("ALAS", 2024), ("ALAS", 2025)}, 2026))
        self.assertLessEqual(honor_strength({("ALMVP", 2024)} | selections, 2026), 1)

    def test_reliever_can_be_familiar_without_starts(self):
        seasons = {("pitching", 2026, 1): {"saves": 38, "strikeOuts": 75},
                   ("pitching", 2026, 2): {"wins": 3, "strikeOuts": 60, "inningsPitched": "70.0"}}
        careers = {("pitching", 1): {"saves": 240, "strikeOuts": 600},
                   ("pitching", 2): {"saves": 12, "strikeOuts": 700}}
        self.assertGreater(recognition(1, "pitching", 2026, seasons, careers, {}, {}),
                           recognition(2, "pitching", 2026, seasons, careers, {}, {}))


    def test_distinct_honors_support_a_breakout_without_double_counting(self):
        awards = {("ALROY", 2023), ("ALSS", 2023)}
        self.assertGreater(honor_strength(awards, 2026), honor_strength({("ALROY", 2023)}, 2026))
        self.assertEqual(honor_strength({("MLBAFIRST", 2024), ("MLBSECOND", 2024)}, 2026),
                         honor_strength({("MLBAFIRST", 2024)}, 2026))

    def test_npb_credit_rewards_a_qualified_season_and_respects_the_cutoff(self):
        stats = {"strikeOuts": 210, "era": 2.4}
        history = [(2015, "c", stats), (2016, "p", stats)]
        self.assertGreater(npb_credit("pitching", 2026, history), 10)
        self.assertEqual(npb_credit("pitching", 2014, history), 0)
        self.assertEqual(npb_credit("pitching", 2015, history),
                         npb_credit("pitching", 2015, history[:1] + history[:1]))

    def test_leader_bonus_is_tie_safe_and_limited_to_headline_stats(self):
        totals = [50, 50, 45, 45] + list(range(25, 5, -1))
        credit = clue_credit("homeRuns", totals)
        self.assertGreater(credit[50], credit[45])
        self.assertNotIn(25, credit)
        self.assertEqual(clue_credit("gamesPlayed", totals), {})


    def test_clue_bonus_uses_production_outside_the_qualifying_season(self):
        self.assertEqual(supported_clue_credit("saves", 14, 50, 51, 51), 0)
        self.assertEqual(supported_clue_credit("homeRuns", 14, 60, 70, 500), 14)
        brief_career = supported_clue_credit("saves", 14, 16, 51, 160)
        self.assertLess(brief_career, 3)
        self.assertGreater(brief_career, 0)


if __name__ == "__main__":
    unittest.main()
