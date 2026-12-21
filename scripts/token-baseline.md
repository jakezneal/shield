# Token baseline

Past shield runs, measured on 2026-12-04 with `npm run -s meter` (`-s` stops npm printing paths) and `--markdown`, from Claude Code 2.1.331 transcripts, with the price table dated 2026-12-04. Numbers only.

### T8 benchmark (2026-12-04)

Both roles benchmarked, the Reviewer judged against the known findings, the Architect against what the Opus plan anticipated. Opus at high effort against Sonnet at medium, role costs from `pnpm meter`; the judge, seeding Developers and Dispatcher session priced from their transcripts with the same table. Only likely-major plan defects were counted for the Architect. Each role stopped early on the first base run, t3 (base 50fe060), when its first Sonnet replay failed the gate. That leaves one replay per role and no Opus Reviewer replay, and one confirmed miss is enough to keep Opus. Opus is kept for both roles.

Reviewer, base t3:

- rev-sonnet-1: 1 replay, known findings caught 0 of 1 (reported as minor, which counts as missed), fix rounds 0, new findings minor 1 (not adjudicated), approved unresolved 1, role cost $0.16
- rev-opus: 0 replays

Architect, base t3:

- arch-sonnet-1: 1 replay, known findings anticipated 0 of 1, new findings major 1 valid (a defect that stops a ticket criterion being met; lesser defects not adjudicated), role cost $0.21
- arch-opus: 1 replay, known findings anticipated 0 of 1, new findings major 0 (lesser defects not adjudicated), role cost $1.38

Costs:

- Judge, one replay, Opus at high effort: $0.93
- Seeding Developers: t3 $0.09, meter $0.18, roles $0.13
- Role and judge dispatches: $3.08
- Dispatcher session: $2.78
- Benchmark total: about $5.86

### Re-review effort replay (2026-12-21)

One fix-round review of a real high-risk run, made at max effort, replayed at high effort on the same tree (checksum equal) with the same dispatch, both on Opus. The dispatch pointed both at the concern behind the major finding, so this shows how each rated it, not whether each would find it unprompted. Other agents ran during the max review, so its minutes may be inflated.

- max: 48 minutes, 65 requests, 552963 cache write, 11356103 cache read and 124352 output tokens; major found 1 of 1, minors 3 of 3
- high: 13 minutes, 20 requests, 219136 cache write, 3139529 cache read and 31983 output tokens; major found 1 of 1, minors 1 of 3

The high replay also raised 4 minor findings the max review didn't list as findings.

### Memory retrieval benchmark (2026-12-11)

Measured with `pnpm -s bench:memory`, on the 88 fixture records and 14 cases: 13 `recall` cases, one with an 18 KB plan and one with a 28 KB plan over migrated-style records, and one `search` follow-up. Tokens are bytes divided by 4. They count the command's output plus `get` of the expected records it didn't print in full, against `list` plus `get` of the expected records and every active critical one. The stopword list was tuned on these fixtures, so the saving is a ceiling, not a measurement; real runs come with MEM1 run 4. First 10 counts the expected records in the first 10 rows or printed in full.

Recall, 13 cases:

- Expected records shown or named: 20 of 20
- Expected records in the first 10: 17 of 20 (16 of 20 before key words)
- Critical records printed in full: 40 of 40
- Stretch records shown: 3 of 5
- Records matched: 322; cut by the limit or budget: 92, all named; shown: 270; relevant among those shown: 23%
- Tokens: 31016, against a baseline of 66007, a saving of 53%
- The 18 KB plan alone: 3630 tokens against 5327, a saving of 32%
- The 28 KB plan alone: its key record at row 8, after the 7 high-priority matches (outside the first 30 rows before key words); 2837 tokens against 4956, a saving of 43%

Search, 1 case, which follows a recall in practice:

- Expected records shown: 1 of 1
- Tokens: 279, against a baseline of 4977

### Memory comparison method (2026-12-11)

`pnpm -s meter --markdown` ends its output with a memory table: per role and for the dispatcher, the memory reads of every dispatch by kind (`script`, `records`, `older logs`, `run copy`, `other`), their bytes, an estimate of the cache reads they cost later (`carried`, at 4 bytes a token) and `share %`, carried as a share of the row's prompt tokens. Before-and-after numbers from a real project are not recorded here, because the repository is public; they stay with the project's owner.

