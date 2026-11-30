// End-to-end check in headless Chromium. Needs `playwright` and a static server serving this folder.
//   BASE_URL=http://localhost:8080/index.html NODE_PATH=$(npm root -g) node tests/e2e.cjs [screenshot-dir]
const { chromium } = require("playwright");
const path = require("path");
const fs = require("fs");

const URL = process.env.BASE_URL || "http://localhost:8080/index.html";
const SHOTS = process.argv[2];
let failed = 0;
const ok = (c, msg) => { console.log(c ? "ok  " : "FAIL", msg); if (!c) failed++; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
  const browser = await chromium.launch({ executablePath: "/opt/pw-browsers/chromium" });
  const ctx = await browser.newContext({ viewport: { width: 390, height: 800 }, serviceWorkers: "block", hasTouch: true });
  const page = await ctx.newPage();
  page.setDefaultTimeout(6000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  await page.goto(URL);
  await sleep(400);
  const shot = (name) => (SHOTS ? page.screenshot({ path: path.join(SHOTS, name + ".png") }) : null);
  const game = () => page.evaluate(() => JSON.parse(JSON.stringify(window.__banchan.game)));
  const tub = (i) => page.locator(".tub").nth(i);
  const idle = () => page.waitForFunction(() => !document.querySelector(".portion.fly"));

  let g = await game();
  ok(g.level === 1 && (await page.locator(".tub").count()) === g.board.length, `level 1 with ${g.board.length} containers`);
  ok((await page.locator(".portion").count()) === g.board.flat().length, "every portion is drawn");
  ok((await page.locator("#nag").innerText()).length > 0, "mom says something");
  await shot("1-start");

  /* select / deselect */
  const full = g.board.findIndex((c) => c.length);
  await tub(full).click();
  ok((await page.evaluate(() => window.__banchan.sel)) === full, "tapping a container picks it up");
  await tub(full).click();
  ok((await page.evaluate(() => window.__banchan.sel)) === -1, "tapping it again puts it down");

  /* an illegal pour: mom gets angry, nothing moves */
  const illegal = (() => {
    for (let a = 0; a < g.board.length; a++) for (let b = 0; b < g.board.length; b++) {
      const A = g.board[a], B = g.board[b];
      if (a !== b && A.length && B.length && (B.length === 4 || B[B.length - 1] !== A[A.length - 1])) return [a, b];
    }
    return null;
  })();
  if (illegal) {
    await tub(illegal[0]).click(); await tub(illegal[1]).click(); await sleep(100);
    const g2 = await game();
    ok(JSON.stringify(g2.board) === JSON.stringify(g.board) && g2.moves === 0, "an illegal pour changes nothing");
    ok(await page.locator("#mom.angry").count() === 1, "and mom gets angry");
  }

  /* hint lights up two containers */
  await page.click("#btnHint");
  ok((await page.locator(".tub.hint").count()) === 2, "a hint highlights where to pour from and to");

  /* a legal pour animates and moves the portions */
  const startBoard = JSON.stringify((await game()).board);
  const [a, b] = await page.evaluate(() => window.__banchan.solve(window.__banchan.game.board)[0]);
  await tub(a).click(); await tub(b).click();
  await sleep(60);
  ok((await page.locator(".portion.fly").count()) > 0, "portions fly over");
  await idle(); await sleep(50);
  g = await game();
  ok(g.moves === 1 && g.history.length === 1, "one move counted");

  /* undo */
  await page.click("#btnUndo");
  g = await game();
  ok(g.history.length === 0 && JSON.stringify(g.board) === startBoard, "undo restores the board");

  /* extra container */
  const n0 = g.board.length;
  await page.click("#btnExtra");
  ok((await page.locator(".tub").count()) === n0 + 1 && await page.locator("#btnExtra").isDisabled(), "one extra empty container, once per level");

  /* solve it by tapping, following the solver */
  for (let guard = 0; guard < 80; guard++) {
    g = await game();
    if (await page.locator("#clear").isVisible()) break;
    const sol = await page.evaluate(() => window.__banchan.solve(window.__banchan.game.board));
    if (!sol || !sol.length) break;
    await tub(sol[0][0]).click(); await tub(sol[0][1]).click();
    await idle(); await sleep(30);
  }
  await page.locator("#clear").waitFor({ state: "visible" });
  await shot("2-clear");
  ok(true, "the level is cleared: '정리 완료' card");
  ok((await page.locator(".tub.done").count()) === 3, "each finished container has its lid on");
  ok(/번 만에 정리/.test(await page.locator("#clearText").innerText()), "the card shows the move count");
  const best = await page.evaluate(() => window.__banchan.st.best[1]);
  ok(best >= 1 && best <= 3, `stars recorded (${best})`);

  /* next level, saved across a reload */
  await page.click("#btnNext");
  g = await game();
  ok(g.level === 2 && (await page.locator("#lvNum").innerText()) === "2", "next fridge: level 2");
  const [x, y] = await page.evaluate(() => window.__banchan.solve(window.__banchan.game.board)[0]);
  await tub(x).click(); await tub(y).click(); await idle(); await sleep(50);
  const before = await game();
  await page.reload(); await sleep(400);
  const after = await game();
  ok(after.level === 2 && after.moves === before.moves && JSON.stringify(after.board) === JSON.stringify(before.board), "level and the board in progress survive a reload");

  /* reset */
  await page.click("#btnReset");
  ok((await game()).moves === 0, "start over");

  /* sound toggle */
  await page.click("#btnSound");
  ok((await page.locator("#btnSound").innerText()) === "🔇", "sound can be switched off");

  /* small and big screens: everything fits */
  for (const vp of [{ width: 320, height: 568 }, { width: 430, height: 932 }]) {
    await page.setViewportSize(vp); await sleep(200);
    const fits = await page.evaluate(() => [...document.querySelectorAll(".tub")].every((t) => { const r = t.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= document.querySelector(".tools").getBoundingClientRect().top; }));
    ok(fits, `all containers fit on ${vp.width}x${vp.height}`);
  }
  await shot("3-small");

  /* a late level with all eight dishes */
  await page.evaluate(() => { const s = JSON.parse(localStorage.getItem("banchan-sort:v1")); s.level = 14; s.game = null; localStorage.setItem("banchan-sort:v1", JSON.stringify(s)); });
  await page.setViewportSize({ width: 360, height: 740 });
  await page.reload(); await sleep(400);
  g = await game();
  const fits = await page.evaluate(() => [...document.querySelectorAll(".tub")].every((t) => { const r = t.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.bottom <= document.querySelector(".tools").getBoundingClientRect().top; }));
  ok(g.level === 14 && g.board.length === 10 && fits, `level 14: 8 dishes in 10 containers, all on screen`);
  await shot("4-level14");

  ok(errors.length === 0, "no page errors " + JSON.stringify(errors));
  await browser.close();
  console.log(failed ? `${failed} FAILED` : "all e2e checks passed");
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
