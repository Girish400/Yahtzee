import { sheet } from "./sheet.js";
import { toggleSound, sound, tumble } from "./effects.js";
import { move, player, lobby, labels, offers, totals } from "./game.js";
const $ = (s) => document.querySelector(s),
  main = $("main");
const esc = (s) =>
  String(s)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const params = new URLSearchParams(location.search);
const invite = (params.get("join") || params.get("code") || "").toUpperCase();
let game,
  code = "",
  me,
  online,
  stop,
  busy = false,
  noticeTimer;
const storage = (k) => (k.startsWith("seat") ? localStorage : sessionStorage);
const read = (k) => {
  try {
    return storage(k).getItem(k);
  } catch {
    return null;
  }
};
const save = (k, v) => {
  try {
    storage(k).setItem(k, v);
  } catch {}
};
function notify(msg) {
  clearTimeout(noticeTimer);
  $("#notice").hidden = false;
  $("#notice").textContent = msg;
  noticeTimer = setTimeout(() => ($("#notice").hidden = true), 4200);
}
function ask(title, msg, accept) {
  const dialog = $("#confirm");
  $("#confirm h2").textContent = title;
  $("#confirm p").textContent = msg;
  $("#accept").onclick = () => {
    dialog.close();
    accept();
  };
  $("#cancel").onclick = () => dialog.close();
  dialog.showModal();
}
$("#rules").onclick = () => $("#guide").showModal();
$("#sound").onclick = () => {
  $("#sound").textContent = toggleSound() ? "Sound on" : "Sound off";
};
$("#leave").onclick = () =>
  ask(
    "Leave table?",
    code
      ? "Your seat stays reserved. Rejoin in this browser with code " +
          code +
          "."
      : "This ends your game on this device.",
    () => {
      stop?.();
      save("table8", "");
      location.replace(location.pathname);
    },
  );
