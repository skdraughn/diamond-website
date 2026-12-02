"""Refresh the optional NPB evidence from official qualified season tables."""
import argparse
import concurrent.futures
import json
import urllib.request

from bs4 import BeautifulSoup

from build_boards import ROOT, norm, splits

SOURCE = "https://npb.jp/bis/eng/{year}/stats/{table}_{league}.html"
FIRST_YEAR = 2009


def league_season(job):
    group, year, league = job
    url = SOURCE.format(year=year, table="bat" if group == "hitting" else "pit", league=league)
    with urllib.request.urlopen(url, timeout=25) as response:
        page = BeautifulSoup(response.read(), "html.parser")
    rows = []
    # The first table is the qualified leaderboard, before separate relief lists.
    table = page.select_one("tr.ststats").find_parent("table")
    headers = [cell.get_text(strip=True) for cell in table.select("th")]
    for row in table.select("tr.ststats"):
        cells = [cell.get_text(strip=True) for cell in row.select("td")]
        last, separator, first = cells[1].partition(", ")
        if not separator:
            continue
        values = dict(zip(headers[2:], cells[3:], strict=True))
        if group == "hitting":
            stat = {"homeRuns": int(values["HR"]), "hits": int(values["H"]),
                    "stolenBases": int(values["SB"]), "plateAppearances": int(values["PA"]),
                    "ops": round(float(values["OBP"]) + float(values["SLG"]), 3)}
        else:
            stat = {"strikeOuts": int(values["SO"]), "saves": int(values["SV"]),
                    "era": float(values["ERA"])}
        rows.append((norm(first + last), year, league, stat))
    if not rows:
        raise ValueError(f"Missing qualified stats in {url}")
    return group, rows


def main(last_year):
    jobs = [(group, year, league) for group in ("hitting", "pitching")
            for year in range(FIRST_YEAR, last_year + 1) for league in ("c", "p")]
    identities = {}
    for group in ("hitting", "pitching"):
        for row in splits(group, None, stats="career"):
            player = row["player"]
            if player.get("fullName"):
                identities.setdefault(norm(player["fullName"]), set()).add(player["id"])
    records = {}
    with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:
        for group, rows in pool.map(league_season, jobs):
            for name, year, league, stat in rows:
                ids = identities.get(name, set())
                if len(ids) != 1:
                    continue
                player_id = str(next(iter(ids)))
                history = records.setdefault(player_id, {}).setdefault(group, [])
                history.append([year, league, stat])
    for roles in records.values():
        for history in roles.values():
            history.sort(key=lambda row: (row[0], row[1]))
    snapshot = {"firstYear": FIRST_YEAR, "lastYear": last_year, "source": SOURCE, "players": records}
    (ROOT / "npb-qualified-seasons.json").write_text(
        json.dumps(snapshot, ensure_ascii=False, sort_keys=True, separators=(",", ":")) + "\n", encoding="utf-8")
    print(f"{len(records)} uniquely named MLB players matched in {len(jobs)} NPB tables")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("last_year", type=int)
    main(parser.parse_args().last_year)
