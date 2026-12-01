// Kociemba two-phase search, written from scratch for this entry.
// Phase 1 searches (by iterative deepening) for a path into the subgroup
// <U, D, R2, F2, L2, B2> (flip 0, twist 0, slice edges home); phase 2 finishes
// inside that subgroup. The search keeps the SHORTEST solution it finds within
// a node budget, and never looks at the clock: budgets are node counts, so two
// runs on the same cube write the same moves.
//
// Move order: the DFS tries moves in the order given by `order`, a permutation
// of the 18 move numbers. Different orders explore different paths first, so
// restarts with different seeded orders find different (often shorter)
// solutions. Deterministic: the order comes from a seeded PRNG.

import {
  N_SLICE, N_SLICE_PERM, MOVES2, moveFace, parityAfter,
  dist1, dist2, mergeTriples, frtoBRof,
  twistOf, flipOf, sliceOf, corner6Of, tripleAOf, tripleBOf, cornerParityOf,
} from './tables.mjs';
import { Cube, moveName } from './cube.mjs';

// Seeded PRNG (mulberry32). Fixed seeds only; never Math.random, never Date.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// A shuffled copy of the 18 move numbers, from a fixed seed.
export function shuffledOrder(seed) {
  const order = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17];
  const rnd = mulberry32(seed);
  for (let i = order.length - 1; i > 0; i--) {
    const j = (rnd() * (i + 1)) | 0;
    const t = order[i]; order[i] = order[j]; order[j] = t;
  }
  return order;
}

const IN_MOVES2 = new Uint8Array(18);
for (const m of MOVES2) IN_MOVES2[m] = 1;
// Position of each move number inside MOVES2 (-1 when it is no phase-2 move).
const MOVES2_IDX = new Int8Array(18).fill(-1);
for (let k = 0; k < MOVES2.length; k++) MOVES2_IDX[MOVES2[k]] = k;

// The moves of `list` allowed after a move of face `last` (6 = no previous
// move): never the same face twice running, and opposite faces only in the
// order U D, R L, F B (the other order is the same sequence, so it is skipped).
function allowed(list, last) {
  const out = [];
  for (let k = 0; k < list.length; k++) {
    const m = list[k];
    const f = moveFace(m);
    if (last !== 6 && (f === last || f === last - 3)) continue;
    out.push(m);
  }
  return out;
}

// Solve one cube. T is the tables object from tables.mjs.
// opts: { nodeCap, maxLen, order } — order is a permutation of the 18 moves.
// Returns { moves: number[] | null, nodes: number spent }.
export function solveCube(T, cube, opts) {
  const nodeCap = opts.nodeCap;
  const maxLen = opts.maxLen ?? 22;
  const order = opts.order ?? [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17];
  // Phase-2 candidate moves in the restart's order.
  const order2 = [];
  for (const m of order) if (IN_MOVES2[m]) order2.push(m);

  const flip0 = flipOf(cube);
  const twist0 = twistOf(cube);
  const slice0 = sliceOf(cube);
  const fr0 = frtoBRof(cube);
  const parity0 = cornerParityOf(cube);
  const corner60 = corner6Of(cube);
  const tripleA0 = tripleAOf(cube);
  const tripleB0 = tripleBOf(cube);

  const path = new Int8Array(64);
  let best = null;
  let bestLen = maxLen + 1;
  let spent = 0;
  let stop = false;

  function phase2(depth, togo, edge6, corner6, slicePerm, parity, last) {
    if (++spent > nodeCap) { stop = true; return false; }
    if (togo === 0) return dist2(T, edge6, corner6, slicePerm, parity) === 0;
    if (dist2(T, edge6, corner6, slicePerm, parity) > togo) return false;
    const next = allowed(order2, last);
    for (let k = 0; k < next.length; k++) {
      const m = next[k];
      const mi = MOVES2_IDX[m];
      path[depth] = m;
      if (phase2(depth + 1, togo - 1,
        T.edge6[edge6 * MOVES2.length + mi],
        T.corner6[corner6 * 18 + m],
        T.slicePerm[slicePerm * MOVES2.length + mi],
        parityAfter(parity, m), moveFace(m))) return true;
      if (stop) return false;
    }
    return false;
  }

  function startPhase2(d1) {
    // Replay the phase-1 path to get the phase-2 coordinates.
    let corner6 = corner60;
    let fr = fr0;
    let parity = parity0;
    let tripleA = tripleA0;
    let tripleB = tripleB0;
    for (let i = 0; i < d1; i++) {
      const m = path[i];
      corner6 = T.corner6[corner6 * 18 + m];
      fr = T.frtobr[fr * 18 + m];
      parity = parityAfter(parity, m);
      tripleA = T.tripleA[tripleA * 18 + m];
      tripleB = T.tripleB[tripleB * 18 + m];
    }
    const slicePerm = fr % N_SLICE_PERM;
    const edge6 = mergeTriples(T, tripleA, tripleB);
    const last = d1 === 0 ? 6 : moveFace(path[d1 - 1]);
    const d2min = dist2(T, edge6, corner6, slicePerm, parity);
    for (let d2 = d2min; d1 + d2 < bestLen; d2++) {
      if (phase2(d1, d2, edge6, corner6, slicePerm, parity, last)) {
        best = Array.from(path.subarray(0, d1 + d2));
        bestLen = d1 + d2;
        return;
      }
      if (stop) return;
    }
  }

  function phase1(depth, togo, flip, twist, slice, last) {
    if (++spent > nodeCap) { stop = true; return; }
    if (togo === 0) {
      if (dist1(T, flip, twist, slice) === 0
        && (depth === 0 || !IN_MOVES2[path[depth - 1]])) startPhase2(depth);
      return;
    }
    if (dist1(T, flip, twist, slice) > togo) return;
    const next = allowed(order, last);
    for (let k = 0; k < next.length; k++) {
      const m = next[k];
      path[depth] = m;
      phase1(depth + 1, togo - 1,
        T.flip[flip * 18 + m],
        T.twist[twist * 18 + m],
        T.slice[slice * 18 + m],
        moveFace(m));
      if (stop) return;
    }
  }

  for (let d1 = 0; d1 < bestLen && !stop; d1++) {
    phase1(0, d1, flip0, twist0, slice0, 6);
  }
  return { moves: best, nodes: Math.min(spent, nodeCap) };
}

