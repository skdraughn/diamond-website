"""Build dated Diamond boards from MLB regular-season totals and a pinned picker."""
import argparse
import collections
import datetime
import hashlib
import json
import pathlib
import unicodedata
import urllib.parse
import urllib.request
from recognition import VERSION, make_sources, recognition

ROOT = pathlib.Path(__file__).resolve().parents[2] / "data/mlb-krillion"
ROSTER = "https://diamondtrivia-public-bucket.s3.amazonaws.com/data/players_2026_11_11_25609304fc49.json"
MLB = "https://statsapi.mlb.com/api/v1/"
CLUES = [
    ("hitting", "homeRuns", "home runs", 20),
    ("pitching", "strikeOuts", "strikeouts as a pitcher", 150),
    ("hitting", "stolenBases", "stolen bases", 20),
    ("hitting", "doubles", "doubles", 30),
    ("pitching", "saves", "saves", 15),
    ("hitting", "rbi", "runs batted in", 80),
    ("pitching", "wins", "pitching wins", 10),
]

ALTERNATE_CLUES = [
    ("hitting", "hits", "hits", 150),
    ("pitching", "gamesStarted", "pitching starts", 28),
    ("hitting", "baseOnBalls", "walks as a batter", 65),
    ("hitting", "runs", "runs scored", 85),
    ("pitching", "saves", "saves", 20),
    ("hitting", "triples", "triples", 5),
    ("pitching", "gamesPlayed", "pitching appearances", 60),
]

def get(url):
    with urllib.request.urlopen(url, timeout=60) as response:
        return json.load(response)

def save(data, folder):
    raw = json.dumps(data, separators=(",", ":"), ensure_ascii=False).encode()
    digest = hashlib.sha256(raw).hexdigest()
    folder.mkdir(parents=True, exist_ok=True)
    (folder / (digest + ".json")).write_bytes(raw)
    return digest

def norm(name):
    return "".join(c for c in unicodedata.normalize("NFKD", name.lower()) if c.isascii() and c.isalnum())

def splits(group, year, stats="season", game_type="R"):
    query = dict(stats=stats, group=group, sportIds=1, gameType=game_type, playerPool="ALL", limit=1000)
    if year is not None:
        query["season"] = year
    rows = []
    while True:
        page = get(MLB + "stats?" + urllib.parse.urlencode(dict(query, offset=len(rows))))["stats"][0]
        rows.extend(page["splits"])
        if len(rows) >= page["totalSplits"]:
            return rows
        if not page["splits"]:
            raise ValueError("Incomplete MLB season response")

# Career totals outside the clue season that earn full support for its bonus.
HEADLINE_CAREER_TARGETS = {
    "homeRuns": 240,
    "hits": 1200,
    "stolenBases": 240,
    "strikeOuts": 1300,
    "saves": 260,
}


def clue_credit(stat, values):
    """Small recall bonus for leaders in the exact stat and year named."""
    if stat not in HEADLINE_CAREER_TARGETS:
        return {}
    ordered = sorted(values, reverse=True)
    top_band = max(1, len(ordered) * .10)
    credit = {}
    for rank, value in enumerate(ordered):
        if rank >= top_band:
            break
        credit.setdefault(value, 14 * (1 - rank / top_band))
    return credit


def supported_clue_credit(stat, leader_bonus, base_score, season_total, career_total):
    """Scale the clue bonus by broader recognition and production in other years."""
    if not leader_bonus:
        return 0
    outside_season = max(0, career_total - season_total)
    career_support = min(1, outside_season / HEADLINE_CAREER_TARGETS[stat])
    name_support = min(1, max(0, base_score) / 50)
    return leader_bonus * career_support * name_support


