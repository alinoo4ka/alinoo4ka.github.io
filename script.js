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

// ===== Утилиты =====
const $ = id => document.getElementById(id);

const escapeHtml = s => String(s ?? "").replace(/[&<>"']/g,
  c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

const num = (v, def) => (Number.isFinite(v) ? v : def);

// ===== Состояние (с нормализацией старых/битых данных) =====
const saved = JSON.parse(localStorage.getItem("clicker") || "null");

const state = {
  id: (saved && typeof saved.id === "string" && saved.id) ? saved.id : crypto.randomUUID(),
  nick: (saved && typeof saved.nick === "string") ? saved.nick : "",
  score: num(saved && saved.score, 0),
  perClick: num(saved && saved.perClick, 1),
  auto: num(saved && saved.auto, 0),
  upCost: num(saved && saved.upCost, 50),
  autoCost: num(saved && saved.autoCost, 100),
};

const save = () => localStorage.setItem("clicker", JSON.stringify(state));

// ===== База данных =====
let db = null, fs = null;

try {
  if (firebaseConfig) {
    const app = await import("https://www.gstatic.com/firebasejs/10.12.0/firebase-app.js");
    fs = await import("https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js");
    db = fs.getFirestore(app.initializeApp(firebaseConfig));
  }
} catch (e) {
  console.error("Firebase init failed:", e);
  db = null;
}

$("mode").textContent = db
  ? "Глобальный топ (Firebase)"
  : "Локальный режим: подключите Firebase для общего топа";

// ===== Топ =====
async function pushScore() {
  if (!state.nick) return;
  try {
    if (db) {
      await fs.setDoc(fs.doc(db, "players", state.id),
        { nick: state.nick, score: Math.floor(state.score) });
    } else {
      const l = JSON.parse(localStorage.getItem("localTop") || "{}");
      l[state.id] = { nick: state.nick, score: Math.floor(state.score) };
      localStorage.setItem("localTop", JSON.stringify(l));
      renderTop(Object.entries(l).map(([id, v]) => ({ id, ...v })));
    }
  } catch (e) {
    console.error("pushScore failed:", e);
  }
}

function renderTop(list) {
  list = (list || []).filter(p => p && typeof p.nick === "string");
  list.sort((a, b) => (b.score || 0) - (a.score || 0));

  const ol = $("top");
  if (!ol) return;

  if (list.length === 0) {
    ol.innerHTML = "<li>Пока никого нет</li>";
    return;
  }

  ol.innerHTML = list.slice(0, 10).map(p =>
    `<li class="${p.id === state.id ? "me" : ""}">
      <span>${escapeHtml(p.nick)}</span><span>${Math.floor(p.score || 0)}</span>
    </li>`
  ).join("");
}

// Инициализация топа — обёрнуто в try/catch, чтобы падение не убивало обработчики ниже
try {
  if (db) {
    const q = fs.query(fs.collection(db, "players"),
      fs.orderBy("score", "desc"), fs.limit(10));
    fs.onSnapshot(q, snap =>
      renderTop(snap.docs.map(d => ({ id: d.id, ...d.data() }))),
      err => console.error("onSnapshot failed:", err));
  } else {
    const l = JSON.parse(localStorage.getItem("localTop") || "{}");
    renderTop(Object.entries(l).map(([id, v]) => ({ id, ...v })));
  }
} catch (e) {
  console.error("Top init failed:", e);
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
  comboTimer = setTimeout(() => {
    combo = 0;
    $("combo").textContent = "";
  }, 800);
  $("combo").textContent = combo >= 5 ? `🔥 Комбо x${Math.floor(combo / 5) + 1}` : "";
  return combo >= 5 ? Math.floor(combo / 5) + 1 : 1;
}

function floatText(x, y, text) {
  const el = document.createElement("div");
  el.className = "float";
  el.textContent = text;
  el.style.left = (x - 10 + (Math.random() * 40 - 20)) + "px";
  el.style.top = (y - 20) + "px";
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 900);
}

// ===== Обработчики =====
$("clickBtn").addEventListener("click", e => {
  const mult = addCombo();
  const gain = state.perClick * mult;
  state.score += gain;

  const r = (e.clientX || e.clientY)
    ? e
    : { clientX: innerWidth / 2, clientY: innerHeight / 2 };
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
  save();
  pushScore();
};

// ===== Автокликер =====
setInterval(() => {
  if (state.auto) {
    state.score += state.auto;
    render();
  }
}, 1000);

// Отправка счёта раз в 3 секунды
setInterval(pushScore, 3000);

// ===== Старт =====
render();