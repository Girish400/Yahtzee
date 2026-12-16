const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const url = process.env.SITE || "https://girish400.github.io/Yahtzee/";
const widths = [1440, 1280, 820, 430, 390, 360];
const names = widths.map((_, i) => "Check" + (i + 1));
const browsers = [],
  errors = [],
  log = [];
let code,
  pages,
  order,
  turn = 0,
  stage,
  results;
const cards = names.map(() => Array(13).fill(null)),
  extra = names.map(() => 0);
const sum = (a) => a.reduce((s, n) => s + (n || 0), 0);
const total = (i) =>
  sum(cards[i]) + extra[i] + (sum(cards[i].slice(0, 6)) >= 63 ? 35 : 0);
const all = (fn) => Promise.all(pages.map(fn));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function read() {
  const $ = (s) => document.querySelector(s),
    list = (s) => Array.from(document.querySelectorAll(s));
  if (!$(".felt") || $("main").inert) return null;
  return {
    heading: $(".felt h2").textContent,
    round: $(".felt small").textContent.replace(/\s+/g, " "),
    dice: list("[data-die]").map(
      (b) => b.querySelectorAll(":scope > .die i").length,
    ),
    held: list("[data-die]").map(
      (b) => b.getAttribute("aria-pressed") === "true",
    ),
    tabs: list(".sheet tr:first-child [data-col]").map((b) =>
      b.textContent.replace(" (you)", ""),
    ),
    selected: $(".sheet tr:first-child .current")?.textContent.replace(
      " (you)",
      "",
    ),
    history: $(".history").textContent,
    card: list(".sheet tr:first-child [data-col]").map((_, seat) =>
      list("[data-category]").map((e) => {
        const b = e.querySelector('[data-col="' + seat + '"] b');
        return b ? +b.textContent : null;
      }),
    ),
    meta: $(".meta").innerText,
    preview: list("[data-score]").map((b) => [
      +b.dataset.score,
      +b.textContent,
    ]),
    total: list(".sheet tr:last-child [data-col]").map((b) => +b.textContent),
    ranking: list(".felt .row").map((b) => [
      b.firstChild.textContent.trim(),
      +b.querySelector("strong").textContent,
    ]),
    controls: [
      !!$("#roll:enabled"),
      list("[data-die]:enabled").length,
      list("[data-score]:enabled").length,
    ],
  };
}
function checkScores(d, i, preview) {
  const counts = [1, 2, 3, 4, 5, 6].map((x) => d.filter((v) => v === x).length);
  const max = Math.max(...counts),
    run = [...new Set(d)].sort().join("");
  const joker = max === 5 && cards[i][11] != null;
  const values = [
    ...counts.map((n, j) => n * (j + 1)),
    max >= 3 ? sum(d) : 0,
    max >= 4 ? sum(d) : 0,
    joker || (max === 3 && counts.includes(2)) ? 25 : 0,
    joker || /1234|2345|3456/.test(run) ? 30 : 0,
    joker || /12345|23456/.test(run) ? 40 : 0,
    max === 5 ? 50 : 0,
    sum(d),
  ];
  const expected = [];
  values.forEach((v, j) => {
    if (cards[i][j] != null) return;
    if (
      joker &&
      (cards[i][d[0] - 1] == null
        ? j !== d[0] - 1
        : j < 6 && cards[i].slice(6).includes(null))
    )
      return;
    expected.push([j, v]);
  });
  assert.deepEqual(preview, expected);
}
async function sync(i, roll, held) {
  stage = [turn + 1, i, roll, held.join("")];
  const start = Date.now();
  const heading = names[i] + "’s turn",
    round =
      "Round " + (1 + Math.floor(turn / 6)) + " / 13 · Roll " + roll + " / 3";
  const states = await all(async (p, j) => {
    let s;
    do {
      s = await p.evaluate(read);
      if (
        s &&
        s.heading === heading &&
        s.round === round &&
        s.held.join("") === held.join("")
      )
        return s;
      await sleep(30);
    } while (Date.now() - start < 15000);
    throw Error("Timeout seat " + j + " " + JSON.stringify(s));
  });
  const base = states[i];
  assert.equal(base.dice.length, 5);
  assert(base.dice.every((x) => (roll ? x >= 1 && x <= 6 : x === 0)));
  assert.deepEqual(
    base.tabs,
    order.map((j) => names[j]),
  );
  assert.equal(base.selected, names[i]);
  assert.deepEqual(
    base.card,
    order.map((j) => cards[j]),
  );
  assert.deepEqual(base.total, order.map(total));
  if (roll) checkScores(base.dice, i, base.preview);
  else assert.deepEqual(base.preview, []);
  states.forEach((s, j) => {
    assert.deepEqual(
      s.controls,
      j === i
        ? [roll < 3, roll === 1 || roll === 2 ? 5 : 0, s.preview.length]
        : [false, 0, 0],
    );
    assert.deepEqual({ ...s, controls: null }, { ...base, controls: null });
  });
  log.push({
    turn: turn + 1,
    roll,
    player: names[i],
    dice: base.dice,
    held: [...held],
    totals: names.map((_, k) => total(k)),
    views: 6,
    waitMs: Date.now() - start,
  });
  return base;
}
async function run() {
  pages = await Promise.all(
    widths.map(async (width, i) => {
      const browser = await chromium.launch({ channel: "chrome" });
      browsers.push(browser);
      const p = await browser.newPage({
        viewport: { width, height: 900 },
        isMobile: i >= 3,
        hasTouch: i >= 3,
      });
      p.on("pageerror", (e) => errors.push(e.message));
      p.setDefaultTimeout(20000);
      return p;
    }),
  );
  const host = pages[0];
  await host.goto(url);
  await host.click('[data-mode="Host online"]');
  await host.fill("#name", names[0]);
  await host.click(".wide");
  await host.waitForSelector("#start");
  code = new URL(host.url()).searchParams.get("join");
  await all(async (p, i) => {
    if (i) {
      await p.goto(host.url());
      await p.fill("#name", names[i]);
      await p.click(".wide");
    }
    await p.getByText("Players · 6/6").waitFor();
  });
  order = (await host.locator(".waiting p").allTextContents()).map((s) =>
    names.findIndex((n) => s.startsWith(n)),
  );
  assert.deepEqual([...order].sort(), [0, 1, 2, 3, 4, 5]);
  await host.click("#start");
  const first = await host.locator(".felt h2").textContent();
  const offset = order.findIndex((j) => first.startsWith(names[j]));
  assert(offset >= 0);
  console.log("All six joined", order, first);
  for (; turn < 78; turn++) {
    const i = order[(offset + turn) % 6],
      p = pages[i],
      held = Array(5).fill(false);
    await sync(i, 0, held);
    await p.click("#roll");
    const one = await sync(i, 1, held);
    if (turn === 0 && process.env.PREVIEW) {
      await sleep(750);
      await host.screenshot({ path: "../desktop.png", fullPage: true });
    }
    const k = turn % 5;
    await p.click('[data-die="' + k + '"]');
    held[k] = true;
    await sync(i, 1, held);
    await p.click("#roll");
    const two = await sync(i, 2, held);
    assert.equal(two.dice[k], one.dice[k]);
    if (turn % 6 === 0) {
      await p.click('[data-die="' + k + '"]');
      held[k] = false;
      await sync(i, 2, held);
    }
    await p.click("#roll");
    const three = await sync(i, 3, held);
    if (held[k]) assert.equal(three.dice[k], one.dice[k]);
    const [cat, score] = three.preview.sort((a, b) => b[1] - a[1])[0];
    if (cards[i][11] === 50 && new Set(three.dice).size === 1) extra[i] += 100;
    cards[i][cat] = score;
    Object.assign(log.at(-1), { category: cat, score });
    await p.click('[data-score="' + cat + '"]');
    await p.click("#accept");
    if (turn % 6 === 5)
      console.log(
        "Round",
        1 + Math.floor(turn / 6),
        "submitted",
        log.length,
        "checks",
      );
  }
  await all((p) => p.getByText("Final scores").waitFor());
  const ranking = order
    .map((i) => [names[i], total(i)])
    .sort((a, b) => b[1] - a[1]);
  const winners = ranking.filter((r) => r[1] === ranking[0][1]);
  const title =
    winners.map((r) => r[0]).join(" & ") +
    (winners.length > 1 ? " tie!" : " wins!");
  await all(async (p) => {
    const s = await p.evaluate(read);
    assert.deepEqual(s.ranking, ranking);
    assert.equal(s.heading, title);
    assert.deepEqual(
      s.card,
      order.map((j) => cards[j]),
    );
    assert(s.card.every((c) => !c.includes(null)));
    assert.deepEqual(s.total, order.map(total));
    assert.deepEqual(s.controls, [false, 0, 0]);
    assert(!s.meta.includes("—"));
  });
  assert.deepEqual(errors, []);
  results = { ranking, title, checks: log.length, finalCards: 36 };
  console.log("PASS", results);
}
run()
  .catch((e) => {
    console.error(stage, e);
    process.exitCode = 1;
  })
  .finally(async () => {
    await Promise.all(browsers.map((b) => b.close()));
    if (process.env.REPORT)
      fs.writeFileSync(
        process.env.REPORT,
        JSON.stringify({ url, widths, results, errors, cards, log }, null, 2),
      );
    if (!code) return;
    const target =
      "https://scoreboard-1677c-default-rtdb.firebaseio.com/ytz7/v8-" +
      code +
      ".json";
    const r = await fetch(target, { headers: { "X-Firebase-ETag": "true" } });
    const g = await r.json();
    if (
      g?.players[0].name === names[0] &&
      g.players.every((p) => names.includes(p.name))
    ) {
      const cleared = await fetch(target, {
        method: "DELETE",
        headers: { "if-match": r.headers.get("etag") },
      });
      console.log("Test room cleanup", cleared.status);
    }
  });
