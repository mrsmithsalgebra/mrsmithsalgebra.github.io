(() => {
  "use strict";

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

  const STORE = "velora-v6-data";

  const SEARCH = {
    google: "https://www.google.com/search?q=",
    ddg: "https://duckduckgo.com/?q=",
    bing: "https://www.bing.com/search?q=",
    brave: "https://search.brave.com/search?q="
  };

  const SEED = [
    ["movies", "JustWatch", "https://www.justwatch.com"],
    ["movies", "Letterboxd", "https://letterboxd.com"],
    ["movies", "Tubi", "https://tubitv.com"],
    ["comics", "Tapas", "https://tapas.io"],
    ["comics", "Comic Book Plus", "https://comicbookplus.com"],
    ["comics", "xkcd", "https://xkcd.com"]
  ];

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

  const base = {
    items: defaults,
    favorites: [],
    accent: "violet",
    compact: false,
    engine: "scramjet",
    history: [],
    search: "google",
    bg: true,
    cursor: true
  };

  let state = loadState();

  if (!state.seeded) {
    for (const [section, name, url] of SEED) {
      if (!state.items.some(x => x.section === section && x.name === name)) {
        state.items.push({
          id: section + name,
          name,
          url,
          section,
          category: "General",
          desc: new URL(url).hostname
        });
      }
    }
    state.seeded = true;
  }

  let currentView = "home";
  let proxyController;
  let proxyConnection;
  let proxyReady;
  let tabs = [];
  let tab;
  let editingId = null;

  function loadState() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORE));
      return saved
        ? {
            ...structuredClone(base),
            ...saved,
            items: Array.isArray(saved.items)
              ? saved.items
              : structuredClone(defaults)
          }
        : structuredClone(base);
    } catch {
      return structuredClone(base);
    }
  }

  function saveState() {
    localStorage.setItem(STORE, JSON.stringify(state));
  }

  function esc(value = "") {
    return String(value).replace(/[&<>"']/g, c => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    })[c]);
  }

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
    } catch {}

    if (/^(localhost|[\w-]+(?:\.[\w-]+)+)(:\d+)?(?:[/?#].*)?$/i.test(input)) {
      return `https://${input}`;
    }

    return `${SEARCH[state.search] || SEARCH.google}${encodeURIComponent(input)}`;
  }

  function setView(view) {
    currentView = view;

    $$(".view").forEach(section =>
      section.classList.toggle(
        "active",
        section.id === ($(`#view-${view}`)
          ? `view-${view}`
          : `view-frame-${view}`)
      )
    );

    $$(".nav-item[data-view]").forEach(button =>
      button.classList.toggle("active", button.dataset.view === view)
    );

    $("#sidebar").classList.remove("open");
    syncAddressBar();
  }

  // On the games list the address bar searches games
  function syncAddressBar() {
    const input = $("#addressInput");
    const games = currentView === "games";
    input.placeholder = games ? "Search games" : "Search the web or enter an address";
    input.value = games ? $("#gamesSearch").value : tab?.url || "";
  }

  function card(item) {
    const fav = state.favorites.includes(item.id);

    return `
      <article class="library-card" data-item="${esc(item.id)}">
        <div class="library-card-mark">
          ${esc(item.name.slice(0, 1).toUpperCase())}
        </div>
        <div class="library-card-info">
          <b>${esc(item.name)}</b>
          <small>${esc(item.desc || item.url)}</small>
          <span>${esc(item.category)}</span>
        </div>
        <div class="library-card-actions">
          <button data-fav="${esc(item.id)}">${fav ? "★" : "☆"}</button>
          <button data-edit="${esc(item.id)}">✎</button>
          <button data-delete="${esc(item.id)}">×</button>
          <button data-open="${esc(item.url)}">↗</button>
        </div>
      </article>
    `;
  }

  function render() {
    const shortcuts = state.items.filter(x => x.section === "shortcuts");

    $("#shortcutGrid").innerHTML =
      shortcuts.map(item => `
        <button class="shortcut-card" data-open="${esc(item.url)}">
          <span class="shortcut-icon">${esc(item.name.slice(0, 1).toUpperCase())}</span>
          <b>${esc(item.name)}</b>
          <small>${esc(item.desc)}</small>
        </button>
      `).join("") +
      `
        <button class="shortcut-card add-card" id="addShortcutCard">
          <span class="shortcut-icon">＋</span>
          <b>Add shortcut</b>
          <small>Customize your home</small>
        </button>
      `;

    const fill = (selector, section) => {
      if ($(selector)) {
        $(selector).innerHTML =
          state.items.filter(x => x.section === section).map(card).join("") ||
          `<p class="empty-copy">Nothing here yet. Add a destination to get started.</p>`;
      }
    };

    fill("#movieCards", "movies");
    fill("#comicCards", "comics");

    if ($("#gameCards")) $("#gameCards").innerHTML = "";

    $("#libraryList").innerHTML = state.items.map(card).join("");
    $("#shortcutCount").textContent = shortcuts.length;
    $("#libraryCount").textContent = state.items.length;
    $("#sidebarEngine").textContent = "SCRAMJET";
    $("#compactToggle").checked = state.compact;
    $("#accentSelect").value = state.accent;

    $$('input[name="engine"]').forEach(input => {
      input.checked = input.value === "scramjet";
    });

    document.documentElement.dataset.accent = state.accent;
    document.body.classList.toggle("compact", state.compact);

    renderShortcutManager();
    renderExtras();
  }

  function renderShortcutManager() {
    $("#shortcutManager").innerHTML =
      state.items.filter(x => x.section === "shortcuts").map(x => `
        <div class="manager-row">
          <span>${esc(x.name)}</span>
          <button data-edit="${esc(x.id)}">EDIT</button>
          <button data-delete="${esc(x.id)}">×</button>
        </div>
      `).join("");
  }

  const sleep = ms => new Promise(done => setTimeout(done, ms));

  function withTimeout(promise, ms) {
    return Promise.race([
      promise,
      sleep(ms).then(() => { throw new Error("timed out"); })
    ]);
  }

  async function connectTransport() {
    const base = new URL("./", location.href).pathname;

    proxyConnection ||= new window.BareMux.BareMuxConnection(
      base + "baremux/worker.js"
    );

    await withTimeout(proxyConnection.setTransport(
      base + "libcurl/index.mjs",
      [{ wisp: CONFIG.wisp, websocket: CONFIG.wisp }]
    ), 10000);
  }

  async function startProxy() {
    const base = new URL("./", location.href).pathname;
    const { ScramjetController } = window.$scramjetLoadController();

    proxyController = new ScramjetController({
      prefix: base + "scramjet/",
      files: {
        wasm: base + "scram/scramjet.wasm.wasm",
        all: base + "scram/scramjet.all.js",
        sync: base + "scram/scramjet.sync.js"
      }
    });

    await proxyController.init();
    await navigator.serviceWorker.register(base + "sw.js", { updateViaCache: "none" });
    await navigator.serviceWorker.ready;

    // On a first visit, give the worker a moment to take control of the page
    if (!navigator.serviceWorker.controller) {
      await Promise.race([
        new Promise(done => navigator.serviceWorker.addEventListener(
          "controllerchange", done, { once: true }
        )),
        sleep(3000)
      ]);
    }

    await connectTransport();
  }

  // Try three times before giving up
  function ensureProxy() {
    proxyReady ||= (async () => {
      for (let attempt = 1; ; attempt++) {
        try {
          await withTimeout(startProxy(), 20000);
          return true;
        } catch (error) {
          if (attempt === 3) throw error;
          console.warn("Proxy start failed, trying again:", error);
          await sleep(attempt * 1000);
        }
      }
    })().catch(error => {
      proxyReady = null;
      throw error;
    });

    return proxyReady;
  }

  // Scramjet shows its own error page when a load fails: retry it automatically
  async function retryIfFailed(t) {
    let doc;
    try { doc = t.frame.frame.contentDocument; } catch { return; }
    if (!doc?.body || doc.URL === "about:blank") return;

    if (!doc.getElementById("errorTrace")) {
      t.retries = 0;
      $("#proxyStatus").textContent = "";
      return;
    }

    if (t.retries >= 2) {
      $("#proxyStatus").textContent =
        "Still not loading. Press ↻ to try again, or use Settings → Test connection.";
      return;
    }

    const attempt = ++t.retries;
    const shown = doc.getElementById("fetchedURL")?.textContent || "";
    const url = /^https?:/.test(shown) && !shown.startsWith(location.origin)
      ? shown
      : t.url;

    $("#proxyStatus").textContent = "Retrying…";
    await sleep(attempt * 1000);

    // Second retry also reconnects to the relay server
    if (attempt === 2) await connectTransport().catch(console.warn);

    // Skip if the tab was closed or moved on while waiting
    if (tabs.includes(t) && t.frame.frame.contentDocument === doc) {
      t.loading = url === t.url;
      t.frame.go(url);
    }
  }

  const newTab = () => ({
    title: "New tab",
    url: "",
    hist: [],
    i: -1,
    frame: null
  });

  function drawTabs() {
    $(".tab-strip").innerHTML =
      tabs.map((t, i) => `
        <div class="tab${t === tab ? " active-tab" : ""}" data-tab="${i}">
          <span>${esc(t.title)}</span>
          <button data-close="${i}" aria-label="Close tab">×</button>
        </div>
      `).join("") +
      `<button class="new-tab" aria-label="New tab">＋</button>`;

    syncAddressBar();

    $("#starBtn").textContent =
      state.items.some(x =>
        x.url === tab.url && state.favorites.includes(x.id)
      ) ? "★" : "☆";

    $("#backBtn").disabled = tab.url ? tab.i < 1 : tab.i < 0;
    $("#forwardBtn").disabled = tab.i >= tab.hist.length - 1;
  }

  function showTab(t) {
    tab = t;

    $$("#proxyStage iframe").forEach(f => {
      f.hidden = f !== t.frame?.frame;
    });

    setView(t.url ? "proxy" : "home");
    drawTabs();
  }

  function addTab() {
    tabs.push(newTab());
    showTab(tabs.at(-1));
  }

  function closeTab(i) {
    const [gone] = tabs.splice(i, 1);
    gone.frame?.frame.remove();

    if (!tabs.length) return addTab();

    showTab(
      gone === tab
        ? tabs[Math.min(i, tabs.length - 1)]
        : tab
    );
  }

  function addRecent(url) {
    if (state.keepHistory === false) return;

    state.history = [
      url,
      ...state.history.filter(u => u !== url)
    ].slice(0, 30);

    saveState();
    renderExtras();
  }

  function renderExtras() {
    $("#favBar").innerHTML =
      state.items.filter(x => state.favorites.includes(x.id))
        .map(x => `<button data-open="${esc(x.url)}">★ ${esc(x.name)}</button>`)
        .join("") || "Press ☆ on a page to add it here.";

    $("#historyList").innerHTML =
      state.history.map(u => `<button data-open="${esc(u)}">${esc(u)}</button>`)
        .join("") || "No history yet.";

    $("#searchSelect").value = state.search;
    $("#bgToggle").checked = state.bg;
    $("#histToggle").checked = state.keepHistory !== false;
    $("#curToggle").checked = state.cursor;

    document.body.classList.toggle("no-bg", !state.bg);

    document.documentElement.classList.toggle(
      "v-cur",
      state.cursor && matchMedia("(pointer:fine)").matches
    );

    if (tab) drawTabs();
  }

  async function navigate(value, addHistory = true) {
    let url = resolveAddress(value);
    if (!url) return;

    url = new URL(url).href;

    const t = tab;

    t.url = url;
    t.title = new URL(url).hostname.replace("www.", "");

    if (addHistory) {
      t.hist.splice(t.i + 1);
      t.hist.push(url);
      t.i = t.hist.length - 1;
      addRecent(url);
    }

    $("#homeSearch").value = "";
    showTab(t);
    $("#proxyStatus").textContent = "Loading…";

    try {
      await ensureProxy();

      if (!tabs.includes(t)) return;

      if (!t.frame) {
        t.frame = proxyController.createFrame();
        t.frame.frame.title = "Browsing session";
        t.frame.frame.hidden = t !== tab;

        t.frame.addEventListener("urlchange", e => {
          const u = String(e.url || "");
          const first = t.loading;

          t.loading = false;

          if (!/^https?:/.test(u) || u === t.url) return;

          if (first) {
            t.hist[t.i] = u;
          } else {
            t.hist.splice(t.i + 1);
            t.hist.push(u);
            t.i++;
          }

          t.url = u;
          t.title = new URL(u).hostname.replace("www.", "");
          addRecent(u);
        });

        t.frame.frame.addEventListener("load", () => retryIfFailed(t));

        $("#proxyStage").append(t.frame.frame);
      }

      t.loading = true;
      t.retries = 0;
      t.frame.go(t.url);
      $("#proxyStatus").textContent = "";

    } catch (error) {
      $("#proxyStatus").textContent =
        `Could not connect: ${error.message}`;

      console.error(error);
    }
  }

  function openEditor(item = null, section = "shortcuts") {
    editingId = item?.id || null;

    $("#dialogTitle").textContent =
      item ? "Edit destination" : "Add destination";

    $("#entryName").value = item?.name || "";
    $("#entryUrl").value = item?.url || "";
    $("#entryCategory").value = item?.category || "General";
    $("#entrySection").value = section;

    $("#entryDialog").showModal();
  }

  function exportData() {
    const blob = new Blob(
      [JSON.stringify({ version: 6, ...state }, null, 2)],
      { type: "application/json" }
    );

    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = "velora-v6-backup.json";
    link.click();

    URL.revokeObjectURL(link.href);
  }

  function checkBackend() {
    const result = $("#healthResult");
    result.textContent = "Checking relay…";

    const socket = new WebSocket(CONFIG.wisp);

    socket.onopen = () => {
      result.textContent = "ONLINE · relay reachable";
      result.classList.add("healthy");
      socket.close();
    };

    socket.onerror = () => {
      result.textContent = "OFFLINE · relay not reachable";
      result.classList.remove("healthy");
    };
  }

  // GAMES SYSTEM

  let gameCatalog = [];
  let activeGame = null;

  let iconWatcher;

  function watchIcons() {
    iconWatcher?.disconnect();
    iconWatcher = new IntersectionObserver(entries => {
      const incoming = [];

      for (const { target, isIntersecting } of entries) {
        const img = target.querySelector("img");

        if (!isIntersecting) {
          img.style.opacity = 0;
          img.removeAttribute("src");
        } else if (!img.hasAttribute("src")) {
          img.src = img.dataset.src;
          incoming.push(img);
        }
      }

      // Reveal the batch in one go (never wait more than 1.5s for a slow one)
      Promise.race([
        Promise.allSettled(incoming.map(img => img.decode())),
        sleep(1500)
      ]).then(() => incoming.forEach(img => { img.style.opacity = 1; }));
    }, { root: $(".main"), rootMargin: "900px 0px" });

    $$("#gameCards .game-cover").forEach(cover => iconWatcher.observe(cover));
  }

  function renderGameGrid(query = "") {
    const q = query.trim().toLocaleLowerCase();

    const matches = gameCatalog.filter(game =>
      !q || game.name.toLocaleLowerCase().includes(q)
    );

    $("#gamesCount").textContent =
      `${matches.length.toLocaleString()} GAMES` +
      (q
        ? ` · FILTERED FROM ${gameCatalog.length.toLocaleString()}`
        : " IN THE LIBRARY");

    $("#gamesEmpty").hidden = matches.length !== 0;

    $("#gameCards").innerHTML = matches.map(game => `
      <button
        class="game-tile"
        type="button"
        data-play="${gameCatalog.indexOf(game)}"
        aria-label="Play ${esc(game.name)}"
      >
        <span class="game-cover">
          <img
            data-src="${esc(game.icon)}"
            alt=""
            decoding="async"
            style="opacity:0"
          >
          <span class="game-play-mark">▶</span>
        </span>
        <span class="game-title">${esc(game.name)}</span>
      </button>
    `).join("");

    watchIcons();
  }

  async function loadGameCatalog() {
    const count = $("#gamesCount");

    try {
      const response = await fetch(
        new URL("./games/velora-catalog.json", document.baseURI)
      );

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      gameCatalog = await response.json();
      renderGameGrid();

    } catch (error) {
      count.textContent =
        "Game library could not load. Check that the games and icons folders are in the site root.";

      console.error("VELORA game catalog:", error);
    }
  }

  function launchGame(index) {
    const game = gameCatalog[index];
    if (!game) return;

    activeGame = game;

    $("#playingTitle").textContent = game.name;

    $("#gameFrame").src =
      `./games/${encodeURIComponent(game.file).replaceAll("%2F", "/")}`;

    setView("game");
  }

  function closeGame() {
    $("#gameFrame").src = "about:blank";
    activeGame = null;
    setView("games");
  }

  // EVENT LISTENERS

  $("#addressForm").addEventListener("submit", event => {
    event.preventDefault();
    if (currentView === "games") return;
    navigate($("#addressInput").value);
  });

  $("#homeSearch").addEventListener("keydown", event => {
    if (event.key === "Enter") {
      navigate(event.currentTarget.value);
    }
  });

  $("#menuBtn").addEventListener("click", () =>
    $("#sidebar").classList.toggle("open")
  );

  $("#quickSettings").addEventListener("click", () =>
    setView("settings")
  );

  $("#closeProxy").addEventListener("click", () =>
    setView("home")
  );

  $(".games-search").style.display = "none";

  $("#addressInput").addEventListener("input", event => {
    if (currentView !== "games") return;
    $("#gamesSearch").value = event.target.value;
    renderGameGrid(event.target.value);
    $(".main").scrollTop = 0;
  });

  $("#gameBack").addEventListener("click", closeGame);

  $("#gameFullscreen").addEventListener("click", async () => {
    const frame = $("#gameFrame");

    try {
      if (!document.fullscreenElement) {
        await frame.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      toast("Fullscreen is not available in this browser.");
    }
  });

  $("#testBackend").addEventListener("click", checkBackend);

  $("#compactToggle").addEventListener("change", event => {
    state.compact = event.target.checked;
    saveState();
    render();
  });

  $("#accentSelect").addEventListener("change", event => {
    state.accent = event.target.value;
    saveState();
    render();
  });

  $("#addShortcut").addEventListener("click", () =>
    openEditor(null, "shortcuts")
  );

  $("#addEntryBtn").addEventListener("click", () =>
    openEditor()
  );

  $("#exportBtn").addEventListener("click", exportData);

  $("#importBtn").addEventListener("click", () =>
    $("#importFile").click()
  );

  $("#importFile").addEventListener("change", event => {
    const file = event.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();

    reader.onload = () => {
      try {
        const data = JSON.parse(reader.result);

        if (!Array.isArray(data.items)) throw new Error();

        state = { ...structuredClone(base), ...data };

        saveState();
        render();
        toast("Workspace imported.");

      } catch {
        toast("That file is not a valid VELORA backup.");
      }

      event.target.value = "";
    };

    reader.readAsText(file);
  });

  $("#resetData").addEventListener("click", () => {
    if (confirm("Reset all VELORA shortcuts and preferences on this device?")) {
      state = structuredClone(base);
      saveState();
      render();
      toast("Workspace reset.");
    }
  });

  $("#entryForm").addEventListener("submit", event => {
    if (event.submitter?.value === "cancel") {
      editingId = null;
      return;
    }

    event.preventDefault();

    const name = $("#entryName").value.trim();
    const url = resolveAddress($("#entryUrl").value);
    const section = $("#entrySection").value;

    if (!name || !url) {
      return toast("Enter a name and valid URL.");
    }

    const item = {
      id: editingId || `v${Date.now().toString(36)}`,
      name,
      url,
      category: $("#entryCategory").value,
      section,
      desc: "Saved destination"
    };

    if (editingId) {
      state.items = state.items.map(x =>
        x.id === editingId ? item : x
      );
    } else {
      state.items.push(item);
    }

    saveState();
    render();

    $("#entryDialog").close();
    toast("Destination saved.");
  });

  $("#entryForm")
    .querySelector('[value="cancel"]')
    .addEventListener("click", () => {
      editingId = null;
    });

  $("#backBtn").addEventListener("click", () => {
    if (!tab.url && tab.i >= 0) {
      navigate(tab.hist[tab.i], false);
    } else if (tab.i > 0) {
      navigate(tab.hist[--tab.i], false);
    }
  });

  $("#forwardBtn").addEventListener("click", () => {
    if (tab.i < tab.hist.length - 1) {
      navigate(tab.hist[++tab.i], false);
    }
  });

  $("#reloadBtn").addEventListener("click", () => {
    if (tab.url) {
      navigate(tab.url, false);
    } else {
      location.reload();
    }
  });

  $("#homeBtn").addEventListener("click", () => {
    tab.url = "";
    tab.title = "New tab";
    showTab(tab);
  });

  $("#starBtn").addEventListener("click", () => {
    if (!tab.url) return toast("Open a page first.");

    let item = state.items.find(x => x.url === tab.url);

    if (item && state.favorites.includes(item.id)) {
      state.favorites = state.favorites.filter(id => id !== item.id);

      if (item.section === "bookmarks") {
        state.items = state.items.filter(x => x !== item);
      }

    } else {
      if (!item) {
        state.items.push(item = {
          id: `v${Date.now().toString(36)}`,
          name: tab.title,
          url: tab.url,
          section: "bookmarks",
          category: "General",
          desc: tab.url
        });
      }

      state.favorites.push(item.id);
    }

    saveState();
    render();
  });

  for (const [id, key] of [
    ["#searchSelect", "search"],
    ["#bgToggle", "bg"],
    ["#histToggle", "keepHistory"],
    ["#curToggle", "cursor"]
  ]) {
    $(id).addEventListener("change", e => {
      state[key] =
        e.target.type === "checkbox"
          ? e.target.checked
          : e.target.value;

      saveState();
      render();
    });
  }

  $("#clearHistory").addEventListener("click", () => {
    state.history = [];
    saveState();
    render();
  });

  document.addEventListener("keydown", e => {
    if (e.altKey && e.code === "KeyT") {
      e.preventDefault();
      addTab();
    }

    if (e.altKey && e.code === "KeyW") {
      e.preventDefault();
      closeTab(tabs.indexOf(tab));
    }
  });

  document.addEventListener("click", event => {
    const play = event.target.closest("[data-play]");
    if (play) return launchGame(Number(play.dataset.play));

    const x = event.target.closest("[data-close]");
    if (x) return closeTab(+x.dataset.close);

    const t = event.target.closest("[data-tab]");
    if (t) return showTab(tabs[+t.dataset.tab]);

    if (event.target.closest(".new-tab")) {
      return addTab();
    }

    const add = event.target.closest("[data-add]");
    if (add) return openEditor(null, add.dataset.add);

    const view = event.target.closest("[data-view]");
    if (view && view.matches(".nav-item")) {
      return setView(view.dataset.view);
    }

    const goButton = event.target.closest("[data-go]");
    if (goButton) return setView(goButton.dataset.go);

    if (event.target.closest("#addShortcutCard")) {
      return openEditor(null, "shortcuts");
    }

    const open = event.target.closest("[data-open]");
    if (open) return navigate(open.dataset.open);

    const fav = event.target.closest("[data-fav]");
    if (fav) {
      const id = fav.dataset.fav;

      state.favorites = state.favorites.includes(id)
        ? state.favorites.filter(x => x !== id)
        : [...state.favorites, id];

      saveState();
      render();
      return;
    }

    const edit = event.target.closest("[data-edit]");
    if (edit) {
      const item = state.items.find(x => x.id === edit.dataset.edit);
      if (item) openEditor(item, item.section);
      return;
    }

    const del = event.target.closest("[data-delete]");
    if (del) {
      const item = state.items.find(x => x.id === del.dataset.delete);

      if (item && confirm(`Remove ${item.name}?`)) {
        state.items = state.items.filter(x => x.id !== item.id);
        state.favorites = state.favorites.filter(x => x !== item.id);

        saveState();
        render();
      }
    }
  });

  document.addEventListener("keydown", event => {
    if (
      (event.ctrlKey || event.metaKey) &&
      event.key.toLowerCase() === "l"
    ) {
      event.preventDefault();
      $("#addressInput").focus();
      $("#addressInput").select();
    }
  });

  render();
  loadGameCatalog();
  addTab();

  if (location.protocol === "https:") {
    checkBackend();
    // Start the proxy early so the first page opens faster
    if ("serviceWorker" in navigator) ensureProxy().catch(console.warn);
  }

})();