// Unit tests: node tests/run.js
import assert from "node:assert/strict";
import { CAP, DISHES, pour, pourAmount, topRun, isSolved, isDone, solve, makeLevel, levelSpec, stars } from "../puzzle.js";

let n = 0;
const test = (name, fn) => { fn(); n++; console.log("ok  ", name); };

test("topRun counts the same dish on top", () => {
  assert.equal(topRun(["a", "b", "b"]), 2);
  assert.equal(topRun(["a"]), 1);
  assert.equal(topRun([]), 0);
});

test("pour rules: onto empty or the same dish, as much as fits", () => {
  const b = [["a", "b", "b"], [], ["c", "b", "b"], ["b"], ["a", "a", "a", "a"]];
  assert.equal(pourAmount(b, 0, 1), 2, "whole run onto empty");
  assert.equal(pourAmount(b, 0, 2), 1, "only 1 fits on c,b,b");
  assert.equal(pourAmount(b, 0, 3), 2, "onto the same dish");
  assert.equal(pourAmount(b, 0, 4), 0, "full container");
  assert.equal(pourAmount(b, 1, 0), 0, "nothing to pour from empty");
  assert.equal(pourAmount(b, 0, 0), 0, "not onto itself");
  assert.equal(pourAmount([["a"], ["b"]], 0, 1), 0, "different dish");
  const after = pour(b, 0, 2);
  assert.deepEqual(after[0], ["a", "b"]);
  assert.deepEqual(after[2], ["c", "b", "b", "b"]);
  assert.deepEqual(b[0], ["a", "b", "b"], "the original board is not changed");
  assert.equal(pour(b, 0, 4), null);
});

test("solved means every container is empty or one dish, full", () => {
  assert.ok(isSolved([["a", "a", "a", "a"], [], ["b", "b", "b", "b"]]));
  assert.ok(!isSolved([["a", "a", "a"], ["a"]]));
  assert.ok(isDone(["x", "x", "x", "x"]) && !isDone(["x", "x", "x"]));
});

test("the solver finds a valid solution and replaying it solves the board", () => {
  const board = [["a", "b", "a", "b"], ["b", "a", "b", "a"], [], []];
  const sol = solve(board);
  assert.ok(sol && sol.length > 0);
  let b = board;
  for (const [x, y] of sol) { b = pour(b, x, y); assert.ok(b, "every move is legal"); }
  assert.ok(isSolved(b));
});

test("the solver reports an impossible board", () => {
  assert.equal(solve([["a", "b", "a", "b"], ["b", "a", "b", "a"]]), null);
  assert.deepEqual(solve([["a", "a", "a", "a"], []]), []);
});

test("levels: deterministic, solvable, right number of dishes and portions", () => {
  for (let lv = 1; lv <= 24; lv++) {
    const { kinds, empties } = levelSpec(lv);
    const a = makeLevel(lv), b = makeLevel(lv);
    assert.deepEqual(a.board, b.board, "same level, same board");
    assert.equal(a.board.length, kinds + empties);
    const counts = {};
    for (const c of a.board) { assert.ok(c.length <= CAP); for (const d of c) counts[d] = (counts[d] || 0) + 1; }
    assert.equal(Object.keys(counts).length, kinds);
    assert.ok(Object.values(counts).every((v) => v === CAP), "each dish has exactly CAP portions");
    assert.ok(!isSolved(a.board), "not already solved");
    let s = a.board;
    for (const [x, y] of solve(a.board)) s = pour(s, x, y);
    assert.ok(isSolved(s), `level ${lv} is solvable`);
  }
  assert.notDeepEqual(makeLevel(1).board, makeLevel(2).board);
  assert.equal(levelSpec(1).kinds, 3);
  assert.equal(levelSpec(100).kinds, DISHES.length);
});

test("stars by moves vs the reference solution", () => {
  assert.equal(stars(10, 10), 3);
  assert.equal(stars(15, 10), 2);
  assert.equal(stars(16, 10), 1);
});

test("level generation is fast enough for a phone (loose bound)", () => {
  const t = Date.now();
  for (let lv = 30; lv < 40; lv++) makeLevel(lv);
  const ms = Date.now() - t;
  console.log(`      10 hard levels: ${ms} ms`);
  assert.ok(ms < 8000);
});

console.log(`all ${n} tests passed`);