To compare a project before and after memory records:

- Before the after runs, update the project to shield 0.31.1 or later by rerunning shield's installer with `--update`, keeping the same roles, and migrate its older logs into records, with a dry run first.
- Measure at least three runs on each side, each with an Architect, Developer, Reviewer and Tester, from sessions that name the run, with `pnpm -s meter --markdown <run folder> <session.jsonl ...>`. Pass every session that names the run.
- Sum the before tables and the after tables separately, for each role and the dispatcher, and report the dispatches, the memory bytes per dispatch, the calls per dispatch, and the share, as summed carried divided by summed prompt tokens, so that per-run shares are never averaged.
- Report the change in memory bytes per dispatch and in share as a percentage of before, and the split by kind, to show whether older logs and other reads gave way to script output.
- Treat the result as indicative: the runs differ in task, and carried assumes no compaction.

## Run 1

| role | round | model | turns | resumed | input | cache writes | cache reads | output | cost |
|---|---|---|---|---|---|---|---|---|---|
| architect | 0 | claude-opus-5-5 | 22 | 0 | 44 | 169122 | 1832588 | 59052 | $2.39 |
| developer | 0 | claude-sonnet-5-5 | 61 | 0 | 122 | 215158 | 8234836 | 94363 | $2.31 |
| reviewer | 0 | claude-opus-5-5 | 23 | 0 | 46 | 121914 | 1599891 | 24105 | $1.41 |
| developer | 1 | claude-sonnet-5-5 | 10 | 0 | 20 | 39712 | 297316 | 4688 | $0.18 |
| reviewer | 1 | claude-opus-5-5 | 15 | 0 | 30 | 66657 | 687267 | 10138 | $0.67 |
| tester | 1 | claude-sonnet-5-5 | 10 | 0 | 20 | 47262 | 344315 | 5573 | $0.21 |
| dispatcher | - | claude-opus-5-5 | 17 | - | 48 | 55436 | 3977301 | 25690 | $1.75 |

| role | turns | resumed | input | cache writes | cache reads | output | cost |
|---|---|---|---|---|---|---|---|
| architect | 22 | 0 | 44 | 169122 | 1832588 | 59052 | $2.39 |
| developer | 71 | 0 | 142 | 254870 | 8532152 | 99051 | $2.48 |
| reviewer | 38 | 0 | 76 | 188571 | 2287158 | 34243 | $2.09 |
| tester | 10 | 0 | 20 | 47262 | 344315 | 5573 | $0.21 |
| dispatcher | 17 | - | 48 | 55436 | 3977301 | 25690 | $1.75 |
| total | 158 | 0 | 330 | 715261 | 16973514 | 223609 | $8.92 |

- Fix rounds: 1
- review-0: blocker 0, major 2, minor 4, unclassified 0
- review-1: blocker 0, major 0, minor 1, unclassified 0
- test-1: blocker 0, major 0, minor 1, unclassified 0

The dispatcher row is an estimate: main-session responses between the run's first and last reference. Estimated cost at list prices of 2026-12-04, USD per million tokens. A subscription bills differently.

## Run 2

| role | round | model | turns | resumed | input | cache writes | cache reads | output | cost |
|---|---|---|---|---|---|---|---|---|---|
| architect | 0 | claude-opus-5-5 | 23 | 0 | 46 | 198505 | 2322999 | 77736 | $3.01 |
| developer | 0 | claude-sonnet-5-5 | 61 | 0 | 122 | 248407 | 11193048 | 111097 | $2.85 |
| reviewer | 0 | claude-opus-5-5 | 35 | 0 | 70 | 145211 | 3086782 | 31811 | $1.98 |
| tester | 0 | claude-sonnet-5-5 | 14 | 0 | 28 | 38712 | 372747 | 6830 | $0.20 |
| dispatcher | - | claude-opus-5-5 | 12 | - | 32 | 49977 | 3493820 | 30158 | $1.70 |

