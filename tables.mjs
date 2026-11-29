// Kociemba two-phase coordinates and tables, written from scratch for this entry.
// All tables are built at runtime from the cube model (deterministic, no clock).
// Coordinates:
//   twist      0..2186  corner orientation, base 3 of co[0..6]
//   flip       0..2047  edge orientation, base 2 of eo[0..10]
//   slice      0..494   which 4 of the 12 edge positions hold the slice edges
//   slicePerm  0..23    order of the slice edges inside the slice (phase 2 only)
//   corner6    0..20159 permutation of corners URF..DLF among the 8 positions
//   edge6      0..20159 permutation of edges UR..DF among the 8 non-slice positions
//   tripleA    0..1319  placement of edges UR, UF, UL among the 12 positions
//   tripleB    0..1319  placement of edges UB, DR, DF among the 12 positions
//   parity     0..1     parity of the corner permutation

import { Cube } from './cube.mjs';

export const N_TWIST = 2187;
export const N_FLIP = 2048;
export const N_SLICE = 495;
export const N_SLICE_PERM = 24;
export const N_CORNER6 = 20160;
export const N_EDGE6 = 20160;
export const N_TRIPLE = 1320;

// Phase 2 moves: U, U2, U', R2, F2, D, D2, D', L2, B2 (move numbers).
export const MOVES2 = [0, 1, 2, 4, 7, 9, 10, 11, 13, 16];
// Face of a move number.
export const moveFace = (m) => (m / 3) | 0;
// A quarter turn is an odd corner permutation; a half turn is even.
export const parityAfter = (parity, m) => parity ^ ((m % 3) === 1 ? 0 : 1);

// ---------------------------------------------------------------------------
// Combinatorics helpers.

export function cnk(n, k) {
  if (n < k || k < 0) return 0;
  if (k > n / 2) k = n - k;
  let s = 1;
  for (let i = n, j = 1; i > n - k; i--, j++) { s *= i; s /= j; }
  return s;
}

export function factorial(n) {
  let r = 1;
  for (let i = 2; i <= n; i++) r *= i;
  return r;
}

// The Lehmer code of a sequence: the rank of the sequence among the
// permutations of `order` (the canonical piece order), in factorial base.
function lehmerCode(seq, order) {
  const k = seq.length;
  const rest = order.slice();
  let code = 0;
  for (let j = 0; j < k; j++) {
    const d = rest.indexOf(seq[j]);
    code = code * (k - j) + d;
    rest.splice(d, 1);
  }
  return code;
}

function lehmerDecode(code, order) {
  const k = order.length;
  const rest = order.slice();
  const seq = [];
  for (let j = 0; j < k; j++) {
    const f = factorial(k - 1 - j);
    const d = (code / f) | 0;
    code -= d * f;
    seq.push(rest[d]);
    rest.splice(d, 1);
  }
  return seq;
}

// The combinadic index of sorted position indices c[0] < ... < c[k-1].
function combIndex(cs) {
  let idx = 0;
  for (let j = 0; j < cs.length; j++) idx += cnk(cs[j], j + 1);
  return idx;
}

function combDecode(a, k, n) {
  const cs = new Array(k);
  for (let j = k - 1; j >= 0; j--) {
    let c = j;
    while (cnk(c + 1, j + 1) <= a) c++;
    cs[j] = c;
    a -= cnk(c, j + 1);
  }
  return cs;
}

// A permutation coordinate of `arr` (a cp or ep array): the pieces in
// `pieces` are found at the positions in `positions` (in order); the index is
// comb * k! + Lehmer code. `positions` lists the position indices to look at.
export function permGet(arr, pieces, positions) {
  const k = pieces.length;
  const inSet = new Set(pieces);
  const posIdx = [];
  const seq = [];
  for (let j = 0; j < positions.length; j++) {
    const p = arr[positions[j]];
    if (inSet.has(p)) { posIdx.push(j); seq.push(p); }
  }
  return combIndex(posIdx) * factorial(k) + lehmerCode(seq, pieces);
}

// Inverse of permGet: write the coordinate's value into `arr`, filling every
// other position with the remaining pieces in ascending order.
export function permSet(arr, pieces, positions, index) {
  const k = pieces.length;
  const f = factorial(k);
  const comb = (index / f) | 0;
  const leh = index % f;
  const cs = combDecode(comb, k, positions.length);
  const seq = lehmerDecode(leh, pieces);
  const used = new Set();
  for (let j = 0; j < k; j++) {
    arr[positions[cs[j]]] = seq[j];
    used.add(seq[j]);
  }
  const rest = [];
  for (let p = 0; p < arr.length; p++) if (!pieces.includes(p)) rest.push(p);
  let r = 0;
  for (let i = 0; i < arr.length; i++) {
    if (arr[i] === undefined) arr[i] = rest[r++];
  }
  return arr;
}

// ---------------------------------------------------------------------------
// Coordinate read/write on a Cube (each touches only its own arrays).

export function twistOf(cube) {
  let v = 0;
  for (let i = 0; i < 7; i++) v = 3 * v + cube.co[i];
  return v;
}

