import { labels, totals } from "./game.js";
export function sheet(game, preview, mine, me, esc) {
  const { players, active, startedAt, endedAt, phase } = game;
  const names = [
    "Aces",
    "Twos",
    "Threes",
    "Fours",
    "Fives",
    "Sixes",
    "3 of a Kind",
    "4 of a Kind",
    "Full House",
    "SM Straight",
    "LG Straight",
    "YAHTZEE",
    "Chance",
  ];
  const tips = ["Aces", "Twos", "Threes", "Fours", "Fives", "Sixes"].map(
    (x) => "Count and add<br>only " + x,
  );
  tips.push(
    "Add total<br>of all dice",
    "Add total<br>of all dice",
    "SCORE 25",
    "SCORE 30",
    "SCORE 40",
    "SCORE 50",
    "Score total<br>of all dice",
  );
  const notes = {
    9: "Sequence<br>of 4",
    10: "Sequence<br>of 5",
    11: "5 of<br>a Kind",
  };
  const cols = Array.from({ length: 6 }, (_, j) => j);
  const values = players.map(totals);
  const cells = (fn) =>
    cols
      .map(
        (j) =>
          `<td data-col="${j}" class="${j === active && phase === "play" ? "current" : ""}">${players[j] ? fn(players[j], j) : ""}</td>`,
      )
      .join("");
  function row(i) {
    const note =
      i < 6
        ? `<span class="face">${"⚀⚁⚂⚃⚄⚅"[i]} = ${i + 1}</span>`
        : notes[i] || "";
    return `<tr data-category="${i}"><th>${names[i]}<sub>${note}</sub></th><td>${tips[i]}</td>${cells(
      (p, j) => {
        if (p.card[i] >= 0) return `<b>${p.card[i]}</b>`;
        const n = j === active ? preview?.points[i] : null;
        return n == null
          ? ""
          : `<button data-score="${i}" aria-label="${labels[i]} ${n}" class="${n ? "positive" : "zero"}" ${mine ? "" : "disabled"}>${n}</button>`;
      },
    )}</tr>`;
  }
  function stat(title, note, fn, gray = true, tip = "⟶") {
    return `<tr class="${gray ? "shade" : ""}"><th>${title}<sub>${note}</sub></th><td>${tip}</td>${cells((p, j) => fn(values[j], p))}</tr>`;
  }
  const upper = (t) => t.upper + t.bonus;
  const time = (n) =>
    new Date(n).toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
  return `<section class="paper">
 <div class="brand" role="img" aria-label="Yahtzee"></div>
 <div class="meta"><span>Date <b>${startedAt ? new Date(startedAt).toLocaleDateString() : "—"}</b></span><span>Start <b>${startedAt ? time(startedAt) : "—"}</b></span><span>Finish <b>${endedAt ? time(endedAt) : "—"}</b></span></div>
 <div class="scroll" tabindex="0" aria-label="Score sheet, scroll sideways for all six seats">
 <table class="sheet" aria-label="Yahtzee score sheet">
 <colgroup><col style="width:26%"><col style="width:19%">${cols.map(() => "<col>").join("")}</colgroup>
 <tbody><tr class="shade"><th>UPPER SECTION</th><td><strong>HOW TO SCORE</strong></td>${cells((p) => `<strong>${esc(p.name)}${p.id === me ? " (you)" : ""}</strong>`)}</tr>
 ${[0, 1, 2, 3, 4, 5].map(row).join("")}
 ${stat("TOTAL", "", (t) => t.upper)}
 ${stat("BONUS", "If total score<br>is 63 or over", (t) => t.bonus, false, "SCORE 35")}
 ${stat("TOTAL", "Of Upper<br>Section", upper)}
 <tr class="gap"><td colspan="8"></td></tr>
 <tr><th class="shade">LOWER SECTION</th><td colspan="7"></td></tr>
 ${[6, 7, 8, 9, 10, 11, 12].map(row).join("")}
 <tr><th rowspan="2" class="shade bonus">YAHTZEE<br>BONUS</th><td>X FOR<br>EACH BONUS</td>${cells((p) => `<div class="marks">${Array.from({ length: Math.max(3, p.extra / 100) }, (_, k) => "<span>" + (k < p.extra / 100 ? "×" : "") + "</span>").join("")}</div>`)}</tr>
 <tr><td>SCORE 100<br>PER X</td>${cells((p) => p.extra)}</tr>
 ${stat("TOTAL", "Of Lower<br>Section", (t, p) => t.lower + p.extra)}
 ${stat("TOTAL", "Of Upper<br>Section", upper, false)}
 ${stat("GRAND TOTAL", "", (t) => t.total)}
 </tbody></table></div></section>`;
}