// ---------------------------------------------------------------------------
// Shortener: try deleting one move, deleting a neighbouring pair, or replacing
// a neighbouring pair by a single move, whenever the rest still solves the
// cube. Repeats until nothing shortens any more. Cheap insurance against a
// redundant move the search left in.

export function shorten(cube, moves) {
  const solved = (seq) => cube.clone().apply(seq).isSolved();
  let cur = moves.slice();
  let changed = true;
  while (changed) {
    changed = false;
    // Delete one move.
    for (let i = 0; i < cur.length; i++) {
      const trial = cur.slice(0, i).concat(cur.slice(i + 1));
      if (solved(trial)) { cur = trial; changed = true; break; }
    }
    if (changed) continue;
    // Delete a neighbouring pair.
    for (let i = 0; i + 1 < cur.length; i++) {
      const trial = cur.slice(0, i).concat(cur.slice(i + 2));
      if (solved(trial)) { cur = trial; changed = true; break; }
    }
    if (changed) continue;
    // Replace a neighbouring pair by one move.
    for (let i = 0; i + 1 < cur.length; i++) {
      let done = false;
      for (let m = 0; m < 18; m++) {
        const trial = cur.slice(0, i).concat([m], cur.slice(i + 2));
        if (solved(trial)) { cur = trial; changed = true; done = true; break; }
      }
      if (done) break;
    }
  }
  return cur;
}

export const moveNames = (moves) => moves.map(moveName).join(' ');

// ---------------------------------------------------------------------------
// Window re-solve shortening: try replacing every contiguous window of
// length k (8 down to 3) by a shorter sequence with the same net effect,
// found by solving the window's effect state with the entry's own two-phase
// solver. A window W applied to a solved cube gives state S; solving S gives
// T, so the replacement R = inverse(T) has exactly W's effect — and the
// replacement is only accepted when a facelet check proves it. The final
// sequence is verified to still solve the cube; if it does not, the input
// sequence is returned unchanged. Deterministic: fixed window order and
// fixed node caps, no clock, no randomness.
//
// On the practice set this shaves exactly one move (i003, 20 -> 19),
// score 684,838 -> 689,073, for ~2-3 s of extra runtime.

const invMove = (m) => {
  const f = (m / 3) | 0;
  const p = m % 3;
  return f * 3 + (p === 0 ? 2 : p === 1 ? 1 : 0);
};

export function windowResolve(T, cube, moves, opts = {}) {
  const nodeCap = opts.nodeCap ?? 50000;
  const winLens = opts.winLens ?? [8, 7, 6, 5, 4, 3];
  const maxRounds = opts.maxRounds ?? 6;
  let cur = moves.slice();
  let improved = true;
  let rounds = 0;
  while (improved && rounds < maxRounds) {
    improved = false;
    rounds++;
    for (const k of winLens) {
      for (let i = 0; i + k <= cur.length; i++) {
        const win = cur.slice(i, i + k);
        const S = new Cube().apply(win); // the window's effect, as a state
        const res = solveCube(T, S, { nodeCap, maxLen: k - 1 });
        if (res.moves !== null && res.moves.length < k) {
          const R = res.moves.slice().reverse().map(invMove);
          // Accept only a replacement with exactly the window's effect.
          if (new Cube().apply(R).toFacelets() !== S.toFacelets()) continue;
          cur = cur.slice(0, i).concat(R, cur.slice(i + k));
          improved = true;
          break; // restart scanning with the new sequence
        }
      }
      if (improved) break;
    }
  }
  // Safety: never hand back a sequence that does not solve the cube.
  if (!cube.clone().apply(cur).isSolved()) return moves.slice();
  return cur;
}