export function twistSet(cube, v) {
  let sum = 0;
  for (let i = 6; i >= 0; i--) {
    cube.co[i] = v % 3;
    sum += cube.co[i];
    v = (v / 3) | 0;
  }
  cube.co[7] = (3 - (sum % 3)) % 3;
  return cube;
}

export function flipOf(cube) {
  let v = 0;
  for (let i = 0; i < 11; i++) v = 2 * v + cube.eo[i];
  return v;
}

export function flipSet(cube, v) {
  let sum = 0;
  for (let i = 10; i >= 0; i--) {
    cube.eo[i] = v % 2;
    sum += cube.eo[i];
    v = (v / 2) | 0;
  }
  cube.eo[11] = (2 - (sum % 2)) % 2;
  return cube;
}

const POS8 = [0, 1, 2, 3, 4, 5, 6, 7];
const POS12 = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
const CORNERS_6 = [0, 1, 2, 3, 4, 5];
const EDGES_6 = [0, 1, 2, 3, 4, 5];
const SLICE_EDGES = [8, 9, 10, 11];

export const corner6Of = (cube) => permGet(cube.cp, CORNERS_6, POS8);
export const edge6Of = (cube) => permGet(cube.ep, EDGES_6, POS8);
export const tripleAOf = (cube) => permGet(cube.ep, [0, 1, 2], POS12);
export const tripleBOf = (cube) => permGet(cube.ep, [3, 4, 5], POS12);
export const frtoBRof = (cube) => permGet(cube.ep, SLICE_EDGES, POS12);
export const sliceOf = (cube) => (frtoBRof(cube) / N_SLICE_PERM) | 0;
export const slicePermOf = (cube) => frtoBRof(cube) % N_SLICE_PERM;

export function cornerParityOf(cube) {
  let s = 0;
  for (let i = 7; i >= 1; i--) {
    for (let j = i - 1; j >= 0; j--) if (cube.cp[j] > cube.cp[i]) s++;
  }
  return s % 2;
}

// ---------------------------------------------------------------------------
// Move tables. Built by walking each face's three powers in turn: applying a
// quarter turn four times restores the cube, so one walk of 4 quarter turns
// yields all three powers of that face.

function buildMoveTable(size, moves, setFn, getFn) {
  const width = moves.length;
  const table = new Int32Array(size * width);
  const cube = new Cube();
  for (let i = 0; i < size; i++) {
    // Reset to solved, then set this coordinate.
    cube.cp = [0, 1, 2, 3, 4, 5, 6, 7];
    cube.co = [0, 0, 0, 0, 0, 0, 0, 0];
    cube.ep = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
    cube.eo = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
    setFn(cube, i);
    for (let face = 0; face < 6; face++) {
      for (let k = 0; k < 3; k++) {
        cube.quarter(face);
        const m = face * 3 + k;
        const col = moves.indexOf(m);
        if (col >= 0) table[i * width + col] = getFn(cube);
      }
      cube.quarter(face); // fourth turn restores the cube
    }
  }
  return table;
}

// ---------------------------------------------------------------------------
// Pruning tables by breadth-first search from the solved state's index
// (a queue, not a scan). `start` is the index of the solved state in this
// table's layout: for the phase-1 tables the solved slice combination is 494,
// so the solved index is 494, not 0.

function bfsTable(size, moves, nextFn, start) {
  const table = new Uint8Array(size).fill(255);
  table[start] = 0;
  const queue = [start];
  let head = 0;
  let done = 1;
  while (head < queue.length) {
    const i = queue[head++];
    const d = table[i];
    for (let k = 0; k < moves.length; k++) {
      const j = nextFn(i, moves[k], k);
      if (table[j] === 255) {
        table[j] = d + 1;
        queue.push(j);
        if (++done === size) return table;
      }
    }
  }
  return table;
}

// ---------------------------------------------------------------------------