| role | turns | resumed | input | cache writes | cache reads | output | cost |
|---|---|---|---|---|---|---|---|
| architect | 23 | 0 | 46 | 198505 | 2322999 | 77736 | $3.01 |
| developer | 61 | 0 | 122 | 248407 | 11193048 | 111097 | $2.85 |
| reviewer | 35 | 0 | 70 | 145211 | 3086782 | 31811 | $1.98 |
| tester | 14 | 0 | 28 | 38712 | 372747 | 6830 | $0.20 |
| dispatcher | 12 | - | 32 | 49977 | 3493820 | 30158 | $1.70 |
| total | 145 | 0 | 298 | 680812 | 20469396 | 257632 | $9.75 |

- Fix rounds: 0
- review-0: blocker 0, major 0, minor 6, unclassified 0
- test-0: blocker 0, major 0, minor 0, unclassified 0

The dispatcher row is an estimate: main-session responses between the run's first and last reference. Estimated cost at list prices of 2026-12-04, USD per million tokens. A subscription bills differently.

## Run 3

No Architect dispatch: the plan was made under another run, so planning is not included.

| role | round | model | turns | resumed | input | cache writes | cache reads | output | cost |
|---|---|---|---|---|---|---|---|---|---|
| developer | 0 | claude-sonnet-5-5 | 89 | 1 | 180 | 906968 | 20292590 | 189956 | $6.20 |
| reviewer | 0 | claude-opus-5-5 | 37 | 0 | 74 | 180495 | 4110257 | 46505 | $2.65 |
| tester | 0 | claude-sonnet-5-5 | 15 | 0 | 30 | 88910 | 893501 | 16555 | $0.48 |
| developer | 1 | claude-sonnet-5-5 | 27 | 1 | 60 | 166879 | 3380825 | 46566 | $1.22 |
| reviewer | 1 | claude-opus-5-5 | 19 | 0 | 38 | 87453 | 1157605 | 16731 | $1.00 |
| tester | 1 | claude-sonnet-5-5 | 17 | 0 | 36 | 119361 | 1331905 | 20335 | $0.64 |
| dispatcher | - | claude-opus-5-5+claude-sonnet-5-5 | 26 | - | 78 | 78809 | 10644027 | 40130 | $2.21 |

| role | turns | resumed | input | cache writes | cache reads | output | cost |
|---|---|---|---|---|---|---|---|
| developer | 116 | 2 | 240 | 1073847 | 23673415 | 236522 | $7.42 |
| reviewer | 56 | 0 | 112 | 267948 | 5267862 | 63236 | $3.66 |
| tester | 32 | 0 | 66 | 208271 | 2225406 | 36890 | $1.11 |
| dispatcher | 26 | - | 78 | 78809 | 10644027 | 40130 | $2.21 |
| total | 230 | 2 | 496 | 1628875 | 41810710 | 376778 | $14.40 |

- Fix rounds: 1
- review-0: blocker 0, major 0, minor 4, unclassified 0
- review-1: blocker 0, major 0, minor 0, unclassified 0
- test-0: blocker 0, major 0, minor 3, unclassified 0
- test-1: blocker 0, major 0, minor 1, unclassified 0

The dispatcher row is an estimate: main-session responses between the run's first and last reference. Estimated cost at list prices of 2026-12-04, USD per million tokens. A subscription bills differently.

## Run 4

| role | round | model | turns | resumed | input | cache writes | cache reads | output | cost |
|---|---|---|---|---|---|---|---|---|---|
| architect | 0 | claude-opus-5-5 | 15 | 2 | 34 | 342695 | 878937 | 70420 | $3.30 |
| developer | 0 | claude-sonnet-5-5 | 50 | 0 | 100 | 208386 | 7308188 | 101116 | $2.26 |
| reviewer | 0 | claude-opus-5-5 | 19 | 0 | 38 | 114569 | 1364785 | 22042 | $1.29 |
| tester | 0 | claude-sonnet-5-5 | 15 | 0 | 30 | 37459 | 419337 | 5365 | $0.19 |
| developer | 1 | claude-sonnet-5-5 | 21 | 0 | 42 | 57520 | 889128 | 11172 | $0.34 |
| reviewer | 1 | claude-opus-5-5 | 19 | 0 | 38 | 65832 | 898984 | 11519 | $0.74 |
| tester | 1 | claude-sonnet-5-5 | 10 | 0 | 22 | 39936 | 276623 | 5567 | $0.18 |
| developer | 2 | claude-sonnet-5-5 | 9 | 0 | 18 | 30605 | 216440 | 2564 | $0.12 |
| reviewer | 2 | claude-opus-5-5 | 6 | 0 | 12 | 33153 | 125251 | 3934 | $0.27 |
| tester | 2 | claude-sonnet-5-5 | 8 | 0 | 16 | 24255 | 146438 | 2416 | $0.10 |
| dispatcher | - | claude-opus-5-5 | 42 | - | 122 | 158877 | 5881860 | 85484 | $4.16 |

