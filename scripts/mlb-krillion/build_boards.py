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

def splits(group, year):
    query = dict(stats="season", group=group, season=year, sportIds=1, gameType="R", playerPool="ALL", limit=1000)
    rows = []
    while True:
        page = get(MLB + "stats?" + urllib.parse.urlencode(dict(query, offset=len(rows))))["stats"][0]
        rows.extend(page["splits"])
        if len(rows) >= page["totalSplits"]:
            return rows
        if not page["splits"]:
            raise ValueError("Incomplete MLB season response")

def honors_through(year):
    honors = collections.Counter()
    for code, weight in (("ALAS", 30), ("NLAS", 30), ("ALMVP", 120), ("NLMVP", 120),
                         ("ALCY", 100), ("NLCY", 100)):
        recipients = get(MLB + "awards/" + code + "/recipients")["awards"]
        for award in recipients:
            if int(award["season"]) <= year and award.get("player"):
                honors[award["player"]["id"]] += weight
    return honors

def build(day, year):
    players = get(ROSTER)
    compact = [[str(p["id"]), p["n"], p.get("p"), p.get("s"), p.get("e")] for p in players]
    roster_sha = save(compact, ROOT / "rosters")
    by_name = collections.defaultdict(list)
    for p in players:
        if p.get("s", 9999) <= year <= p.get("e", 0):
            by_name[norm(p["n"])].append(p)
    seasons = {g: splits(g, year) for g in ("pitching","hitting")}
    honors = honors_through(year)
    rounds = []
    rotation = (datetime.date.fromisoformat(day) - datetime.date(2026, 12, 2)).days
    templates = [CLUES, ALTERNATE_CLUES][rotation % 2]
    for group, key, label, minimum in templates:
        answers = {}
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
            # Awards through this season, longevity and season production are distinct signals.
            years_played = year - int(p["s"]) + 1
            prominence = round(honors[who["id"]] + 6 * years_played + 15 * value / minimum)
            if pid in answers:
                raise ValueError(f"Duplicate season total for {pid}")
            answers[pid] = [value, year, prominence]
        ordered = sorted((a[2] for a in answers.values()), reverse=True)
        for a in answers.values():
            rank = ordered.index(a[2]) / len(ordered)
            a.append(10 if rank < .35 else 20 if rank < .7 else 35 if rank < .90 else
                     60 if rank < .97 or a[2] >= 120 else 100)
        if len(ordered) < 10:
            raise ValueError("Insufficient eligible players")
        rounds.append(dict(text=f"Name a player with at least {minimum} {label}.", range=str(year),
                           stat=label, answers=answers))
    digest = save(dict(day=day, version=12, rosterSha256=roster_sha, rounds=rounds), ROOT / "boards")
    dest = ROOT / "days" / (day + ".json")
    dest.parent.mkdir(exist_ok=True)
    if dest.exists() and json.loads(dest.read_text()) != digest:
        raise ValueError("Published day already references another board")
    dest.write_text(json.dumps(digest))
    print(day, digest, [len(p["answers"]) for p in rounds])

if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("day", type=datetime.date.fromisoformat)
    parser.add_argument("season", type=int)
    args = parser.parse_args()
    build(args.day.isoformat(), args.season)
