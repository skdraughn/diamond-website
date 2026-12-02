"""Frozen, baseball-only familiarity estimate for a dated Krillion board.

Eligibility comes from the clue's season table; this model only orders eligible
players. Source rows are MLB Stats API regular-season totals, playoff totals, and award recipients.
"""
import collections
import math

VERSION = 1
AWARDS = {
    "ALAS": .22, "NLAS": .22, "ALMVP": 1, "NLMVP": 1,
    "ALCY": .9, "NLCY": .9, "ALROY": .38, "NLROY": .38,
    "WSMVP": .8, "MLBHOF": 2.5, "ALSS": .24, "NLSS": .24,
    "ALGG": .14, "NLGG": .14, "MLBAFIRST": .35, "MLBSECOND": .22,
    "ALHAA": .38, "NLHAA": .38,
}


def rate(stat, key, missing):
    value = stat.get(key)
    if value is None or value in ("-.--", ".---", "-"):
        return missing
    return float(value)


def production(group, stat):
    """Count visible achievements and use rates only with real playing time."""
    if group == "hitting":
        headline = max(stat.get("homeRuns", 0) / 45, stat.get("stolenBases", 0) / 60,
                       stat.get("hits", 0) / 215)
        playing_time = min(1, stat.get("plateAppearances", 0) / 575)
        efficiency = max(0, (rate(stat, "ops", .620) - .620) / .36)
        return .65 * headline + .35 * playing_time * efficiency
    volume = max(stat.get("strikeOuts", 0) / 235, stat.get("saves", 0) / 42)
    efficiency = max(0, min(1.4, (4.8 - rate(stat, "era", 4.8)) / 2.1))
    return volume * (.75 + .25 * efficiency)


def career(group, stat):
    if group == "hitting":
        values = [stat.get("homeRuns", 0) / 320, stat.get("hits", 0) / 1850,
                  stat.get("stolenBases", 0) / 280, stat.get("rbi", 0) / 1050]
    else:
        values = [stat.get("strikeOuts", 0) / 2300, stat.get("saves", 0) / 300,
                  stat.get("wins", 0) / 175]
    values.sort(reverse=True)
    return .85 * values[0] + .15 * values[1]


def honor_strength(awards, as_of):
    annual = collections.defaultdict(dict)
    for code, year in awards:
        if year > as_of:
            continue
        # League equivalents and the two All-MLB teams count once per season.
        category = {"MLBAFIRST": "ALLMLB", "MLBSECOND": "ALLMLB"}.get(code, code)
        if code.startswith(("AL", "NL")):
            category = code[2:]
        annual[year][category] = max(annual[year].get(category, 0), AWARDS[code])
    evidence = 0
    for year, categories in sorted(annual.items()):
        best, *others = sorted(categories.values(), reverse=True)
        # Multiple distinct honors validate a breakout, with limited overlap.
        credit = best + .50 * min(.60, sum(others))
        evidence += credit * .975 ** (as_of - year)
    return -math.expm1(-evidence / 1.25)


def postseason_exposure(group, stat):
    if group == "hitting":
        return .45 * stat.get("plateAppearances", 0) / 60 + .55 * stat.get("homeRuns", 0) / 5
    production = max(stat.get("strikeOuts", 0) / 26, stat.get("saves", 0) / 5)
    return .45 * stat.get("outs", 0) / 66 + .55 * production


def production_credit(value):
    # A benchmark season earns its nominal weight. The curve still distinguishes
    # a 60-homer season from a 45-homer season, with diminishing returns.
    return -math.expm1(-value) / -math.expm1(-1)


def milestone_credit(group, stat):
    """Give lasting credit for career milestones people associate with a player."""
    if group == "hitting":
        level = max(stat.get("homeRuns", 0) / 500, stat.get("hits", 0) / 3000,
                    stat.get("stolenBases", 0) / 500)
    else:
        level = max(stat.get("strikeOuts", 0) / 3000, stat.get("saves", 0) / 425,
                    stat.get("wins", 0) / 250)
    return 10 * max(0, min(1, (level - .65) / .35))


def power_speed_credit(stat):
    return min(1, stat.get("homeRuns", 0) / 30, stat.get("stolenBases", 0) / 40)


def npb_credit(group, as_of, seasons):
    by_year = {}
    for year, _league, stat in seasons:
        if year <= as_of:
            strength = min(1.2, production(group, stat))
            by_year[year] = max(by_year.get(year, 0), strength)
    if not by_year:
        return 0
    # Give a recognizable NPB career some carryover even without MLB volume.
    peak = max(strength * .975 ** (as_of - year) for year, strength in by_year.items())
    depth = sum(strength * .985 ** (as_of - year) for year, strength in sorted(by_year.items()))
    return min(19, 14 * peak + 7 * -math.expm1(-depth / 2))


def recognition(mlb_id, group, as_of, season_rows, career_rows, awards, postseason, npb_seasons=()):
    seasons = {year: production(group, season_rows.get((group, year, mlb_id), {}))
               for year in range(as_of - 3, as_of + 1)}
    current, previous = seasons[as_of], seasons[as_of - 1]
    recent = max(.72 * current + .28 * previous, .83 * current, .63 * previous)
    peak = max(value * .93 ** (as_of - year) for year, value in seasons.items())
    earlier_peak = max(seasons[as_of - 2], .90 * seasons[as_of - 3])
    recent = max(recent, .53 * earlier_peak + .25 * max(current, previous))
    career_stat = career_rows.get((group, mlb_id), {})
    volume = career(group, career_stat)
    power_speed = 0
    if group == "hitting":
        power_speed = max(power_speed_credit(season_rows.get((group, year, mlb_id), {}))
                          * .85 ** (as_of - year) for year in seasons)
    honors = honor_strength(awards.get(mlb_id, ()), as_of)
    playoff_work = sum(min(1.5, postseason_exposure(group, postseason.get((group, year, mlb_id), {})))
                       * .8 ** (as_of - year) for year in range(as_of - 4, as_of + 1))
    return round(30 * production_credit(recent) + 17 * production_credit(peak)
                 + 16 * production_credit(volume) + 27 * honors
                 + 10 * -math.expm1(-playoff_work) + milestone_credit(group, career_stat)
                 + 8 * power_speed + npb_credit(group, as_of, npb_seasons), 2)


def make_sources(as_of, splits, get, mlb_base):
    """Collect all roles once, then score any clue without per-player requests."""
    season_rows = {}
    career_rows = {}
    postseason = {}
    for group in ("hitting", "pitching"):
        for year in range(as_of - 3, as_of + 1):
            for row in splits(group, year):
                season_rows[group, year, row["player"]["id"]] = row["stat"]
        for year in range(as_of - 4, as_of + 1):
            for row in splits(group, year, game_type="P"):
                postseason[group, year, row["player"]["id"]] = row["stat"]
        for row in splits(group, None, stats="career"):
            career_rows[group, row["player"]["id"]] = row["stat"]
    awards = collections.defaultdict(set)
    for code in AWARDS:
        for entry in get(mlb_base + "awards/" + code + "/recipients")["awards"]:
            if entry.get("player") and int(entry["season"]) <= as_of:
                awards[entry["player"]["id"]].add((code, int(entry["season"])))
    return season_rows, career_rows, awards, postseason