def build(day, year, review=False):
    players = get(ROSTER)
    compact = [[str(p["id"]), p["n"], p.get("p"), p.get("s"), p.get("e")] for p in players]
    roster_sha = hashlib.sha256(json.dumps(compact, separators=(",", ":"), ensure_ascii=False).encode()).hexdigest()
    by_name = collections.defaultdict(list)
    for p in players:
        if p.get("s", 9999) <= year <= p.get("e", 0):
            by_name[norm(p["n"])].append(p)
    seasons = {g: splits(g, year) for g in ("pitching","hitting")}
    as_of = int(day[:4]) if day[5:7] >= "11" else int(day[:4]) - 1
    season_rows, career_rows, honors, postseason = make_sources(as_of, splits, get, MLB)
    npb_snapshot = (ROOT / "npb-qualified-seasons.json").read_bytes()
    npb_players = json.loads(npb_snapshot)["players"]
    rounds = []
    rotation = (datetime.date.fromisoformat(day) - datetime.date(2026, 12, 2)).days
    templates = [CLUES, ALTERNATE_CLUES][rotation % 2]
    for group, key, label, minimum in templates:
        answers = {}
        career_totals = {}
        familiar_ids = set()
        for row in seasons[group]:
            value = int(row["stat"].get(key, 0))
            if value < minimum:
                continue
            who = row["player"]
            candidates = by_name[norm(who["fullName"])]
            if len(candidates) > 1 and group == "pitching":
                candidates = [p for p in candidates if p["p"] in ("P","SP","RP")]
            if len(candidates) != 1:
                person = get(MLB + "people/" + str(who["id"]))["people"][0]
                candidates = [p for p in players if p.get("a") == person.get("birthDate") and
                              norm(person["lastName"]) in norm(p["n"])]
            if len(candidates) != 1:
                raise ValueError(f"Resolve Diamond ID before publication: {who}, {candidates}")
            p = candidates[0]
            pid = str(p["id"])
            npb_seasons = npb_players.get(str(who["id"]), {}).get(group, ())
            prominence = recognition(who["id"], group, as_of, season_rows, career_rows,
                                     honors, postseason, npb_seasons)
            if pid in answers:
                raise ValueError(f"Duplicate season total for {pid}")
            answers[pid] = [value, year, prominence]
            career_totals[pid] = career_rows.get((group, who["id"]), {}).get(key, 0)
            # Reserve 100 km for deep cuts, including when a current slump
            # pushes a recent All-Star toward the bottom of a narrow pool.
            if any(code == "MLBHOF" or (code in ("ALAS", "NLAS") and award_year >= as_of - 3)
                   for code, award_year in honors.get(who["id"], ())):
                familiar_ids.add(pid)
        cue = clue_credit(key, (a[0] for a in answers.values()))
        for pid, answer in answers.items():
            value, _, prominence = answer
            bonus = supported_clue_credit(key, cue.get(value, 0), prominence, value, career_totals[pid])
            answer[2] = round(prominence + bonus, 2)
        familiar_floor = min([45] + [answers[pid][2] for pid in familiar_ids])
        ordered = sorted((a[2] for a in answers.values()), reverse=True)
        for a in answers.values():
            rank = ordered.index(a[2]) / len(ordered)
            a.append(10 if rank < .35 else 20 if rank < .7 else 35 if rank < .90 else
                     60 if rank < .97 or a[2] >= familiar_floor else 100)
        if len(ordered) < 10:
            raise ValueError("Insufficient eligible players")
        rounds.append(dict(text=f"Name a player with at least {minimum} {label}.", range=str(year),
                           stat=label, answers=answers))
    payload = dict(day=day, version=12, recognitionVersion=VERSION, rosterSha256=roster_sha,
                   recognitionNpbSha256=hashlib.sha256(npb_snapshot).hexdigest(), rounds=rounds)
    if review:
        print(json.dumps(payload, ensure_ascii=False))
        return
    raw = json.dumps(payload, separators=(",", ":"), ensure_ascii=False).encode()
    digest = hashlib.sha256(raw).hexdigest()
    dest = ROOT / "days" / (day + ".json")
    dest.parent.mkdir(exist_ok=True)
    if dest.exists() and json.loads(dest.read_text()) != digest:
        raise ValueError("Published day already references another board")
    if save(compact, ROOT / "rosters") != roster_sha or save(payload, ROOT / "boards") != digest:
        raise ValueError("Board bytes changed during publication preparation")
    dest.write_text(json.dumps(digest))
    print(day, digest, [len(p["answers"]) for p in rounds])

if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("day", type=datetime.date.fromisoformat)
    parser.add_argument("season", type=int)
    parser.add_argument("--review", action="store_true", help="print a draft without changing publication files")
    args = parser.parse_args()
    build(args.day.isoformat(), args.season, args.review)
