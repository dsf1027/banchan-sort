// Sort-puzzle rules for the side-dish containers. Pure logic, no DOM (unit-tested in node).
//
// A board is an array of containers; a container is an array of dish ids, bottom first.
// Every container holds at most CAP portions. Pouring moves the top run of one dish from one
// container onto an empty container or onto the same dish, as much as fits.

export const CAP = 4;

export const DISHES = [
  { id: "kimchi", name: "김치", emoji: "🌶️", color: "#d8432c" },
  { id: "egg", name: "계란말이", emoji: "🥚", color: "#f3c431" },
  { id: "spinach", name: "시금치", emoji: "🥬", color: "#2f7d32" },
  { id: "anchovy", name: "멸치볶음", emoji: "🐟", color: "#b8b3a6" },
  { id: "peanut", name: "땅콩조림", emoji: "🥜", color: "#5a3a22" },
  { id: "carrot", name: "당근볶음", emoji: "🥕", color: "#f07f2a" },
  { id: "beef", name: "장조림", emoji: "🥩", color: "#8c4f3a" },
  { id: "cucumber", name: "오이무침", emoji: "🥒", color: "#9ccc65" },
];
export const dishById = Object.fromEntries(DISHES.map((d) => [d.id, d]));

export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const top = (c) => c[c.length - 1];

// Length of the run of identical dishes on top of a container.
export function topRun(c) {
  let n = 0;
  for (let i = c.length - 1; i >= 0 && c[i] === top(c); i--) n++;
  return n;
}

// How many portions a pour from board[a] to board[b] would move (0 = not allowed).
export function pourAmount(board, a, b) {
  if (a === b) return 0;
  const src = board[a], dst = board[b];
  if (!src || !dst || !src.length || dst.length >= CAP) return 0;
  if (dst.length && top(dst) !== top(src)) return 0;
  return Math.min(topRun(src), CAP - dst.length);
}

// Returns a new board after the pour, or null when the pour is not allowed.
export function pour(board, a, b) {
  const n = pourAmount(board, a, b);
  if (!n) return null;
  const next = board.map((c) => c.slice());
  for (let i = 0; i < n; i++) next[b].push(next[a].pop());
  return next;
}

export const isDone = (c) => c.length === CAP && topRun(c) === CAP;
export const isSolved = (board) => board.every((c) => c.length === 0 || isDone(c));

const key = (board) => board.map((c) => c.join(",")).sort().join("|");

// Moves worth trying, best first. Skips moves that can never help (pouring a container that is
// already one dish into an empty one).
function moves(board) {
  const out = [];
  for (let a = 0; a < board.length; a++) {
    const src = board[a];
    if (!src.length || isDone(src)) continue;
    const uniform = topRun(src) === src.length;
    let emptyTried = false;
    for (let b = 0; b < board.length; b++) {
      const n = pourAmount(board, a, b);
      if (!n) continue;
      if (!board[b].length) {
        if (uniform || emptyTried) continue; // all empty containers are alike
        emptyTried = true;
      }
      // prefer pours that move the whole run and land on the same dish
      const score = (board[b].length ? 4 : 0) + (n === topRun(src) ? 2 : 0) + (board[b].length + n === CAP ? 1 : 0);
      out.push({ a, b, score });
    }
  }
  return out.sort((x, y) => y.score - x.score);
}

// Depth-first search for a solution. Returns an array of [from, to] moves, [] when already
// solved, or null when there is none (or the search budget ran out: `limit` boards).
export function solve(board, limit = 60000) {
  if (isSolved(board)) return [];
  const seen = new Set([key(board)]);
  const path = [];
  let budget = limit;
  const dfs = (b) => {
    for (const m of moves(b)) {
      if (--budget < 0) return false;
      const next = pour(b, m.a, m.b);
      const k = key(next);
      if (seen.has(k)) continue;
      seen.add(k);
      path.push([m.a, m.b]);
      if (isSolved(next) || dfs(next)) return true;
      path.pop();
    }
    return false;
  };
  return dfs(board) ? path : null;
}

// Level settings: more dishes as you go, never more than all 8, always two empty containers.
export function levelSpec(level) {
  const kinds = Math.min(DISHES.length, 3 + Math.floor((level - 1) / 2));
  return { kinds, empties: 2 };
}

// A shuffled, solvable board for a level; the same level always gives the same board.
export function makeLevel(level) {
  const { kinds, empties } = levelSpec(level);
  const rnd = mulberry32(level * 7919 + 17);
  for (let attempt = 0; attempt < 200; attempt++) {
    const ids = DISHES.slice(0, kinds).map((d) => d.id);
    const pool = [];
    for (const id of ids) for (let i = 0; i < CAP; i++) pool.push(id);
    for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
    const board = [];
    for (let i = 0; i < kinds; i++) board.push(pool.slice(i * CAP, i * CAP + CAP));
    for (let i = 0; i < empties; i++) board.push([]);
    if (board.some((c) => c.length && topRun(c) >= 3)) continue; // too easy: nearly sorted already
    const sol = solve(board);
    if (sol && sol.length >= kinds) return { board, par: sol.length };
  }
  throw new Error("could not make level " + level);
}

// Stars for finishing in `moves` when the reference solution took `par` moves.
export function stars(moveCount, par) {
  if (moveCount <= par) return 3;
  if (moveCount <= Math.ceil(par * 1.5)) return 2;
  return 1;
}
