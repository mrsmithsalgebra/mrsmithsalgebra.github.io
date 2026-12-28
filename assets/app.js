(() => {
  "use strict";
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const STORE = "velora-v6-data";
  const defaults = [
    { id: "yt", name: "YouTube", url: "https://www.youtube.com", category: "Media", section: "shortcuts", desc: "Videos and creators" },
    { id: "wiki", name: "Wikipedia", url: "https://www.wikipedia.org", category: "Reference", section: "shortcuts", desc: "Explore knowledge" },
    { id: "reddit", name: "Reddit", url: "https://www.reddit.com", category: "Community", section: "shortcuts", desc: "Communities and ideas" },
    { id: "github", name: "GitHub", url: "https://github.com", category: "Tools", section: "shortcuts", desc: "Code and projects" },
    { id: "twitch", name: "Twitch", url: "https://www.twitch.tv", category: "Media", section: "shortcuts", desc: "Live streaming" },
    { id: "ddg", name: "DuckDuckGo", url: "https://duckduckgo.com", category: "Search", section: "shortcuts", desc: "Private search" },
    { id: "imdb", name: "IMDb", url: "https://www.imdb.com", category: "Discovery", section: "movies", desc: "Movie information and discovery" },
    { id: "webtoon", name: "WEBTOON", url: "https://www.webtoons.com", category: "Reading", section: "comics", desc: "Digital comics" },
    { id: "itch", name: "itch.io", url: "https://itch.io/games", category: "Indie", section: "games", desc: "Independent games" }
  ];
  const base = { items: defaults, favorites: [], accent: "violet", compact: false, engine: "scramjet" };
  let state = loadState();
  let currentView = "home";
  let proxyController;
  let proxyConnection;
  let proxyFrame;
  let proxyReady;
  let currentUrl = "";
  const navHistory = [];
  let navIndex = -1;
  let editingId = null;

  function loadState() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORE));
      return saved ? { ...structuredClone(base), ...saved, items: Array.isArray(saved.items) ? saved.items : structuredClone(defaults) } : structuredClone(base);
    } catch { return structuredClone(base); }
  }
  function saveState() { localStorage.setItem(STORE, JSON.stringify(state)); }
  function esc(value = "") { return String(value).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]); }
  function toast(message) {
    const el = $("#toast");
    el.textContent = message;
    el.classList.add("show");
    clearTimeout(toast.timer);
    toast.timer = setTimeout(() => el.classList.remove("show"), 2600);
  }
  function resolveAddress(value) {
    const input = value.trim();
    if (!input) return null;
    try {
      const url = new URL(input);
      if (["http:", "https:"].includes(url.protocol)) return url.href;
    } catch { /* treat as a hostname or search */ }
    if (/^(localhost|[\w-]+(?:\.[\w-]+)+)(:\d+)?(?:[/?#].*)?$/i.test(input)) return `https://${input}`;
    return `https://www.google.com/search?q=${encodeURIComponent(input)}`;
  }
  function setView(view) {
    currentView = view;
    $$(".view").forEach(section => section.classList.toggle("active", section.id === `view-${view}`));
    $$(".nav-item[data-view]").forEach(button => button.classList.toggle("active", button.dataset.view === view));
    $("#sidebar").classList.remove("open");
  }
  function card(item) {
    const fav = state.favorites.includes(item.id);
    return `<article class="library-card" data-item="${esc(item.id)}"><div class="library-card-mark">${esc(item.name.slice(0, 1).toUpperCase())}</div><div class="library-card-info"><b>${esc(item.name)}</b><small>${esc(item.desc || item.url)}</small><span>${esc(item.category)}</span></div><div class="library-card-actions"><button data-fav="${esc(item.id)}" title="Favorite">${fav ? "★" : "☆"}</button><button data-edit="${esc(item.id)}" title="Edit">✎</button><button data-delete="${esc(item.id)}" title="Delete">×</button><button data-open="${esc(item.url)}" title="Open in VELORA">↗</button></div></article>`;
  }
  function render() {
    const shortcuts = state.items.filter(x => x.section === "shortcuts");
    $("#shortcutGrid").innerHTML = shortcuts.map(item => `<button class="shortcut-card" data-open="${esc(item.url)}"><span class="shortcut-icon">${esc(item.name.slice(0, 1).toUpperCase())}</span><b>${esc(item.name)}</b><small>${esc(item.desc)}</small></button>`).join("") + `<button class="shortcut-card add-card" id="addShortcutCard"><span class="shortcut-icon">＋</span><b>Add shortcut</b><small>Customize your home</small></button>`;
    const fill = (selector, section) => { $(selector).innerHTML = state.items.filter(x => x.section === section).map(card).join("") || `<p class="empty-copy">Nothing here yet. Add a destination to get started.</p>`; };
    fill("#movieCards", "movies"); fill("#comicCards", "comics"); fill("#gameCards", "games");
    $("#libraryList").innerHTML = state.items.map(card).join("");
    $("#shortcutCount").textContent = shortcuts.length;
    $("#libraryCount").textContent = state.items.length;
    $("#sidebarEngine").textContent = "SCRAMJET";
    $("#compactToggle").checked = state.compact;
    $("#accentSelect").value = state.accent;
    $$('input[name="engine"]').forEach(input => { input.checked = input.value === "scramjet"; });
    document.documentElement.dataset.accent = state.accent;
    document.body.classList.toggle("compact", state.compact);
    renderShortcutManager();
  }
  function renderShortcutManager() {
    $("#shortcutManager").innerHTML = state.items.filter(x => x.section === "shortcuts").map(x => `<div class="manager-row"><span>${esc(x.name)}</span><button data-edit="${esc(x.id)}">EDIT</button><button data-delete="${esc(x.id)}">×</button></div>`).join("");
  }
  async function ensureProxy() {
    if (proxyReady) return proxyReady;
    proxyReady = (async () => {
      if (!window.isSecureContext || !navigator.serviceWorker) throw new Error("Scramjet requires HTTPS and browser service-worker support. Deploy this site through Cloudflare HTTPS.");
      const healthResponse = await fetch("/health", { cache: "no-store" });
      const health = await healthResponse.json();
      if (!healthResponse.ok || !health.proxyRuntime) throw new Error("The Cloudflare Scramjet container is not ready.");
      if (!health.allowedHostCount) throw new Error("The runtime is online, but DESTINATION_ALLOWLIST is empty. Add authorized hostnames in wrangler.jsonc and redeploy.");
      if (typeof window.$scramjetLoadController !== "function" || !window.BareMux) throw new Error("Scramjet assets did not load. Check the Cloudflare /scram/ and /baremux/ routes.");
      const { ScramjetController } = window.$scramjetLoadController();
      proxyController = new ScramjetController({ files: { wasm: "/scram/scramjet.wasm.wasm", all: "/scram/scramjet.all.js", sync: "/scram/scramjet.sync.js" } });
      await proxyController.init();
      await navigator.serviceWorker.register("/sw.js", { scope: "/" });
      await navigator.serviceWorker.ready;
      proxyConnection = new window.BareMux.BareMuxConnection("/baremux/worker.js");
      const wisp = `${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/wisp/`;
      await proxyConnection.setTransport("/libcurl/index.mjs", [{ websocket: wisp }]);
      return true;
    })().catch(error => { proxyReady = null; throw error; });
    return proxyReady;
  }
  async function navigate(value, addHistory = true) {
    const url = resolveAddress(value);
    if (!url) return;
    $("#proxyStatus").textContent = "Starting Scramjet and connecting to the Cloudflare transport…";
    setView("proxy");
    $("#proxyTitle").textContent = new URL(url).hostname;
    $("#addressInput").value = url;
    try {
      await ensureProxy();
      if (!proxyFrame) {
        proxyFrame = proxyController.createFrame();
        proxyFrame.frame.id = "scramjet-frame";
        proxyFrame.frame.setAttribute("title", "Scramjet browsing session");
        $("#proxyStage").replaceChildren(proxyFrame.frame);
      }
      proxyFrame.go(url);
      currentUrl = url;
      $("#proxyStatus").textContent = "Connected · Scramjet is handling this browsing session.";
      if (addHistory) {
        navHistory.splice(navIndex + 1);
        navHistory.push(url);
        navIndex = navHistory.length - 1;
      }
    } catch (error) {
      $("#proxyStatus").textContent = `Proxy connection failed: ${error.message}`;
      toast("Scramjet could not start. Check the Cloudflare deployment and allowlist.");
      console.error(error);
    }
  }
  function openEditor(item = null, section = "shortcuts") {
    editingId = item?.id || null;
    $("#dialogTitle").textContent = item ? "Edit destination" : "Add destination";
    $("#entryName").value = item?.name || "";
    $("#entryUrl").value = item?.url || "";
    $("#entryCategory").value = item?.category || "General";
    $("#entrySection").value = section;
    $("#entryDialog").showModal();
  }
  function exportData() {
    const blob = new Blob([JSON.stringify({ version: 6, ...state }, null, 2)], { type: "application/json" });
    const link = document.createElement("a"); link.href = URL.createObjectURL(blob); link.download = "velora-v6-backup.json"; link.click(); URL.revokeObjectURL(link.href);
  }
  async function checkBackend() {
    const result = $("#healthResult"); result.textContent = "Checking Cloudflare proxy runtime…";
    try {
      const response = await fetch("/health", { cache: "no-store" });
      const data = await response.json();
      if (!response.ok || !data.ok || !data.proxyRuntime) throw new Error(data.error || `HTTP ${response.status}`);
      result.textContent = data.allowedHostCount
        ? `ONLINE · ${data.engine.toUpperCase()} · ${data.transport} · ${data.allowedHostCount} allowed host patterns`
        : "ONLINE · Scramjet is installed, but no destination hostnames are allowlisted yet.";
      result.classList.add("healthy");
    } catch (error) {
      result.textContent = `OFFLINE · ${error.message}`;
      result.classList.remove("healthy");
    }
  }

  $("#addressForm").addEventListener("submit", event => { event.preventDefault(); navigate($("#addressInput").value); });
  $("#homeSearch").addEventListener("keydown", event => { if (event.key === "Enter") navigate(event.currentTarget.value); });
  $("#menuBtn").addEventListener("click", () => $("#sidebar").classList.toggle("open"));
  $("#quickSettings").addEventListener("click", () => setView("settings"));
  $("#closeProxy").addEventListener("click", () => setView("home"));
  $("#backBtn").addEventListener("click", () => { if (navIndex > 0) { navIndex--; navigate(navHistory[navIndex], false); } });
  $("#forwardBtn").addEventListener("click", () => { if (navIndex < navHistory.length - 1) { navIndex++; navigate(navHistory[navIndex], false); } });
  $("#reloadBtn").addEventListener("click", () => { if (currentUrl) navigate(currentUrl, false); else location.reload(); });
  $("#testBackend").addEventListener("click", checkBackend);
  $("#saveSettings").addEventListener("click", () => { saveState(); toast("Settings saved."); });
  $("#compactToggle").addEventListener("change", event => { state.compact = event.target.checked; saveState(); render(); });
  $("#accentSelect").addEventListener("change", event => { state.accent = event.target.value; saveState(); render(); });
  $("#addShortcut").addEventListener("click", () => openEditor(null, "shortcuts"));
  $("#addEntryBtn").addEventListener("click", () => openEditor());
  $("#exportBtn").addEventListener("click", exportData);
  $("#importBtn").addEventListener("click", () => $("#importFile").click());
  $("#importFile").addEventListener("change", event => {
    const file = event.target.files?.[0]; if (!file) return;
    const reader = new FileReader(); reader.onload = () => { try { const data = JSON.parse(reader.result); if (!Array.isArray(data.items)) throw new Error(); state = { ...structuredClone(base), ...data }; saveState(); render(); toast("Workspace imported."); } catch { toast("That file is not a valid VELORA backup."); } event.target.value = ""; }; reader.readAsText(file);
  });
  $("#resetData").addEventListener("click", () => { if (confirm("Reset all VELORA shortcuts and preferences on this device?")) { state = structuredClone(base); saveState(); render(); toast("Workspace reset."); } });
  $("#entryForm").addEventListener("submit", event => {
    if (event.submitter?.value === "cancel") { editingId = null; return; }
    event.preventDefault();
    const name = $("#entryName").value.trim(); const url = resolveAddress($("#entryUrl").value); const section = $("#entrySection").value;
    if (!name || !url) return toast("Enter a name and valid URL.");
    const item = { id: editingId || `v${Date.now().toString(36)}`, name, url, category: $("#entryCategory").value, section, desc: "Saved destination" };
    if (editingId) state.items = state.items.map(x => x.id === editingId ? item : x); else state.items.push(item);
    saveState(); render(); $("#entryDialog").close(); toast("Destination saved.");
  });
  $("#entryForm").querySelector('[value="cancel"]').addEventListener("click", () => { editingId = null; });
  document.addEventListener("click", event => {
    const view = event.target.closest("[data-view]"); if (view && view.matches(".nav-item")) return setView(view.dataset.view);
    const goButton = event.target.closest("[data-go]"); if (goButton) return setView(goButton.dataset.go);
    if (event.target.closest("#addShortcutCard")) return openEditor(null, "shortcuts");
    const open = event.target.closest("[data-open]"); if (open) return navigate(open.dataset.open);
    const fav = event.target.closest("[data-fav]"); if (fav) { const id = fav.dataset.fav; state.favorites = state.favorites.includes(id) ? state.favorites.filter(x => x !== id) : [...state.favorites, id]; saveState(); render(); return; }
    const edit = event.target.closest("[data-edit]"); if (edit) { const item = state.items.find(x => x.id === edit.dataset.edit); if (item) openEditor(item, item.section); return; }
    const del = event.target.closest("[data-delete]"); if (del) { const item = state.items.find(x => x.id === del.dataset.delete); if (item && confirm(`Remove ${item.name}?`)) { state.items = state.items.filter(x => x.id !== item.id); state.favorites = state.favorites.filter(x => x !== item.id); saveState(); render(); } }
  });
  document.addEventListener("keydown", event => { if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "l") { event.preventDefault(); $("#addressInput").focus(); $("#addressInput").select(); } });
  render();
  if (location.protocol === "https:") checkBackend();
})();
