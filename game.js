export const labels = [
  "Aces",
  "Twos",
  "Threes",
  "Fours",
  "Fives",
  "Sixes",
  "Three of a kind",
  "Four of a kind",
  "Full house",
  "Small straight",
  "Large straight",
  "Yahtzee",
  "Chance",
];
const sum = (a) => a.reduce((n, x) => n + x, 0);
const five = () =>
  Array.from({ length: 5 }, () => 1 + Math.floor(Math.random() * 6));
const check = (ok) => {
  if (!ok) throw Error("That move is unavailable. Check the current turn.");
};
export function totals(p) {
  const upper = sum(p.card.slice(0, 6).filter((x) => x >= 0));
  const lower = sum(p.card.slice(6).filter((x) => x >= 0));
  const bonus = upper >= 63 ? 35 : 0;
  return { upper, lower, bonus, total: upper + bonus + lower + p.extra };
}

// -1 denotes an unused box. A null offer means the move is illegal.
export function offers(p, dice) {
  const counts = Array(6).fill(0);
  for (const d of dice) counts[d - 1]++;
  const max = Math.max(...counts),
    face = dice[0] - 1,
    all = sum(dice);
  const joker = max === 5 && p.card[11] >= 0;
  const run = counts.map((n) => (n ? "1" : "0")).join("");
  const points = [
    ...counts.map((n, i) => n * (i + 1)),
    max >= 3 ? all : 0,
    max >= 4 ? all : 0,
    joker || (max === 3 && counts.includes(2)) ? 25 : 0,
    joker || run.includes("1111") ? 30 : 0,
    joker || run.includes("11111") ? 40 : 0,
    max === 5 ? 50 : 0,
    all,
  ];
  const force = joker && p.card[face] < 0;
  const lower = joker && !force && p.card.slice(6).includes(-1);
  return {
    joker,
    force,
    lower,
    extra: joker && p.card[11] === 50 ? 100 : 0,
    points: points.map((n, i) =>
      p.card[i] >= 0 || (force && i !== face) || (lower && i < 6) ? null : n,
    ),
  };
}
export function player(name, id = crypto.randomUUID()) {
  name = name.trim();
  if (!name || name.length > 20) throw Error("Use a name of 1–20 characters.");
  return { name, id, card: Array(13).fill(-1), extra: 0 };
}
export function lobby(host) {
  return { phase: "lobby", players: [host], rev: 0 };
}
function reset(g) {
  g.rolls = 0;
  g.dice = Array(5).fill(0);
  g.held = Array(5).fill(false);
}
export function move(state, actor, action, random = five) {
  const g = structuredClone(state),
    { type, index } = action;
  const host = g.players[0].id === actor;
  g.rev++;
  if (type === "join") {
    if (g.phase !== "lobby") throw Error("This game has already started.");
    if (g.players.length >= 6)
      throw Error("Room full. Up to six players can join.");
    if (
      g.players.some(
        (p) =>
          p.name.toLowerCase() === action.name.trim().toLowerCase() ||
          p.id === actor,
      )
    )
      throw Error("Choose a different name for each player.");
    g.players.push(player(action.name, actor));
    return g;
  }
  if (type === "start") {
    check(host && ["lobby", "done"].includes(g.phase));
    g.players = g.players.map((p) => player(p.name, p.id));
    let contenders = g.players.map((_, i) => i);
    g.draw = [];
    while (contenders.length > 1) {
      const round = contenders.map((i) => ({ i, value: sum(random()) }));
      g.draw.push(round);
      const best = Math.max(...round.map((r) => r.value));
      contenders = round.filter((r) => r.value === best).map((r) => r.i);
    }
    g.active = contenders[0];
    g.turn = 0;
    g.startedAt = Date.now();
    delete g.endedAt;
    delete g.last;
    g.phase = "play";
    reset(g);
    return g;
  }
  const p = g.players[g.active];
  check(g.phase === "play" && p.id === actor);
  if (type === "roll") {
    check(g.rolls < 3 && !g.held.every(Boolean));
    const next = random();
    g.dice = g.dice.map((v, i) => (g.held[i] ? v : next[i]));
    g.rolls++;
  } else if (type === "hold") {
    check(
      g.rolls > 0 &&
        g.rolls < 3 &&
        Number.isInteger(index) &&
        index >= 0 &&
        index < 5,
    );
    g.held[index] = !g.held[index];
  } else {
    check(type === "score" && g.rolls > 0 && Number.isInteger(index));
    const { points, extra } = offers(p, g.dice);
    check(points[index] != null);
    p.card[index] = points[index];
    p.extra += extra;
    g.last = { name: p.name, index, points: points[index], extra };
    g.turn++;
    g.active = (g.active + 1) % g.players.length;
    reset(g);
    if (g.turn === 13 * g.players.length) {
      g.phase = "done";
      g.endedAt = Date.now();
    }
  }
  return g;
}
