# MLB Krillion recognizability v1

A clue's regular-season totals determine eligible Diamond IDs and stat evidence.
The generator computes familiarity from baseball records and freezes the score
and tier on the board. Recent All-Stars and actual Hall of Fame inductees
cap the 100 km tier in their pool, even when a slump lowers their recognition
score. The game reads those stored tiers. The model has no
search, audience, or player-pick inputs.

The first release is v1. Earlier numbers below refer to local prototypes.

## Formula critique and revisions

Prototype 2 weighted recent production and the best recent season at 60 points
combined. Counting stats could reward workload even for an ordinary performer.
Hard caps flattened the distinction between a good and exceptional season.
The honors component counted only the best major award, and a retired closer
could fall well below current closers despite a much stronger career.

Prototype 3 uses plate-appearance-weighted OPS alongside visible hitting totals
and uses ERA to temper a pitcher's strikeout or save volume. It reduces the
combined recent and peak weights to 47, uses diminishing returns instead of
hard ceilings on production, and limits playoff credit so a deep October run
cannot dominate. The strongest honor in each year earns credit, and honors
across seasons accumulate with diminishing returns. World Series MVP, All-MLB,
Gold Glove, Silver Slugger, Hank Aaron awards and Hall of Fame induction provide
additional evidence beyond the original honors. The model also gives modest
credit for career milestones and recent seasons that combine home runs and steals.

For comparison, I evaluated versions with and without playoff credit, different
balances of recency and awards, and a version that retained the old counting-stat
production model. This version uses baseball accomplishments as explainable
proxies for familiarity. Club followings, international careers and cultural
visibility can still move a name above or below its baseball score. This model
does not estimate how strongly a specific clue reminds players of a particular
name.

## Prototype 4

Distinct honors can reinforce a breakout, with partial credit for the other
awards in the same season. League equivalents count as one award, as do the
two All-MLB teams. Strong seasons two or three years ago can support recent
recognition when the last two years alone give a misleading picture.

The [official NPB statistics archive](https://npb.jp/bis/eng/2025/stats/)
adds up to 19 points for qualified seasons in Japan's two major leagues.
The checked-in snapshot covers 2009 through 2025, with 106 players matched
by an exact normalized full name unique among MLB players. It excludes
unqualified seasons and misses alternate romanizations and earlier careers.
Matching is name-based and does not independently verify birth dates.
Refresh with `python scripts/mlb-krillion/refresh_npb.py LAST_COMPLETED_YEAR`
(requires Beautiful Soup). The generator records the snapshot digest.
NPB records affect familiarity only. MLB regular-season stats still
determine every eligible answer.

A small bonus for the top tenth of eligible totals applies to home runs,
hits, steals, strikeouts, and saves. That ties some name recognition to the
specific season and stat named in the clue. It does not apply to routine
workload such as appearances. Tied totals receive equal credit.

| Audit pool | Player | prototype 3 → 4 recognition rank |
|---|---|---:|
| 1988 home runs | José Canseco | 14 → 3 |
| 1988 strikeouts | Roger Clemens | 2 → 1 |
| 1998 home runs | Sammy Sosa | 16 → 2 |
| 1998 home runs | Mark McGwire | 17 → 3 |
| 2004 hits | Ichiro Suzuki | 6 → 1 |
| 2004 hits | Omar Vizquel | 23 → 26 |
| 2012 saves | Jonathan Papelbon | 5 → 6 |
| 2012 saves | Jim Johnson | 16 → 8 |
| 2023 runs | Gunnar Henderson | 35 → 33 |
| 2024 strikeouts | Shota Imanaga | 42 → 23 |

Johnson is a tradeoff: 51 saves is memorable for that exact clue, and the
bonus moves him to the 10 km tier. McGwire and Sosa rise sharply, though the
formula still puts Ken Griffey Jr. first in the 1998 pool. The audit is a
baseball judgment check rather than a measurement of answer frequency.

## Release v1

A flat reduction in the clue bonus left Jim Johnson in the 10 km tier
and dropped Sosa and McGwire from second and third to fifth and sixth in the
1998 home run pool. Removing the bonus entirely dropped them to 12th and 16th.
The selected rule scales the existing top-tenth bonus by two factors, each
capped at one: the player's base recognition divided by 50, and their career
total for that stat after subtracting the answer season, divided by the
stat's career benchmark. Those benchmarks are 240 home runs, 1,200 hits,
240 steals, 1,300 strikeouts, and 260 saves. These are tuning choices. The
rule gives a short-career leader less extra credit for their big season,
while preserving recognition from any other part of the model.

| Audit pool | Player | prototype 4 → v1 rank | prototype 4 → v1 km |
|---|---|---:|---:|
| 1998 home runs | Sammy Sosa | 2 → 2 | 10 → 10 |
| 1998 home runs | Mark McGwire | 3 → 3 | 10 → 10 |
| 2012 saves | Jim Johnson | 8 → 13 | 10 → 20 |
| 1996 home runs | Brady Anderson | 30 → 43 | 10 → 20 |
| 1990 saves | Bobby Thigpen | 8 → 15 | 10 → 20 |
| 2000 home runs | Richard Hidalgo | 68 → 92 | 20 → 35 |
| 2019 steals | Mallex Smith | 31 → 45 | 20 → 35 |
| 2004 hits | Ichiro Suzuki | 1 → 1 | 10 → 10 |
| 2008 saves | Francisco Rodríguez | 2 → 3 | 10 → 10 |

The revision also moved Jason Motte from 20 to 60 km in the 2012 saves
pool. That is a cost of discounting one-season leaders, particularly when
a player is remembered for a specific postseason moment. The two December
review drafts retained all 727 answers, stat lines, and tiers. The historical
audit pools are separate from those drafts.

## Review

Run `python scripts/mlb-krillion/build_boards.py YYYY-MM-DD SEASON --review` to
print an unpublished draft. Compare the head, boundaries, and tail of each
eligible pool. The year in the clue determines eligibility. The board date
selects the latest completed season for recent production and honors. Career
totals are fetched at generation time and are not a historical snapshot, so a
retroactive draft cannot reproduce the information available on its old date.

The December 2 and 3 draft comparison preserved all 727 answer IDs and stat
lines across 14 clues. It moved 160 tiers relative to v2. Jansen and Kimbrel
moved from 4th and 11th to 1st and 4th in the 2024 saves pool. Cole moved from
3rd to 1st in 2023 pitching starts. Chourio rose from 60th to 39th in 2024 home
runs, while Toglia stayed 90th. Henderson at 35 km for 2023 runs and Fujinami
at 60 km for 2023 appearances are examples where the ratings can still
underestimate name recognition.

The board generator stores the model version separately from the board schema.
An existing day pointer rejects a changed digest. Older flights continue to
read the scores and tiers frozen in their published boards.
