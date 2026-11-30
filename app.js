import { CAP, dishById, pour, pourAmount, isDone, isSolved, solve, makeLevel, stars } from "./puzzle.js";
import { Sound } from "./sound.js";

const $ = (id) => document.getElementById(id);
const boardEl = $("board"), floatEl = $("float");
const sound = new Sound();
const KEY = "banchan-sort:v1";

const FRIDGES = ["자취방 냉장고", "명절 다음날 냉장고", "할머니댁 김치냉장고", "MT 다녀온 아이스박스", "고3 수험생 야식 냉장고", "이사 전날 냉장고",
  "시골 큰집 냉장고", "회사 탕비실 냉장고", "제사 끝난 냉장고", "엄마 몰래 연 냉장고"];
const NAG = {
  start: ["냉장고 정리 좀 해라!", "반찬 섞어 놓지 말라고 했지?", "김치 냄새 다른 데 다 밴다!", "통 하나에 한 반찬씩! 몇 번을 말해", "문 열어놓고 뭐 하니?"],
  wrong: ["그건 거기 안 들어가!", "계란말이에 김치를 왜 부어!", "섞지 말라니까?!", "통 꽉 찼잖아, 눈 있니?", "아이고 내가 못 살아"],
  done: ["오, 웬일이래?", "그래, 그렇게 하는 거야", "뚜껑 꼭 닫아라~", "이제 좀 사람 사는 집 같네"],
  hint: ["엄마가 딱 한 번만 알려준다", "그걸 몰라? 여기서 저기로!", "에휴, 이리 줘봐"],
  stuck: ["막혔네… 되돌리기 해봐", "그러게 엄마가 뭐랬어", "빈 통 하나 더 꺼내 줄까?"],
  idle: ["뭐 하니? 반찬 다 쉰다!", "냉장고 문 닫아라, 전기세 나간다!", "핸드폰만 보지 말고!"],
  clear3: ["우리 새끼 다 컸네!", "시집/장가 가도 되겠다!", "엄마보다 낫다 야"],
  clear2: ["그럭저럭 했네", "다음엔 더 빨리 해봐"],
  clear1: ["하긴 했는데… 엄마가 다시 할게", "통을 몇 번이나 옮긴 거야?"],
};
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

/* ---------- state ---------- */
let st = { level: 1, best: {}, sound: true };
let game = null; // { level, board, history: [board...], moves, par, extraUsed, hints }
let sel = -1;
let busy = false;

function load() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY));
    if (s && Number.isInteger(s.level) && s.level >= 1) st = { ...st, ...s };
    if (s && s.game && s.game.level === st.level && Array.isArray(s.game.board)) game = s.game;
  } catch { /* no storage or bad data: start fresh */ }
}
function save() {
  try { localStorage.setItem(KEY, JSON.stringify({ ...st, game })); } catch { /* ignore */ }
}

function newGame(level) {
  const { board, par } = makeLevel(level);
  game = { level, board, history: [], moves: 0, par, extraUsed: false, hints: 0 };
  sel = -1;
  save();
  render();
  say(pick(NAG.start));
}

/* ---------- mom ---------- */
let idleT = 0;
function say(text, angry = false) {
  const mom = $("mom");
  $("nag").textContent = text;
  mom.classList.toggle("angry", angry);
  mom.classList.remove("talk"); void mom.offsetWidth; mom.classList.add("talk");
  clearTimeout(idleT);
  idleT = setTimeout(() => { if (!busy && $("clear").hidden) say(pick(NAG.idle), true); }, 25000);
}

/* ---------- layout & rendering ---------- */
function sizeTubs() {
  const n = game.board.length;
  const W = Math.min(560, $("fridge").clientWidth - 20);
  const perRow = n <= 5 ? n : Math.ceil(n / 2);
  const tubW = Math.max(40, Math.min(66, Math.floor((W - (perRow - 1) * 12) / perRow)));
  const rows = Math.ceil(n / perRow);
  const H = $("fridge").clientHeight - 16;
  const portionH = Math.max(22, Math.min(40, Math.floor(((H - (rows - 1) * 22) / rows - 26) / CAP), Math.round(tubW * 0.62)));
  document.documentElement.style.setProperty("--tub-w", tubW + "px");
  document.documentElement.style.setProperty("--portion-h", portionH + "px");
  boardEl.style.maxWidth = perRow * tubW + (perRow - 1) * 12 + 2 + "px";
}

function portionEl(id) {
  const d = dishById[id];
  const p = document.createElement("div");
  p.className = "portion";
  p.style.backgroundColor = d.color;
  p.textContent = d.emoji;
  p.title = d.name;
  return p;
}

function render() {
  $("lvNum").textContent = game.level;
  $("lvName").textContent = FRIDGES[(game.level - 1) % FRIDGES.length];
  $("moves").textContent = game.moves;
  $("btnUndo").disabled = !game.history.length;
  $("btnExtra").disabled = game.extraUsed;
  $("btnSound").textContent = st.sound ? "🔊" : "🔇";
  sound.enabled = st.sound;
  sizeTubs();
  boardEl.textContent = "";
  game.board.forEach((c, i) => {
    const t = document.createElement("button");
    t.className = "tub" + (isDone(c) ? " done" : "") + (i === sel ? " sel" : "");
    t.dataset.i = i;
    t.setAttribute("aria-label", `반찬통 ${i + 1}: ${c.map((d) => dishById[d].name).join(", ") || "빈 통"}`);
    const lid = document.createElement("div"); lid.className = "lid";
    const glass = document.createElement("div"); glass.className = "glass";
    for (const d of c) glass.appendChild(portionEl(d));
    t.append(lid, glass);
    boardEl.appendChild(t);
  });
}

