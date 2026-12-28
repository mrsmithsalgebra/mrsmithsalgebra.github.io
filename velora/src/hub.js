// Home page widgets
document.querySelectorAll("[data-play]").forEach(card => card.onclick = () => {
  location.hash = "games";
  setTimeout(() => $("#" + card.dataset.play).click());
});

function tick() {
  const now = new Date();
  $("#clock").textContent = now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  $("#date").textContent = now.toLocaleDateString([], { weekday: "long", month: "long", day: "numeric" });
  try { $("#best").textContent = localStorage.veloraBest || 0; } catch {}
}
tick();
setInterval(tick, 1000);

const themes = [["Crimson", "#ff2d6b", "#8b5cff"], ["Cyan", "#22e4ff", "#3b6bff"], ["Lime", "#8dff3a", "#00c2a8"], ["Gold", "#ffc12e", "#ff5a36"]];
function setTheme([name, a, b]) {
  document.documentElement.style.setProperty("--accent", a);
  document.documentElement.style.setProperty("--accent2", b);
  try { localStorage.veloraTheme = name; } catch {}
}
for (const theme of themes) {
  const button = document.createElement("button");
  button.style.background = theme[1];
  button.title = theme[0];
  button.setAttribute("aria-label", theme[0] + " theme");
  button.onclick = () => setTheme(theme);
  $("#themes").append(button);
  try { if (localStorage.veloraTheme === theme[0]) setTheme(theme); } catch {}
}

const graph = $("#graph").getContext("2d"), samples = [];
let frames = 0, last = performance.now();
requestAnimationFrame(function count(time) {
  frames++;
  if (time - last >= 500) {
    const fps = Math.round(frames * 1000 / (time - last));
    $("#fps").textContent = fps;
    samples.push(fps);
    if (samples.length > 22) samples.shift();
    graph.clearRect(0, 0, 220, 50);
    graph.fillStyle = getComputedStyle(document.documentElement).getPropertyValue("--accent");
    samples.forEach((v, i) => { const h = Math.min(v / 144, 1) * 50; graph.fillRect(i * 10, 50 - h, 7, h); });
    frames = 0;
    last = time;
  }
  requestAnimationFrame(count);
});
