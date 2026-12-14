// ===== НАСТРОЙКА FIREBASE (необязательно) =====
// Вставьте свой конфиг из консоли Firebase. Если оставить null — будет локальный режим.
const firebaseConfig = null;
/* Пример:
const firebaseConfig = {
  apiKey: "...",
  authDomain: "...",
  projectId: "...",
};
*/

// ===== Состояние =====
const $ = id => document.getElementById(id);
const state = JSON.parse(localStorage.getItem("clicker")) || {
  id: crypto.randomUUID(),
  nick: "",
  score: 0,
  perClick: 1,
  auto: 0,
  upCost: 50,
  autoCost: 100,
};
const save = () => localStorage.setItem("clicker", JSON.stringify(state));

// ===== База данных =====
let db = null, fs = null;
if (firebaseConfig) {
  const app = await import("https://www.gstatic.com/firebasejs/10.12.0/firebase-app.js");
  fs = await import("https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js");
  db = fs.getFirestore(app.initializeApp(firebaseConfig));
}
$("mode").textContent = db
  ? "Глобальный топ (Firebase)"
  : "Локальный режим: подключите Firebase для общего топа";

async function pushScore() {
  if (!state.nick) return;
  if (db) {
    await fs.setDoc(fs.doc(db, "players", state.id),
      { nick: state.nick, score: state.score });
  } else {
    const l = JSON.parse(localStorage.getItem("localTop") || "{}");
    l[state.id] = { nick: state.nick, score: state.score };
    localStorage.setItem("localTop", JSON.stringify(l));
    renderTop(Object.entries(l).map(([id, v]) => ({ id, ...v })));
  }
}

function renderTop(list) {
  list.sort((a, b) => b.score - a.score);
  $("top").innerHTML = list.slice(0, 10).map(p =>
    `<li class="${p.id === state.id ? "me" : ""}">
      <span>${escapeHtml(p.nick)}</span><span>${p.score}</span></li>`
  ).join("") || "<li>Пока никого нет</li>";
}
const escapeHtml = s => s.replace(/[&<>"']/g,
  c => ({ "&": "&", "<": "<", ">": ">", '"': """, "'": "&#39;" }[c]));

if (db) {
  const q = fs.query(fs.collection(db, "players"),
    fs.orderBy("score", "desc"), fs.limit(10));
  fs.onSnapshot(q, snap =>
    renderTop(snap.docs.map(d => ({ id: d.id, ...d.data() }))));
} else {
  const l = JSON.parse(localStorage.getItem("localTop") || "{}");
  renderTop(Object.entries(l).map(([id, v]) => ({ id, ...v })));
}

// ===== Интерфейс =====
function render() {
  $("score").textContent = Math.floor(state.score);
  $("perClick").textContent = state.perClick;
  $("upgradeCost").textContent = state.upCost;
  $("autoCost").textContent = state.autoCost;
  $("upgrade").disabled = state.score < state.upCost;
  $("autoBtn").disabled = state.score < state.autoCost;
  save();
}

// Комбо: быстрые клики дают бонус
let combo = 0, comboTimer;
function addCombo() {
  combo++;
  clearTimeout(comboTimer);
  comboTimer = setTimeout(() => { combo = 0; $("combo").textContent = ""; }, 800);
  $("combo").textContent = combo >= 5 ? `🔥 Комбо x${Math.floor(combo / 5) + 1}` : "";
  return combo >= 5 ? Math.floor(combo / 5) + 1 : 1;
}

function floatText(x, y, text) {
  const el = document.createElement("div");
  el.className = "float";
  el.textContent = text;
  el.style.left = x - 10 + (Math.random() * 40 - 20) + "px";
  el.style.top = y - 20 + "px";
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 900);
}

$("clickBtn").addEventListener("click", e => {
  const mult = addCombo();
  const gain = state.perClick * mult;
  state.score += gain;
  const r = e.clientX ? e : { clientX: innerWidth / 2, clientY: innerHeight / 2 };
  floatText(r.clientX, r.clientY, "+" + gain);
  $("score").classList.add("pop");
  setTimeout(() => $("score").classList.remove("pop"), 100);
  render();
});

$("upgrade").onclick = () => {
  if (state.score < state.upCost) return;
  state.score -= state.upCost;
  state.perClick++;
  state.upCost = Math.floor(state.upCost * 1.6);
  render();
};
$("autoBtn").onclick = () => {
  if (state.score < state.autoCost) return;
  state.score -= state.autoCost;
  state.auto++;
  state.autoCost = Math.floor(state.autoCost * 1.7);
  render();
};

$("nickname").value = state.nick;
$("saveNick").onclick = () => {
  const n = $("nickname").value.trim();
  if (!n) return alert("Введите ник!");
  state.nick = n;
  save(); pushScore();
};

// Автокликер
setInterval(() => { if (state.auto) { state.score += state.auto; render(); } }, 1000);
// Отправка счета раз в 3 секунды (чтобы не превысить лимиты)
setInterval(pushScore, 3000);

render();
