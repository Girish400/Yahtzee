import test from "node:test";
import assert from "node:assert/strict";
import { move, lobby, player, offers, totals } from "./game.js";

const same = (n) => Array(5).fill(n);
const solo = () => move(lobby(player("A", "a")), "a", { type: "start" });
test("all 7776 ordered rolls, all thirteen boxes", () => {
  const p = player("A");
  for (let i = 0; i < 7776; i++) {
    const d = Array.from(
      { length: 5 },
      (_, j) => 1 + (Math.floor(i / 6 ** j) % 6),
    );
    const sum = d.reduce((s, x) => s + x);
    const groups = Array.from(
      new Set(d),
      (v) => d.filter((x) => x === v).length,
    )
      .sort()
      .join("");
    const runs = (n) =>
      Array.from({ length: 7 - n }, (_, j) =>
        Array.from({ length: n }, (_, k) => j + k + 1).every((v) =>
          d.includes(v),
        ),
      ).some(Boolean);
    const expected = [1, 2, 3, 4, 5, 6].map(
      (v) => d.filter((x) => x === v).length * v,
    );
    expected.push(
      /[345]/.test(groups) ? sum : 0,
      /[45]/.test(groups) ? sum : 0,
      groups === "23" ? 25 : 0,
      runs(4) ? 30 : 0,
      runs(5) ? 40 : 0,
      groups === "5" ? 50 : 0,
      sum,
    );
    assert.deepEqual(offers(p, d).points, expected);
  }
});
test("Joker priority after zero or fifty, including last upper scratch", () => {
  for (const score of [0, 50]) {
    let g = solo();
    const p = g.players[0];
    p.card[11] = score;
    g = move(g, "a", { type: "roll" }, () => same(4));
    assert.throws(() => move(g, "a", { type: "score", index: 10 }));
    g = move(g, "a", { type: "score", index: 3 });
    assert.equal(g.players[0].card[3], 20);
    g = move(g, "a", { type: "roll" }, () => same(4));
    assert.throws(() => move(g, "a", { type: "score", index: 0 }));
    assert.deepEqual(offers(g.players[0], g.dice).points.slice(6), [
      20,
      20,
      25,
      30,
      40,
      null,
      20,
    ]);
    g = move(g, "a", { type: "score", index: 10 });
    assert.equal(g.players[0].extra, score * 4);
    g.players[0].card.fill(0, 6);
    assert.deepEqual(offers(g.players[0], same(4)).points.slice(0, 6), [
      0,
      0,
      0,
      null,
      0,
      0,
    ]);
  }
});
test("upper threshold and totals", () => {
  const p = player("A");
  p.card.splice(0, 6, 2, 6, 9, 12, 15, 18);
  assert.equal(totals(p).total, 62);
  p.card[0] = 3;
  p.extra = 100;
  p.card[11] = 50;
  assert.equal(totals(p).total, 248);
});
test("opening ties reroll only the leaders, host controls start", () => {
  let g = lobby(player("A", "a"));
  for (const id of ["b", "c"]) g = move(g, id, { type: "join", name: id });
  assert.throws(() => move(g, "b", { type: "start" }));
  const rolls = [6, 2, 6, 3, 5];
  g = move(g, "a", { type: "start" }, () => same(rolls.shift()));
  assert.equal(g.active, 2);
  assert.deepEqual(g.draw[1], [
    { i: 0, value: 15 },
    { i: 2, value: 25 },
  ]);
});
test("hold, release, roll limit and single-use boxes", () => {
  let g = solo();
  const act = (type, index) => {
    g = move(g, "a", { type, index }, () => same(g.rolls + 1));
  };
  assert.throws(() => act("score", 1));
  assert.throws(() => act("hold", 2));
  act("roll");
  act("hold", 0);
  act("roll");
  assert.deepEqual(g.dice, [1, 2, 2, 2, 2]);
  act("hold", 0);
  act("roll");
  assert.deepEqual(g.dice, same(3));
  assert.throws(() => act("roll"));
  assert.throws(() => act("hold", 4));
  act("score", 0);
  act("roll");
  assert.throws(() => act("score", 0));
});
for (let n = 1; n <= 6; n++)
  test("complete match and replay, seats " + n, () => {
    let g = lobby(player("Host", "0"));
    for (let i = 1; i < n; i++)
      g = move(g, String(i), { type: "join", name: String(i) });
    if (n === 6) assert.throws(() => move(g, "7", { type: "join", name: "7" }));
    g = move(g, "0", { type: "start" });
    const start = g.active;
    assert.throws(() => move(g, "new", { type: "join", name: "new" }));
    for (let i = 0; i < n * 13; i++) {
      assert.equal(g.phase, "play");
      assert.equal(g.active, (start + i) % n);
      assert.equal(g.rolls, 0);
      assert.throws(() => move(g, "other", { type: "roll" }));
      const id = g.players[g.active].id;
      g = move(g, id, { type: "roll" }, () => [1, 2, 3, 4, 5]);
      g = move(g, id, { type: "score", index: Math.floor(i / n) });
    }
    assert.equal(g.phase, "done");
    assert(
      g.players.every((p) => !p.card.includes(-1) && totals(p).total === 100),
    );
    assert.throws(() => move(g, String(start), { type: "roll" }));
    g = move(g, "0", { type: "start" });
    assert(g.players.every((p) => totals(p).total === 0));
  });