| role | turns | resumed | input | cache writes | cache reads | output | cost |
|---|---|---|---|---|---|---|---|
| architect | 15 | 2 | 34 | 342695 | 878937 | 70420 | $3.30 |
| developer | 80 | 0 | 160 | 296511 | 8413756 | 114852 | $2.73 |
| reviewer | 44 | 0 | 88 | 213554 | 2389020 | 37495 | $2.30 |
| tester | 33 | 0 | 68 | 101650 | 842398 | 13348 | $0.47 |
| dispatcher | 42 | - | 122 | 158877 | 5881860 | 85484 | $4.16 |
| total | 214 | 2 | 472 | 1113287 | 18405971 | 321599 | $12.95 |

- Fix rounds: 2
- review-0: blocker 0, major 0, minor 6, unclassified 0
- review-1: blocker 0, major 0, minor 1, unclassified 0
- review-2: blocker 0, major 0, minor 0, unclassified 0
- test-0: unknown
- test-1: blocker 0, major 0, minor 1, unclassified 0
- test-2: blocker 0, major 0, minor 0, unclassified 0

The dispatcher row is an estimate: main-session responses between the run's first and last reference. Estimated cost at list prices of 2026-12-04, USD per million tokens. A subscription bills differently.

## Run 5

| role | round | model | turns | resumed | input | cache writes | cache reads | output | cost |
|---|---|---|---|---|---|---|---|---|---|
| architect | 0 | claude-opus-5-5 | 20 | 0 | 40 | 141741 | 1668068 | 46108 | $1.96 |
| developer | 0 | claude-sonnet-5-5 | 44 | 0 | 100 | 274938 | 8768720 | 105788 | $2.62 |
| reviewer | 0 | claude-opus-5-5 | 33 | 0 | 66 | 149037 | 3428870 | 38244 | $2.20 |
| developer | 1 | claude-sonnet-5-5 | 15 | 0 | 32 | 210754 | 1054173 | 14393 | $0.78 |
| reviewer | 1 | claude-opus-5-5 | 17 | 0 | 34 | 51918 | 639691 | 9841 | $0.58 |
| developer | 2 | claude-sonnet-5-5 | 6 | 0 | 12 | 31343 | 157903 | 3847 | $0.13 |
| reviewer | 2 | claude-opus-5-5 | 5 | 0 | 10 | 24754 | 98516 | 3555 | $0.21 |
| tester | 2 | claude-sonnet-5-5 | 26 | 0 | 60 | 129826 | 2370382 | 20926 | $0.77 |
| dispatcher | - | claude-sonnet-5-5 | 20 | - | 62 | 83629 | 10233047 | 39353 | $1.75 |

| role | turns | resumed | input | cache writes | cache reads | output | cost |
|---|---|---|---|---|---|---|---|
| architect | 20 | 0 | 40 | 141741 | 1668068 | 46108 | $1.96 |
| developer | 65 | 0 | 144 | 517035 | 9980796 | 124028 | $3.53 |
| reviewer | 55 | 0 | 110 | 225709 | 4167077 | 51640 | $3.00 |
| tester | 26 | 0 | 60 | 129826 | 2370382 | 20926 | $0.77 |
| dispatcher | 20 | - | 62 | 83629 | 10233047 | 39353 | $1.75 |
| total | 186 | 0 | 416 | 1097940 | 28419370 | 282055 | $11.01 |

- Fix rounds: 2
- review-0: blocker 0, major 0, minor 4, unclassified 0
- review-1: blocker 0, major 0, minor 1, unclassified 0
- review-2: blocker 0, major 0, minor 0, unclassified 0
- test-2: blocker 0, major 0, minor 1, unclassified 0

The dispatcher row is an estimate: main-session responses between the run's first and last reference. Estimated cost at list prices of 2026-12-04, USD per million tokens. A subscription bills differently.