const tubAt = (i) => boardEl.children[i];

/* ---------- moves ---------- */
function shake(i) {
  const t = tubAt(i);
  t.classList.remove("shake"); void t.offsetWidth; t.classList.add("shake");
}

// Fly the top `n` portions from tub a to tub b, then commit the new board.
function animatePour(a, b, n, next) {
  busy = true;
  const host = $("fridge").getBoundingClientRect();
  const srcGlass = tubAt(a).querySelector(".glass"), dstGlass = tubAt(b).querySelector(".glass");
  const srcPortions = [...srcGlass.children].slice(-n);
  const dstRect = dstGlass.getBoundingClientRect();
  const ph = srcPortions[0].getBoundingClientRect().height + 2;
  const flies = srcPortions.reverse().map((p, k) => { // top portion first
    const r = p.getBoundingClientRect();
    const f = p.cloneNode(true);
    f.classList.add("fly");
    Object.assign(f.style, { left: r.left - host.left + "px", top: r.top - host.top + "px", width: r.width + "px" });
    floatEl.appendChild(f);
    p.style.visibility = "hidden";
    const slot = game.board[b].length + k; // where it lands, counted from the bottom
    const tx = dstRect.left + 5 - r.left + (dstRect.width - 10 - r.width) / 2;
    const ty = dstRect.bottom - 5 - (slot + 1) * ph - r.top;
    return { f, tx, ty, k };
  });
  requestAnimationFrame(() => requestAnimationFrame(() => {
    for (const { f, tx, ty, k } of flies) {
      f.style.transitionDelay = k * 40 + "ms";
      f.style.transform = `translate(${tx}px, ${ty - 40}px)`; // arc: over the top, then drop in
      setTimeout(() => { f.style.transform = `translate(${tx}px, ${ty}px)`; }, 170 + k * 40);
    }
  }));
  sound.pour(n);
  setTimeout(() => {
    floatEl.textContent = "";
    commit(next, b);
    busy = false;
  }, 470 + n * 40);
}

function commit(next, landed) {
  game.history.push(game.board);
  game.board = next;
  game.moves++;
  sel = -1;
  render();
  if (isDone(next[landed])) { sound.lid(); if (navigator.vibrate) navigator.vibrate(20); }
  if (isSolved(next)) return finish();
  if (isDone(next[landed])) say(pick(NAG.done));
  else if (!hasAnyMove(next)) say(pick(NAG.stuck), true);
  save();
}

function hasAnyMove(board) {
  for (let a = 0; a < board.length; a++) for (let b = 0; b < board.length; b++) if (pourAmount(board, a, b)) return true;
  return false;
}

function tap(i) {
  if (busy || !$("clear").hidden) return;
  const c = game.board[i];
  if (sel < 0) {
    if (!c.length || isDone(c)) { shake(i); return; }
    sel = i; sound.pick(); render(); return;
  }
  if (sel === i) { sel = -1; render(); return; }
  const n = pourAmount(game.board, sel, i);
  if (!n) {
    sound.error(); shake(i);
    say(pick(NAG.wrong), true);
    sel = -1; render(); shake(i);
    return;
  }
  const a = sel;
  const next = pour(game.board, a, i);
  animatePour(a, i, n, next);
}

function finish() {
  const s = stars(game.moves, game.par);
  st.best[game.level] = Math.max(st.best[game.level] || 0, s);
  st.level = game.level + 1;
  save();
  sound.clear();
  $("clearStars").innerHTML = "★".repeat(s) + `<span class="off">${"★".repeat(3 - s)}</span>`;
  $("clearText").textContent = `${game.moves}번 만에 정리 (엄마는 ${game.par}번)`;
  $("clearNag").textContent = "👩 " + pick(NAG["clear" + s]);
  setTimeout(() => { $("clear").hidden = false; }, 450);
  window.__banchan.cleared++;
}

/* ---------- tools ---------- */
function undo() {
  if (busy || !game.history.length) return;
  game.board = game.history.pop();
  game.moves++; // undoing costs a move, like in most sort games
  sel = -1; save(); render();
}

function hint() {
  if (busy) return;
  const sol = solve(game.board);
  if (!sol || !sol.length) { say(pick(NAG.stuck), true); return; }
  game.hints++;
  const [a, b] = sol[0];
  sel = -1; render();
  tubAt(a).classList.add("hint"); tubAt(b).classList.add("hint");
  say(`${pick(NAG.hint)} (${a + 1}번 통 → ${b + 1}번 통)`);
}

function extra() {
  if (busy || game.extraUsed) return;
  game.board = [...game.board, []];
  game.extraUsed = true;
  game.history = []; // the old boards have one container fewer
  say("옜다, 빈 통 하나 더. 이번 판만이다!");
  sel = -1; save(); render();
}

/* ---------- wiring ---------- */
boardEl.addEventListener("click", (e) => { const t = e.target.closest(".tub"); if (t) tap(Number(t.dataset.i)); });
$("btnUndo").addEventListener("click", undo);
$("btnHint").addEventListener("click", hint);
$("btnExtra").addEventListener("click", extra);
$("btnReset").addEventListener("click", () => { if (!busy) newGame(game.level); });
$("btnNext").addEventListener("click", () => { $("clear").hidden = true; newGame(st.level); });
$("btnSound").addEventListener("click", () => { st.sound = !st.sound; save(); render(); });
window.addEventListener("resize", () => game && render());

window.__banchan = { get game() { return game; }, get sel() { return sel; }, st, solve, cleared: 0, tap };

load();
if (game) { render(); say(pick(NAG.start)); } else newGame(st.level);

if ("serviceWorker" in navigator && location.protocol.startsWith("http")) navigator.serviceWorker.register("sw.js").catch(() => {});