const pips = ["", "5", "19", "159", "1379", "13579", "134679"];
function die(v) {
  return `<span class="die">${Array.from({ length: 9 }, (_, i) => (pips[v].includes(String(i + 1)) ? "<i></i>" : "<b></b>")).join("")}</span>`;
}
function home(mode) {
  main.innerHTML = `<section class="home">
  <div class="poster"><small>Dice Club &nbsp; / &nbsp; No. 01</small><h1>Yahtzee</h1>
  <div class="art" aria-hidden="true">${[3, 5, 6].map(die).join("")}</div>
  <p>Five dice. Thirteen rounds.<br>How high can you score?</p></div>
  <form class="box"><small>1–6 players</small><h2>Set up a game</h2>
  <div class="modes">${["Local", "Host online", "Join"].map((m) => `<button type="button" data-mode="${m}" aria-pressed="${m === mode}">${m}</button>`).join("")}</div>
  <label>${mode === "Local" ? "Player names" : "Your name"}<input id="name" maxlength="20" autocomplete="off" placeholder="Player 1" required></label>
  <div id="more"></div>
  ${
    mode === "Local"
      ? '<button type="button" id="add">+ Add player</button><p>Play solo or pass this device around.</p>'
      : (mode === "Join"
          ? `<label>Room code<input id="code" maxlength="6" required value="${esc(invite)}"></label>`
          : "") +
        "<p>Use nicknames. Anyone with the code can access this room. Play with people you trust.</p>"
  }
  <button class="primary wide">${mode === "Local" ? "Start game" : mode === "Join" ? "Join room" : "Create room"} →</button>
  </form></section>`;
  main
    .querySelectorAll("[data-mode]")
    .forEach((b) => (b.onclick = () => home(b.dataset.mode)));
  if ($("#add"))
    $("#add").onclick = () => {
      const row = document.createElement("div");
      row.className = "actions";
      row.innerHTML =
        '<input aria-label="Additional player" placeholder="Player name" maxlength="20" required><button type="button" aria-label="Remove player">×</button>';
      row.lastChild.onclick = () => {
        row.remove();
        $("#add").hidden = false;
      };
      $("#more").append(row);
      row.firstChild.focus();
      $("#add").hidden = $("#more").childElementCount === 5;
    };
  if (mode === "Join") {
    const seats = document.createElement("div");
    $("#code").parentElement.after(seats);
    const refresh = () => {
      seats.replaceChildren();
      const key = $("#code").value.trim().toUpperCase();
      if (!/^[A-Z0-9]{6}$/.test(key)) return;
      for (const { id, name } of remembered(key)) {
        const button = document.createElement("button");
        button.type = "button";
        button.textContent = "Resume as " + name;
        button.onclick = () => guard(() => connect(key, "", false, id));
        seats.append(button);
      }
    };
    $("#code").oninput = refresh;
    refresh();
  }
  $("main form").onsubmit = (e) => {
    e.preventDefault();
    guard(async () => {
      const name = $("#name").value;
      if (mode === "Local") {
        let g = lobby(player(name));
        for (const input of main.querySelectorAll("#more input"))
          g = move(g, crypto.randomUUID(), { type: "join", name: input.value });
        receive(move(g, g.players[0].id, { type: "start" }));
      } else {
        const create = mode === "Host online";
        const key = create
          ? Array.from(
              crypto.getRandomValues(new Uint8Array(6)),
              (n) => "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[n % 32],
            ).join("")
          : $("#code").value.trim().toUpperCase();
        await connect(key, name, create);
      }
    });
  };
}
async function guard(fn) {
  if (busy) return;
  busy = true;
  main.inert = true;
  main.setAttribute("aria-busy", "true");
  main.setAttribute("aria-disabled", "true");
  const rolling = $("#roll");
  const label = rolling?.textContent;
  if (rolling) rolling.textContent = "Saving…";
  const timer = setTimeout(
    () => notify("Connecting… Check your network if this continues."),
    3000,
  );
  try {
    await fn();
  } catch (err) {
    notify(err.message);
  } finally {
    clearTimeout(timer);
    busy = false;
    main.inert = false;
    main.removeAttribute("aria-disabled");
    main.removeAttribute("aria-busy");
    if (rolling?.isConnected) rolling.textContent = label;
  }
}
function remembered(key) {
  try {
    const seats = JSON.parse(read("seats-" + key) || "[]");
    const old = read("seat" + key);
    if (old && !seats.some((p) => p.id === old))
      seats.push({ id: old, name: "previous player" });
    return seats;
  } catch {
    return [];
  }
}
async function connect(key, name, create = false, resume) {
  if (!/^[A-Z0-9]{6}$/.test(key))
    throw Error("Enter a six-character room code.");
  online = await import("./online.js");
  me = resume || crypto.randomUUID();
  const g = await online.enter(key, me, name, create);
  code = key;
  save("tab-" + key, me);
  const seats = remembered(key).filter((p) => p.id !== me);
  seats.push({ id: me, name: g.players.find((p) => p.id === me).name });
  save("seats-" + key, JSON.stringify(seats));
  history.replaceState(null, "", "?join=" + code);
  // Only expose controls when the live listener has primed the transaction cache.
  await new Promise((ready, reject) => {
    stop = online.watch(
      key,
      (state) => {
        receive(state);
        ready();
      },
      (error) => {
        notify(error.message);
        reject(error);
      },
    );
  });
}
function receive(g) {
  if (!g) {
    notify("Room unavailable.");
    return;
  }
  if (game && g.rev <= game.rev) return;
  if (game?.turn !== g.turn || game?.phase !== g.phase) {
    $("#confirm").close();
    window.scrollTo(0, 0);
  }
  const previous = game;
  const rolled = previous && g.rolls && g.rolls !== previous.rolls;
  if (previous && g.phase === "done") sound("win");
  else if (previous && g.turn > previous.turn) sound("score");
  else if (previous && g.rolls && !rolled) sound("hold");
  game = g;
  if (!code) save("table8", JSON.stringify({ game }));
  render();
  if (rolled) tumble(g.dice, g.held, die);
}
function act(type, index) {
  const actor = code ? me : game.players[type === "start" ? 0 : game.active].id;
  guard(async () =>
    receive(
      code
        ? await online.play(code, actor, game.rev, { type, index })
        : move(game, actor, { type, index }),
    ),
  );
}
function render() {
  $("#leave").hidden = false;
  const { players, phase, active, rolls, dice, held, turn, last } = game;
  const host = !code || players[0].id === me;
  if (phase === "lobby") {
    main.innerHTML = `<section class="box waiting"><small>Room code</small><h2>${code}</h2>
      <div class="actions"><button id="copy">Copy invite link</button><button id="qr">Show QR</button></div><div id="image"></div>
      <h3>Players · ${players.length}/6</h3>${players.map((p, i) => `<p>${esc(p.name)} ${i ? "" : " · Host"} ${p.id === me ? "(you)" : ""}</p>`).join("")}
      ${host ? '<button class="primary wide" id="start">Start game →</button>' : "Waiting for the host to start…"}</section>`;
    $("#copy").onclick = () =>
      navigator.clipboard.writeText(location.href).then(
        () => notify("Invite link copied"),
        () => notify(location.href),
      );
    $("#qr").onclick = () => {
      const draw = () => {
        if ($("#image")) {
          $("#image").replaceChildren();
          new QRCode($("#image"), {
            text: location.href,
            width: 160,
            height: 160,
          });
        }
      };
      if (window.QRCode) return draw();
      const s = document.createElement("script");
      s.src =
        "https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js";
      s.crossOrigin = "anonymous";
      s.integrity =
        "sha384-3zSEDfvllQohrq0PHL1fOXJuC/jSOO34H46t6UQfobFOmxE5BpjjaIJY5F2/bMnU";
      s.onload = draw;
      s.onerror = () => notify("QR unavailable. Copy the link instead.");
      document.head.append(s);
    };
    if (host) $("#start").onclick = () => act("start");
    return;
  }
  const done = phase === "done",
    current = players[active],
    mine = !done && (!code || current.id === me);
  const preview = !done && rolls ? offers(current, dice) : null;
  const t = totals(current);
  const ranking = [...players].sort(
    (a, b) => totals(b).total - totals(a).total,
  );
  const winners = ranking.filter(
    (a) => totals(a).total === totals(ranking[0]).total,
  );
  const canHold = mine && rolls > 0 && rolls < 3;
  const hint = preview?.joker
    ? (preview.extra ? "+100 bonus · " : "") +
      (preview.force
        ? "Score matching upper box"
        : preview.lower
          ? "Choose a lower box"
          : "Take zero in an upper box")
    : !mine
      ? "Watching live"
      : !rolls
        ? "Roll all five dice to begin"
        : rolls === 3
          ? "Choose a score to finish your turn"
          : held.every(Boolean)
            ? "Release a die or choose a score"
            : "Tap dice to hold or release them";
  main.innerHTML = `<div class="table"><aside>
    <section class="felt">${
      done
        ? `<small>Final scores</small><h2>${winners.map((a) => esc(a.name)).join(" & ")} ${players.length === 1 ? "· " + t.total : winners.length > 1 ? "tie!" : "wins!"}</h2>
      ${ranking.map((a) => `<div class="row">${esc(a.name)}<strong>${totals(a).total}</strong></div>`).join("")}
      ${host ? '<button id="again" class="primary wide">Play again</button>' : "Waiting for host to replay"}`
        : `<small>Round ${Math.floor(turn / players.length) + 1} / 13 &nbsp; · &nbsp; Roll ${rolls} / 3</small>
    <h2>${esc(current.name)}’s turn</h2>
    <div class="dice">${dice.map((d, i) => `<button data-die="${i}" aria-pressed="${held[i]}" aria-label="Die ${i + 1}, ${d || "unrolled"}" ${canHold ? "" : "disabled"}>${die(d)}<em>${held[i] ? "Held" : ""}</em></button>`).join("")}</div>
    <div aria-live="polite">${hint}</div>
    ${mine && rolls < 3 ? `<button class="primary wide" id="roll" ${held.every(Boolean) ? "disabled" : ""}>Roll ${rolls ? 5 - held.filter(Boolean).length : 5} ${held.filter(Boolean).length === 4 ? "die" : "dice"}</button>` : ""}`
    }</section>
    <div class="history">${code ? "Room " + code + " · " : ""}${turn === 0 && game.draw ? "Opening rolls · " + game.draw.map((round) => round.map((r) => esc(players[r.i].name) + " " + r.value).join(", ")).join(" → ") : turn ? esc(last.name) + " scored " + last.points + " in " + labels[last.index] + (last.extra ? " + 100" : "") : ""}</div>
    </aside>${sheet(game, preview, mine, me, esc)}</div>`;
  const scroll = $(".scroll"),
    cell = $(".sheet .current");
  if (cell && scroll.scrollWidth > scroll.clientWidth)
    scroll.scrollLeft = Math.max(
      0,
      cell.offsetLeft + cell.offsetWidth - scroll.clientWidth + 12,
    );
  if ($("#roll")) $("#roll").onclick = () => act("roll");
  if ($("#again")) $("#again").onclick = () => act("start");
  main
    .querySelectorAll("[data-die]")
    .forEach((b) => (b.onclick = () => act("hold", +b.dataset.die)));
  main.querySelectorAll("[data-score]").forEach(
    (b) =>
      (b.onclick = () => {
        const i = +b.dataset.score,
          rev = game.rev;
        ask(
          labels[i] + " · " + preview.points[i],
          current.name +
            " will record " +
            preview.points[i] +
            " points" +
            (preview.extra ? " plus a 100-point bonus" : "") +
            " and end this turn.",
          () => {
            if (game.rev === rev) act("score", i);
            else notify("Roll changed. Choose again.");
          },
        );
      }),
  );
}
const saved = JSON.parse(read("table8") || "null");
home(invite ? "Join" : "Local");
if (
  invite &&
  read("tab-" + invite) &&
  performance.getEntriesByType("navigation")[0]?.type === "reload"
)
  guard(() => connect(invite, "", false, read("tab-" + invite)));
else if (!invite && saved?.game) receive(saved.game);