export function buildTables() {
  const T = {};
  // Move tables (18 moves, except edge6 which only needs the 10 phase-2 moves).
  T.twist = buildMoveTable(N_TWIST, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17],
    (c, i) => twistSet(c, i), twistOf);
  T.flip = buildMoveTable(N_FLIP, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17],
    (c, i) => flipSet(c, i), flipOf);
  T.frtobr = buildMoveTable(11880, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17],
    (c, i) => { c.ep = new Array(12).fill(undefined); permSet(c.ep, SLICE_EDGES, POS12, i); }, frtoBRof);
  T.corner6 = buildMoveTable(N_CORNER6, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17],
    (c, i) => { c.cp = new Array(8).fill(undefined); permSet(c.cp, CORNERS_6, POS8, i); }, corner6Of);
  T.edge6 = buildMoveTable(N_EDGE6, MOVES2,
    (c, i) => { c.ep = new Array(12).fill(undefined); permSet(c.ep, EDGES_6, POS8, i); }, edge6Of);
  T.tripleA = buildMoveTable(N_TRIPLE, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17],
    (c, i) => { c.ep = new Array(12).fill(undefined); permSet(c.ep, [0, 1, 2], POS12, i); }, tripleAOf);
  T.tripleB = buildMoveTable(N_TRIPLE, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17],
    (c, i) => { c.ep = new Array(12).fill(undefined); permSet(c.ep, [3, 4, 5], POS12, i); }, tripleBOf);

  // The slice combination transition, read off the FRtoBR table with the
  // permutation part fixed at 0 (the combination move does not depend on it).
  T.slice = new Int32Array(N_SLICE * 18);
  for (let s = 0; s < N_SLICE; s++) {
    for (let m = 0; m < 18; m++) {
      T.slice[s * 18 + m] = (T.frtobr[(s * N_SLICE_PERM) * 18 + m] / N_SLICE_PERM) | 0;
    }
  }
  // The slice permutation transition inside the subgroup (slice edges stay in
  // the slice, so the FRtoBR index is 494*24 + perm throughout phase 2).
  const SUBGROUP_BASE = 494 * N_SLICE_PERM;
  T.slicePerm = new Int32Array(N_SLICE_PERM * MOVES2.length);
  for (let p = 0; p < N_SLICE_PERM; p++) {
    for (let k = 0; k < MOVES2.length; k++) {
      T.slicePerm[p * MOVES2.length + k] = T.frtobr[(SUBGROUP_BASE + p) * 18 + MOVES2[k]] % N_SLICE_PERM;
    }
  }

  // Pruning tables. The solved slice combination is 494, so the phase-1
  // tables start their BFS at index 494 (flip/twist 0, slice 494); the
  // phase-2 tables start at 0 (all coordinates 0 at solved).
  const ALL18 = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17];
  T.p1Flip = bfsTable(N_SLICE * N_FLIP, ALL18, (i, m) => {
    const flip = (i / N_SLICE) | 0;
    const slice = i % N_SLICE;
    return T.flip[flip * 18 + m] * N_SLICE + T.slice[slice * 18 + m];
  }, N_SLICE - 1);
  T.p1Twist = bfsTable(N_SLICE * N_TWIST, ALL18, (i, m) => {
    const twist = (i / N_SLICE) | 0;
    const slice = i % N_SLICE;
    return T.twist[twist * 18 + m] * N_SLICE + T.slice[slice * 18 + m];
  }, N_SLICE - 1);
  // Phase 2: index (coord*24 + slicePerm)*2 + parity, coord in 0..20159.
  T.p2Edge = bfsTable(N_SLICE_PERM * N_EDGE6 * 2, MOVES2, (i, m, k) => {
    const parity = i % 2;
    const slicePerm = ((i / 2) | 0) % N_SLICE_PERM;
    const c = ((i / 2 / N_SLICE_PERM) | 0);
    return (T.edge6[c * MOVES2.length + k] * N_SLICE_PERM + T.slicePerm[slicePerm * MOVES2.length + k]) * 2
      + parityAfter(parity, m);
  }, 0);
  T.p2Corner = bfsTable(N_SLICE_PERM * N_CORNER6 * 2, MOVES2, (i, m, k) => {
    const parity = i % 2;
    const slicePerm = ((i / 2) | 0) % N_SLICE_PERM;
    const c = ((i / 2 / N_SLICE_PERM) | 0);
    return (T.corner6[c * 18 + m] * N_SLICE_PERM + T.slicePerm[slicePerm * MOVES2.length + k]) * 2
      + parityAfter(parity, m);
  }, 0);
  return T;
}

// The phase-1 distance: how far (flip, twist, slice) is from the subgroup.
export function dist1(T, flip, twist, slice) {
  const a = T.p1Flip[flip * N_SLICE + slice];
  const b = T.p1Twist[twist * N_SLICE + slice];
  return a > b ? a : b;
}

// The phase-2 distance: how far (edge6, corner6, slicePerm, parity) is from solved.
export function dist2(T, edge6, corner6, slicePerm, parity) {
  const a = T.p2Edge[(edge6 * N_SLICE_PERM + slicePerm) * 2 + parity];
  const b = T.p2Corner[(corner6 * N_SLICE_PERM + slicePerm) * 2 + parity];
  return a > b ? a : b;
}

// Convert (tripleA, tripleB) of a subgroup cube into its edge6 coordinate.
// The two triples place edges 0..5; in the subgroup they sit in positions
// 0..7, so edge6 is their combinadic over those 8 positions plus Lehmer code.
export function mergeTriples(T, tripleA, tripleB) {
  // Decode both triples into edge placements.
  const ep = new Array(12).fill(-1);
  const place = (triple, pieces) => {
    const f = factorial(3);
    const comb = (triple / f) | 0;
    let leh = triple % f;
    const cs = combDecode(comb, 3, 12);
    const order = [];
    const rest = pieces.slice();
    for (let j = 0; j < 3; j++) {
      const fac = factorial(2 - j);
      const d = (leh / fac) | 0;
      leh -= d * fac;
      order.push(rest[d]);
      rest.splice(d, 1);
    }
    for (let j = 0; j < 3; j++) ep[cs[j]] = order[j];
  };
  place(tripleA, [0, 1, 2]);
  place(tripleB, [3, 4, 5]);
  return permGet(ep, EDGES_6, POS8);
}
