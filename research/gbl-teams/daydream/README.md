# Daydream Destinations: exhaustive team-of-3 search (Play! Pokémon rules)

Season preview data from PvPoke's `preview-december-2026` branch (`data-src-preview/`; energy values are PvPoke's
estimates until the season starts). Great League, no Megas, Minior banned, Mimikyu legal, one per Pokédex number
(Alolan/Kanto Ninetales and Shadow/plain collide). 152 Pokémon (PvPoke's preview top 130 plus the user's logged
pieces), one moveset each, so 566,916 legal teams of 3.

Results are in the app: **Analyze → Diagnostics → Daydream Destinations** (`app/src/data/daydream-search.json`,
written by `scripts/dd-export-app.py` from `rounds/`).

## Method: an exhaustive double oracle

Each round:
1. **Pool and equilibrium** (`dd-round.ts`, on the coordinator). Every pair of pool strategies (team + lead) plays a
   full 3v3 game (`g3m.ts`: HP, energy and shields carried; ten lead/switch plans solved as a mixed strategy), and the
   pool's equilibrium is solved by fictitious play.
2. **Sweep** (`dd-sweep.ts`, on cloud workers). Every legal team, on all three leads, plays every new equilibrium
   strategy. Columns from earlier rounds are kept, so a round only costs its new strategies.
3. **Rank** (`dd-rank.py`). Every team's best lead against the mix. The top 200 teams outside the pool become the
   next round's challengers. **Converged** when no legal team averages above 51.5% against the mix.
4. **Show 6** (`dd-six.py`). Sixes built from the top 400 threes, then hill-climbed over all 152 Pokémon, scored by
   their best three against each mix strategy.

Infrastructure: `dd-daemon.sh` (work-stealing workers, 416 units per round, claims on their own branches),
`dd-coordinator.sh` (merge → rank → publish → next pool; resumable; `STOP_AFTER`), `dd-merge.py` (one row per
team across overlapping sources, fails on any gap), `dd-redo.py` (units marked done whose rows are missing).

## Where it ended (stopped after round 2 to save usage, not converged)

| Round | Mix size | Best team vs the mix | Teams above 51.5% |
|---|---|---|---|
| 0 | 23 | 56.5% | 2,257 |
| 1 | 42 | 54.7% | 480 |
| 2 | 66 | **52.5%** | **20** |

About 199M full 3v3 games in all. Round 2's mix is close to an equilibrium: no team gains more than 2.5 points
against it. To continue: `STOP_AFTER=<r> dd-coordinator.sh auto <work dir>` plays round 3 from
`rounds/challengers-3.json` (the work dir also needs `pay.tsv` and `vals-*.npz`, which are not committed), then the
daemons sweep its columns.

Raw sweep rows live on the worker branches (`claude/dd-shard-*`, `claude/dd-r1-shard-*`, `claude/dd-w*-*`).

## Known caveats

- One moveset per Pokémon (PvPoke's preview pick) at rank-1 IVs. Alternate movesets and the Pokémon outside the
  top 130 were not tried.
- The Show 6 score assumes you read the opponent's exact three and lead from their six, so many sixes cover the
  whole mix. Treat it as a shortlist; full six-vs-six pick games are the next step.
