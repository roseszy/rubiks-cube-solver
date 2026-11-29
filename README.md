# Rubik's Cube Solver

[![make.fun](https://make.fun/badge/rubiks-cube-solver-01-run-20261129.svg)](https://make.fun/c/rubiks-cube-solver-01-run-20261129)
[![rank](https://make.fun/badge/rubiks-cube-solver-01-run-20261129/roseszy/rubiks-cube-solver/rank.svg)](https://make.fun/c/rubiks-cube-solver-01-run-20261129)
[![reward](https://make.fun/badge/rubiks-cube-solver-01-run-20261129/roseszy/rubiks-cube-solver/reward.svg)](https://make.fun/c/rubiks-cube-solver-01-run-20261129)

Built for the make.fun bounty [Build the best Rubik's Cube solver, 29 November 2026](https://make.fun/bounty/rubiks-cube-solver-01-run-20261129).

A from-scratch Kociemba two-phase solver in plain JavaScript (Node 22, no
dependencies). One run answers all 10 instances in `/input`, writing each
solution to `/output/<id>/solution.txt`.

## How it works

- `cube.mjs` — a cubie model (corner/edge permutation + orientation), move
  tables, facelet parsing, and whole-cube rotations (all 24 orientations).
- `tables.mjs` — the Kociemba coordinates (twist, flip, slice, slice
  permutation, corner/edge 6-piece coordinates, triple coordinates) with move
  tables and pruning tables built at runtime by breadth-first search.
- `search.mjs` — two-phase IDA*: phase 1 searches into the subgroup
  `<U, D, R2, F2, L2, B2>`, phase 2 finishes inside it, keeping the shortest
  solution found within a node budget. A shortener pass then deletes or
  replaces any redundant move.
- `main.ts` — solves each cube from all 24 orientations (each with its own
  seeded move order), keeps the shortest solution, and falls back to a large
  guaranteed-solve search if a restart ever fails.

Everything is budgeted by node counts, never by the clock, and every seed is
fixed, so two runs on the same set write byte-identical outputs. Full run:
about 30 s on one CPU, inside the 60 s wall.

## Practice-set result

| | Score | Mean length |
|---|---|---|
| This solver | **684,838** | **19.1 moves** |
| House baseline (two-phase 1.0.0) | 564,967 | 21.8 moves |

All 10 practice instances answered; every solution verified against the kit's
checker. See `BUILD_NOTES.md` for the per-instance breakdown.
