const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const server = require("node:http").createServer((req, res) => {
  const name = req.url.split("?")[0].slice(1) || "index.html";
  if (
    ![
      "index.html",
      "app.js",
      "online.js",
      "game.js",
      "style.css",
      "sheet.js",
      "effects.js",
      "scorepad.png",
    ].includes(name)
  )
    return res.writeHead(404).end();
  res.setHeader(
    "Content-Type",
    name.endsWith("png")
      ? "image/png"
      : name.endsWith("js")
        ? "text/javascript"
        : name.endsWith("css")
          ? "text/css"
          : "text/html",
  );
  res.end(fs.readFileSync(name));
});
server.listen(0, "127.0.0.1", async () => {
  const url =
    process.env.SITE || "http://127.0.0.1:" + server.address().port + "/";
  let browser, code, host;
  const errors = [];
  try {
    browser = await chromium.launch({ channel: "chrome" });
    async function open(w = 1280) {
      const ctx = await browser.newContext({
        viewport: { width: w, height: 820 },
      });
      const p = await ctx.newPage();
      p.on("pageerror", (e) => errors.push(e.message));
      p.on("console", (m) => {
        if (["error", "warning"].includes(m.type()))
          console.log(m.text().slice(0, 200));
      });
      p.setDefaultTimeout(15000);
      await p.addInitScript(() =>
        document.addEventListener("DOMContentLoaded", () => {
          new MutationObserver(() =>
            console.log(
              "Notice",
              document.querySelector("#notice").textContent,
            ),
          ).observe(document.querySelector("#notice"), { childList: true });
        }),
      );
      p.on("console", (m) => {
        if (m.text().startsWith("Notice")) console.log(m.text());
      });
      await p.goto(url);
      return p;
    }
    const local = await open(375);
    if (process.env.PREVIEW) await local.screenshot({ path: "../setup.png" });
    await local.fill("#name", "Alice");
    await local.click("#add");
    await local.fill("#more input", "Bob");
    await local.click(".wide");
    await local.evaluate(() => {
      const Base = window.AudioContext;
      window.instances = [];
      window.AudioContext = class extends Base {
        constructor() {
          super();
          instances.push(this);
        }
      };
    });
    for (let i = 0; i < 3; i++) {
      await local.click("#sound");
      await local.click("#sound");
    }
    await local.waitForFunction(
      () =>
        instances.length === 3 && instances.every((c) => c.state === "closed"),
    );
    await local.click("#sound");
    await local.click("#roll");
    assert.equal(await local.locator(".cube").count(), 5);
    await local.waitForSelector(".cube", { state: "detached" });
    await local.click('[data-die="1"]');
    await local.click("#roll");
    assert.equal(await local.locator(".cube").count(), 4);
    assert.equal(await local.locator('[data-die="1"] .cube').count(), 0);
    await local.emulateMedia({ reducedMotion: "reduce" });
    await local.click("#roll");
    assert.equal(await local.locator(".cube").count(), 0);
    console.log("Sound, holds, animations and reduced motion passed");
    await local.reload();
    await local.waitForSelector("[data-score]");
    if (process.env.PREVIEW) await local.screenshot({ path: "../game.png" });
    const first = await local.locator(".felt h2").innerText();
    await local.click('[data-score="12"]');
    await local.click("#cancel");
    await local.click('[data-score="12"]');
    await local.click("#accept");
    assert.notEqual(first, await local.locator(".felt h2").innerText());
    await local.context().close();
    console.log("Local checks passed");
    host = await open();
    await host.click('[data-mode="Host online"]');
    await host.fill("#name", "Test A");
    await host.click(".wide");
    await host.waitForSelector("#start");
    code = new URL(host.url()).searchParams.get("join");
    console.log("Created", code);
    await host.click("#qr");
    await host.waitForSelector("#image canvas", { state: "attached" });
    const sibling = await host.context().newPage();
    await sibling.goto(host.url());
    await sibling.waitForSelector("#name");
    await sibling.fill("#name", "Guest 0");
    await sibling.click(".wide");
    await sibling.waitForSelector("#copy");
    assert.equal(await sibling.locator("#start").count(), 0);
    await sibling.reload();
    await sibling.getByText("Guest 0 (you)").waitFor();
    await sibling.close();
    console.log("QR and same-browser independent tab seats passed");
    const pages = [host, await host.context().newPage(), await open(412)];
    await Promise.all(
      pages.slice(1).map(async (p, i) => {
        await p.goto(host.url());
        if (i === 0) {
          await p.getByText("Resume as Guest 0").click();
          await p.waitForSelector("#copy");
          return;
        }
        await p.fill("#name", "Guest " + i);
        await p.click(".wide");
        await p.waitForSelector("#copy");
      }),
    );
    await host.getByText("Players · 3/6").waitFor();
    await host.click("#start");
    if (process.env.PREVIEW) {
      await host.waitForSelector(".sheet");
      await host.screenshot({ path: "../desktop.png", fullPage: true });
    }
    for (let turn = 0; turn < 39; turn++) {
      const name = await host.locator(".felt h2").innerText();
      let active = pages.find((p, i) =>
        name.startsWith(["Test A", "Guest 0", "Guest 1"][i]),
      );
      await active.click("#roll");
      if (turn === 0) {
        await active.click('[data-die="0"]');
        await Promise.all(
          pages.map((p) =>
            p.waitForSelector('[data-die="0"][aria-pressed=true]'),
          ),
        );
        for (let attempt = 0; attempt < 3; attempt++) {
          const ctx = active.context(),
            link = active.url(),
            seat = pages.indexOf(active);
          await active.close();
          active = pages[seat] = await ctx.newPage();
          if (!seat) host = active;
          active.setDefaultTimeout(15000);
          active.on("pageerror", (e) => errors.push(e.message));
          await active.goto(link);
          await active
            .getByText("Resume as " + name.split("’")[0], { exact: true })
            .click();
          await active.waitForSelector('[data-die="0"][aria-pressed=true]');
        }
        await active.click("#roll");
        await active.getByText(/Roll 2 \/ 3/).waitFor();
        await active.click("#roll");
        for (const p of pages) {
          await p.getByText(/Roll 3 \/ 3/).waitFor();
          assert.equal(await p.locator("#roll").count(), 0);
          assert.equal(
            (await p.locator("[data-score]:enabled").count()) > 0,
            p === active,
          );
          assert(
            await p.evaluate(
              () => document.documentElement.scrollWidth <= innerWidth,
            ),
          );
        }
      }
      await active.locator("[data-score]").first().click();
      await active.click("#accept");
      await host.waitForFunction(
        (prev) => document.querySelector(".felt h2")?.textContent !== prev,
        name,
      );
      if (turn % 6 === 0) console.log("Turn", turn + 1);
      if (process.env.SMOKE) break;
    }
    if (!process.env.SMOKE) {
      await Promise.all(
        pages.map((p) => p.getByText("Final scores").waitFor()),
      );
      const scores = await Promise.all(
        pages.map((p) => p.locator(".felt .row").allTextContents()),
      );
      assert.deepEqual(scores, [scores[0], scores[0], scores[0]]);
      console.log(scores[0]);
      await host.click("#again");
      await Promise.all(
        pages.map((p) => p.getByText(/Round 1 \/ 13/).waitFor()),
      );
    }
    assert.deepEqual(errors, []);
    console.log("Browser checks passed", url);
  } catch (e) {
    console.error(e, errors);
    for (const ctx of browser?.contexts() || [])
      console.log(
        (await ctx.pages()[0]?.locator("body").innerText())?.slice(0, 450),
      );
    process.exitCode = 1;
  } finally {
    await browser?.close();
    server.close();
    if (code) {
      const target =
        "https://scoreboard-1677c-default-rtdb.firebaseio.com/ytz7/v8-" +
        code +
        ".json";
      const r = await fetch(target, { headers: { "X-Firebase-ETag": "true" } });
      const g = await r.json();
      if (
        g?.players[0].name === "Test A" &&
        g.players.every((p) =>
          ["Test A", "Guest 0", "Guest 1"].includes(p.name),
        )
      ) {
        const cleared = await fetch(target, {
          method: "DELETE",
          headers: { "if-match": r.headers.get("etag") },
        });
        console.log("Test room cleanup", cleared.status);
      }
    }
  }
});
