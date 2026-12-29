// Scramjet 1.1.0 can open its database before the tables exist, which breaks the proxy
// until site data is cleared. Always create the tables, and use a fresh database name
// so browsers that are already stuck start clean.
(() => {
  const realOpen = IDBFactory.prototype.open;
  const tables = ["config", "cookies", "redirectTrackers", "referrerPolicies", "publicSuffixList"];

  IDBFactory.prototype.open = function (name, ...rest) {
    if (name !== "$scramjet") return realOpen.call(this, name, ...rest);
    const request = realOpen.call(this, "velora-scramjet", ...rest);
    request.addEventListener("upgradeneeded", () => {
      for (const table of tables) {
        if (!request.result.objectStoreNames.contains(table)) request.result.createObjectStore(table);
      }
    });
    return request;
  };
})();
