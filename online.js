import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
  getDatabase,
  ref,
  onValue,
  runTransaction,
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js";
import { move, lobby, player } from "./game.js";

const db = getDatabase(
  initializeApp({
    databaseURL: "https://scoreboard-1677c-default-rtdb.firebaseio.com/",
  }),
);
const room = (code) => ref(db, "ytz7/v8-" + code);
export async function enter(code, id, name, create) {
  const target = room(code);
  // Keep Firebase's local cache populated through the transaction's first callback.
  let release;
  try {
    const snapshot = await new Promise((resolve, reject) => {
      release = onValue(target, resolve, reject);
    });
    if (!create && !snapshot.exists())
      throw Error("Room not found. Check your code.");
    const result = await runTransaction(
      target,
      (g) => {
        if (create) return g ? undefined : lobby(player(name, id));
        if (!g) return;
        if (g.players.some((p) => p.id === id)) return g;
        return move(g, id, { type: "join", name });
      },
      { applyLocally: false },
    );
    if (!result.committed) throw Error("Room unavailable. Try again.");
    return result.snapshot.val();
  } finally {
    release?.();
  }
}
export function watch(code, receive, error) {
  return onValue(room(code), (s) => receive(s.val()), error);
}
export async function play(code, id, rev, action) {
  const result = await runTransaction(
    room(code),
    (g) => {
      if (!g || g.rev !== rev) return;
      return move(g, id, action);
    },
    { applyLocally: false },
  );
  if (!result.committed) throw Error("Room changed. Please try again.");
  return result.snapshot.val();
}
