// My cubie model for the 3x3x3 cube, written from scratch for this entry.
// Faces are U, R, F, D, L, B (index 0..5). A move is face*3 + power where
// power 0 = quarter turn clockwise, 1 = half turn, 2 = counter-clockwise
// quarter turn, all as seen looking at the face from outside. One move = one
// in the half-turn metric.
//
// Cubie numbering (the standard Kociemba layout):
//   corners: 0 URF, 1 UFL, 2 ULB, 3 UBR, 4 DFR, 5 DLF, 6 DBL, 7 DRB
//   edges:   0 UR, 1 UF, 2 UL, 3 UB, 4 DR, 5 DF, 6 DL, 7 DB, 8 FR, 9 FL, 10 BL, 11 BR
// cp[i] = which corner cubie sits at corner position i; co[i] its twist (0..2).
// ep[i] = which edge cubie sits at edge position i; eo[i] its flip (0..1).

export const FACES = 'URFDLB';

// The six quarter turns, as cubie permutations and orientation changes.
// Each entry says, for every position `to`, which cubie comes from `from`
// (cp[to] = old cp[from]) and how its orientation changes (co[to] =
// (old co[from] + delta) mod 3, likewise edges mod 2).
const QUARTER = [
  // U
  { cp: [3, 0, 1, 2, 4, 5, 6, 7], co: [0, 0, 0, 0, 0, 0, 0, 0],
    ep: [3, 0, 1, 2, 4, 5, 6, 7, 8, 9, 10, 11], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  // R
  { cp: [4, 1, 2, 0, 7, 5, 6, 3], co: [2, 0, 0, 1, 1, 0, 0, 2],
    ep: [8, 1, 2, 3, 11, 5, 6, 7, 4, 9, 10, 0], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  // F
  { cp: [1, 5, 2, 3, 0, 4, 6, 7], co: [1, 2, 0, 0, 2, 1, 0, 0],
    ep: [0, 9, 2, 3, 4, 8, 6, 7, 1, 5, 10, 11], eo: [0, 1, 0, 0, 0, 1, 0, 0, 1, 1, 0, 0] },
  // D
  { cp: [0, 1, 2, 3, 5, 6, 7, 4], co: [0, 0, 0, 0, 0, 0, 0, 0],
    ep: [0, 1, 2, 3, 5, 6, 7, 4, 8, 9, 10, 11], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  // L
  { cp: [0, 2, 6, 3, 4, 1, 5, 7], co: [0, 1, 2, 0, 0, 2, 1, 0],
    ep: [0, 1, 10, 3, 4, 5, 9, 7, 8, 2, 6, 11], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  // B
  { cp: [0, 1, 3, 7, 4, 5, 2, 6], co: [0, 0, 1, 2, 0, 0, 2, 1],
    ep: [0, 1, 2, 11, 4, 5, 6, 10, 8, 9, 3, 7], eo: [0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 1, 1] },
];

const faceIdx = (face, n) => 9 * FACES.indexOf(face) + n - 1;
// The three facelets of each corner position, in the order U/D facelet first.
const CORNER_FACELET = [
  [faceIdx('U', 9), faceIdx('R', 1), faceIdx('F', 3)],
  [faceIdx('U', 7), faceIdx('F', 1), faceIdx('L', 3)],
  [faceIdx('U', 1), faceIdx('L', 1), faceIdx('B', 3)],
  [faceIdx('U', 3), faceIdx('B', 1), faceIdx('R', 3)],
  [faceIdx('D', 3), faceIdx('F', 9), faceIdx('R', 7)],
  [faceIdx('D', 1), faceIdx('L', 9), faceIdx('F', 7)],
  [faceIdx('D', 7), faceIdx('B', 9), faceIdx('L', 7)],
  [faceIdx('D', 9), faceIdx('R', 9), faceIdx('B', 7)],
];
// The two facelets of each edge position.
const EDGE_FACELET = [
  [faceIdx('U', 6), faceIdx('R', 2)],
  [faceIdx('U', 8), faceIdx('F', 2)],
  [faceIdx('U', 4), faceIdx('L', 2)],
  [faceIdx('U', 2), faceIdx('B', 2)],
  [faceIdx('D', 6), faceIdx('R', 8)],
  [faceIdx('D', 2), faceIdx('F', 8)],
  [faceIdx('D', 4), faceIdx('L', 8)],
  [faceIdx('D', 8), faceIdx('B', 8)],
  [faceIdx('F', 6), faceIdx('R', 4)],
  [faceIdx('F', 4), faceIdx('L', 6)],
  [faceIdx('B', 6), faceIdx('L', 4)],
  [faceIdx('B', 4), faceIdx('R', 6)],
];
const CORNER_COLOR = ['URF', 'UFL', 'ULB', 'UBR', 'DFR', 'DLF', 'DBL', 'DRB'];
const EDGE_COLOR = ['UR', 'UF', 'UL', 'UB', 'DR', 'DF', 'DL', 'DB', 'FR', 'FL', 'BL', 'BR'];

export class Cube {
  constructor(cp, co, ep, eo) {
    this.cp = cp || [0, 1, 2, 3, 4, 5, 6, 7];
    this.co = co || [0, 0, 0, 0, 0, 0, 0, 0];
    this.ep = ep || [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
    this.eo = eo || [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
  }

  clone() {
    return new Cube(this.cp.slice(), this.co.slice(), this.ep.slice(), this.eo.slice());
  }

  // Apply one quarter turn of `face` (0..5) to this cube, in place.
  quarter(face) {
    const q = QUARTER[face];
    const cp = new Array(8);
    const co = new Array(8);
    for (let to = 0; to < 8; to++) {
      const from = q.cp[to];
      cp[to] = this.cp[from];
      co[to] = (this.co[from] + q.co[to]) % 3;
    }
    const ep = new Array(12);
    const eo = new Array(12);
    for (let to = 0; to < 12; to++) {
      const from = q.ep[to];
      ep[to] = this.ep[from];
      eo[to] = (this.eo[from] + q.eo[to]) % 2;
    }
    this.cp = cp; this.co = co; this.ep = ep; this.eo = eo;
    return this;
  }

  // Apply move number m (face*3 + power) to this cube, in place.
  turn(m) {
    const face = (m / 3) | 0;
    const times = (m % 3) + 1;
    for (let k = 0; k < times; k++) this.quarter(face);
    return this;
  }

  // Apply a list of move numbers, in place.
  apply(moves) {
    for (const m of moves) this.turn(m);
    return this;
  }

  isSolved() {
    for (let i = 0; i < 8; i++) if (this.cp[i] !== i || this.co[i] !== 0) return false;
    for (let i = 0; i < 12; i++) if (this.ep[i] !== i || this.eo[i] !== 0) return false;
    return true;
  }

  // The 54-letter facelet string (faces U, R, F, D, L, B, nine each).
  toFacelets() {
    const out = new Array(54);
    for (let i = 0; i < 6; i++) out[9 * i + 4] = FACES[i];
    for (let i = 0; i < 8; i++) {
      for (let n = 0; n < 3; n++) {
        out[CORNER_FACELET[i][(n + this.co[i]) % 3]] = CORNER_COLOR[this.cp[i]][n];
      }
    }
    for (let i = 0; i < 12; i++) {
      for (let n = 0; n < 2; n++) {
        out[EDGE_FACELET[i][(n + this.eo[i]) % 2]] = EDGE_COLOR[this.ep[i]][n];
      }
    }
    return out.join('');
  }

  // The cube a facelet string names, or null when it names no reachable cube.
  static fromFacelets(s) {
    if (typeof s !== 'string' || !/^[URFDLB]{54}$/.test(s)) return null;
    for (let i = 0; i < 6; i++) if (s[9 * i + 4] !== FACES[i]) return null;
    const c = new Cube();
    const seenC = new Set();
    for (let i = 0; i < 8; i++) {
      let ori = 0;
      while (ori < 3 && s[CORNER_FACELET[i][ori]] !== 'U' && s[CORNER_FACELET[i][ori]] !== 'D') ori++;
      if (ori === 3) return null;
      const col1 = s[CORNER_FACELET[i][(ori + 1) % 3]];
      const col2 = s[CORNER_FACELET[i][(ori + 2) % 3]];
      const j = CORNER_COLOR.findIndex(
        (cc) => cc[0] === s[CORNER_FACELET[i][ori]] && cc[1] === col1 && cc[2] === col2);
      if (j < 0 || seenC.has(j)) return null;
      seenC.add(j);
      c.cp[i] = j;
      c.co[i] = ori;
    }
    const seenE = new Set();
    for (let i = 0; i < 12; i++) {
      const a = s[EDGE_FACELET[i][0]];
      const b = s[EDGE_FACELET[i][1]];
      let j = EDGE_COLOR.findIndex((ec) => ec[0] === a && ec[1] === b);
      let o = 0;
      if (j < 0) {
        j = EDGE_COLOR.findIndex((ec) => ec[0] === b && ec[1] === a);
        o = 1;
      }
      if (j < 0 || seenE.has(j)) return null;
      seenE.add(j);
      c.ep[i] = j;
      c.eo[i] = o;
    }
    if (c.toFacelets() !== s) return null;
    return c;
  }
}

export const moveName = (m) => FACES[(m / 3) | 0] + ['', '2', "'"][m % 3];

export function parseMoves(text) {
  const out = [];
  for (const tok of text.split(/\s+/)) {
    if (tok === '') continue;
    const m = /^([URFDLB])([2']?)$/.exec(tok);
    if (m === null) return null;
    out.push(FACES.indexOf(m[1]) * 3 + (m[2] === '' ? 0 : m[2] === '2' ? 1 : 2));
  }
  return out;
}

// ---------------------------------------------------------------------------
// Whole-cube rotations, for solving the same cube from a different axis.
// A rotation is a 3D rotation of the cube in space. Re-expressing the cube
// under a rotation means: each facelet moves to a new position AND its colour
// letter is renamed by the face map, so the centres land back home and the
// string stays a valid facelet string.
//
// A facelet is identified by (face, row, col). Its 3D position and its face
// normal rotate together; the new face is the one with the rotated normal.

const NORMAL = { U: [0, 1, 0], R: [1, 0, 0], F: [0, 0, 1], D: [0, -1, 0], L: [-1, 0, 0], B: [0, 0, -1] };

function faceletPos(face, r, c) {
  switch (face) {
    case 'U': return [c - 1, 1, r - 1];
    case 'R': return [1, 1 - r, 1 - c];
    case 'F': return [c - 1, 1 - r, 1];
    case 'D': return [c - 1, -1, 1 - r];
    case 'L': return [-1, 1 - r, c - 1];
    case 'B': return [1 - c, 1 - r, -1];
  }
}

function faceletRC(face, x, y, z) {
  switch (face) {
    case 'U': return [z + 1, x + 1];
    case 'D': return [1 - z, x + 1];
    case 'F': return [1 - y, x + 1];
    case 'B': return [1 - y, 1 - x];
    case 'R': return [1 - y, 1 - z];
    case 'L': return [1 - y, z + 1];
  }
}

function faceOfNormal(n) {
  return Object.keys(NORMAL).find((k) => NORMAL[k].join() === n.join());
}

// rotX: a quarter turn of the whole cube about the R-L axis, U -> F -> D -> B.
// rotY: a quarter turn about the U-D axis, F -> L -> B -> R.
export const ROT_X = ([x, y, z]) => [x, -z, y];
export const ROT_Y = ([x, y, z]) => [-z, y, x];
export const ROT_ID = (p) => p;
export function composeRot(a, b) { return (p) => b(a(p)); }

// All 24 orientations of the cube, as rotation functions: start from the
// identity and close under quarter turns about the X and Y axes, keeping one
// representative per face map (the face map identifies an orientation).
export function allRotations() {
  const seen = new Map();
  const out = [];
  const queue = [ROT_ID];
  while (queue.length > 0) {
    const rot = queue.shift();
    const key = FACES.split('').map((f) => faceMapOf(rot)[f]).join('');
    if (seen.has(key)) continue;
    seen.set(key, true);
    out.push(rot);
    queue.push(composeRot(rot, ROT_X), composeRot(rot, ROT_Y));
  }
  return out;
}

// The face map of a rotation: which face each face's stickers end up on.
export function faceMapOf(rot) {
  const m = {};
  for (const f of FACES) m[f] = faceOfNormal(rot(NORMAL[f]));
  return m;
}

// Re-express a facelet string under a rotation (position perm + letter rename).
export function rotateFacelets(str, rot) {
  const phi = faceMapOf(rot);
  const out = new Array(54);
  for (let f = 0; f < 6; f++) {
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 3; c++) {
        const oldIdx = f * 9 + r * 3 + c;
        const p2 = rot(faceletPos(FACES[f], r, c));
        const f2 = faceOfNormal(rot(NORMAL[FACES[f]]));
        const [r2, c2] = faceletRC(f2, p2[0], p2[1], p2[2]);
        out[FACES.indexOf(f2) * 9 + r2 * 3 + c2] = phi[str[oldIdx]];
      }
    }
  }
  return out.join('');
}

// Map a solution of the rotated cube back to the original cube: a move on
// face g of the rotated cube is a move on face phi^-1(g) of the original.
export function mapMovesBack(moves, phi) {
  const inv = {};
  for (const k of Object.keys(phi)) inv[phi[k]] = k;
  return moves.map((n) => FACES.indexOf(inv[FACES[(n / 3) | 0]]) * 3 + (n % 3));
}
