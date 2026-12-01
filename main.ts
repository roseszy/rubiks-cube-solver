// Rubik's Cube solver entry for make.fun rubiks-cube-solver-01-run-20261129.
// One run answers all 10 instances (i001..i010) in /input, writing each
// solution to /output/<id>/solution.txt.
//
// Design (my own Kociemba two-phase implementation, see cube.mjs / tables.mjs
// / search.mjs): for each cube, several restarts solve it from different
// whole-cube rotations with different seeded move orders, keeping the shortest
// solution; a shortener pass then removes any redundant move, and a window
// re-solve pass replaces any contiguous window by a shorter sequence with
// the same net effect. Everything is budgeted by NODE COUNTS, never by the
// clock, and every seed is fixed, so two runs on the same set write
// byte-identical outputs.

import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  Cube, rotateFacelets, faceMapOf, mapMovesBack, allRotations,
} from './cube.mjs';
import { buildTables } from './tables.mjs';
import { solveCube, shorten, windowResolve, shuffledOrder, moveNames } from './search.mjs';

const I = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const O = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// Node budgets (counts, never the clock). Calibrated on the practice set:
// the whole run takes about 30 s on one CPU, inside the 60 s wall.
const NODES_PER_RESTART = 2000000;
const FALLBACK_NODES = 30000000;

// Every orientation of the cube, tried in turn. Each changes which faces are
// the phase-1 U/D axis, so each searches a different set of solutions; the
// stubborn cubes are the ones a few orientations reach and the others do not.
const ROTATIONS = allRotations();

const T = buildTables();

for (const id of readdirSync(I).sort()) {
  const facelets = readFileSync(join(I, id, 'cube.txt'), 'utf8').trim();
  const cube = Cube.fromFacelets(facelets);
  if (cube === null) throw new Error(`${id}/cube.txt names no cube`);
  const cubeIndex = parseInt(id.slice(1), 10) - 1;

  let best = null;

  const consider = (moves) => {
    if (moves === null) return;
    const short = shorten(cube, moves);
    if (best === null || short.length < best.length) best = short;
  };

  // One restart per orientation, each with its own seeded move order.
  for (let r = 0; r < ROTATIONS.length; r++) {
    const rot = ROTATIONS[r];
    const phi = faceMapOf(rot);
    const rotated = Cube.fromFacelets(rotateFacelets(facelets, rot));
    const order = shuffledOrder(cubeIndex * 1000 + r * 131 + 7);
    const res = solveCube(T, rotated, {
      nodeCap: NODES_PER_RESTART, maxLen: 22, order,
    });
    if (res.moves !== null) consider(mapMovesBack(res.moves, phi));
  }

  // Fallback: a plain first-solution search with a large cap. (The restarts
  // above find a solution in practice; this only guarantees an answer.)
  if (best === null) {
    const res = solveCube(T, cube, { nodeCap: FALLBACK_NODES, maxLen: 22 });
    if (res.moves !== null) consider(res.moves);
  }
  if (best === null) throw new Error(`${id}: no solution found`);

  // Window re-solve: shorten the final solution by replacing windows with
  // shorter sequences of the same net effect (fixed node caps, verified).
  best = windowResolve(T, cube, best);

  mkdirSync(join(O, id), { recursive: true });
  writeFileSync(join(O, id, 'solution.txt'), moveNames(best) + '\n');
}
