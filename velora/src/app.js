const $ = s => document.querySelector(s);
const base = new URL("./", location.href).pathname;

// Proxy
let ready, frame;
function setup() {
  return ready ||= (async () => {
    const { ScramjetController } = $scramjetLoadController();
    const scramjet = new ScramjetController({
      prefix: base + "scramjet/",
      files: { wasm: base + "scram/scramjet.wasm.wasm", all: base + "scram/scramjet.all.js", sync: base + "scram/scramjet.sync.js" }
    });
    await scramjet.init();
    await navigator.serviceWorker.register(base + "sw.js");
    await navigator.serviceWorker.ready;
    const connection = new BareMux.BareMuxConnection(base + "baremux/worker.js");
    await connection.setTransport(base + "libcurl/index.mjs", [{ wisp: CONFIG.wisp, websocket: CONFIG.wisp }]);
    return scramjet;
  })();
}
function toURL(text) {
  text = text.trim();
  if (/^https?:\/\//i.test(text)) return text;
  if (/^\S+\.[a-z]{2,}(\/\S*)?$/i.test(text)) return "https://" + text;
  return CONFIG.search + encodeURIComponent(text);
}
async function browse(text) {
  $("#status").textContent = "Connecting…";
  try {
    const scramjet = await setup();
    if (!frame) { frame = scramjet.createFrame(); $("#browser").append(frame.frame); }
    $("#browser").hidden = false;
    frame.go(toURL(text));
    $("#status").textContent = "";
  } catch (error) {
    ready = null;
    $("#status").textContent = "The proxy did not start: " + error.message;
  }
}
$("#go").onsubmit = e => { e.preventDefault(); browse($("#address").value); };
$("#close").onclick = () => $("#browser").hidden = true;

// Tiles
function tiles(box, list, action) {
  for (const [name, value] of list) {
    const button = document.createElement("button");
    button.textContent = name;
    button.dataset.letter = name[0];
    button.onclick = () => action(value);
    $(box).append(button);
  }
}
const play = id => $("#player").src = "https://archive.org/embed/" + id;
tiles("#dial", CONFIG.dial, browse);
tiles("#shows", CONFIG.tv, play);
tiles("#books", CONFIG.comics, url => window.open(url, "_blank", "noopener"));

// Snake
const canvas = $("#snake"), g = canvas.getContext("2d");
let timer, snake, dir, food;
const rand = () => Math.floor(Math.random() * 20);
const hits = p => snake.some(s => s + "" === p + "");
function stopSnake() { clearInterval(timer); timer = 0; }
function step() {
  const head = [snake[0][0] + dir[0], snake[0][1] + dir[1]];
  if (head.some(v => v < 0 || v > 19) || hits(head)) {
    stopSnake();
    g.fillStyle = "#fff"; g.font = "24px sans-serif";
    g.fillText("Game over. Score " + (snake.length - 1), 90, 200);
    try { localStorage.veloraBest = Math.max(+localStorage.veloraBest || 0, snake.length - 1); } catch {}
    return;
  }
  snake.unshift(head);
  if (head + "" === food + "") { do food = [rand(), rand()]; while (hits(food)); } else snake.pop();
  g.clearRect(0, 0, 400, 400);
  g.fillStyle = "#ff4fa3"; g.fillRect(food[0] * 20, food[1] * 20, 18, 18);
  g.fillStyle = "#45e0e8"; snake.forEach(p => g.fillRect(p[0] * 20, p[1] * 20, 18, 18));
}
$("#playSnake").onclick = () => {
  stopSnake(); canvas.hidden = false; $("#pad").hidden = true;
  snake = [[10, 10]]; dir = [1, 0]; food = [15, 10];
  timer = setInterval(step, 120);
};
addEventListener("keydown", e => {
  const d = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.key];
  if (!d || !timer) return;
  e.preventDefault();
  if (d[0] !== -dir[0] || d[1] !== -dir[1]) dir = d;
});

// Reaction test
let wait, start = 0;
$("#playReact").onclick = () => {
  stopSnake(); canvas.hidden = true;
  clearTimeout(wait); wait = 0; start = 0;
  const pad = $("#pad");
  pad.hidden = false; pad.className = ""; pad.textContent = "Click to start";
};
$("#pad").onclick = () => {
  const pad = $("#pad");
  if (start) { pad.textContent = Math.round(performance.now() - start) + " ms. Click to retry"; pad.className = ""; start = 0; }
  else if (wait) { clearTimeout(wait); wait = 0; pad.textContent = "Too soon. Click to retry"; }
  else {
    pad.textContent = "Wait for green";
    wait = setTimeout(() => { wait = 0; start = performance.now(); pad.className = "go"; pad.textContent = "Click!"; }, 1000 + Math.random() * 3000);
  }
};

// Tabs
function show() {
  const id = location.hash.slice(1) || "home";
  document.querySelectorAll("section").forEach(s => s.hidden = s.id !== id);
  document.querySelectorAll("nav a").forEach(a => a.toggleAttribute("aria-current", a.hash === "#" + id));
  if (id !== "games") stopSnake();
  if (id === "tv") play(CONFIG.tv[0][1]); else $("#player").src = "about:blank";
}
addEventListener("hashchange", show);
show();
