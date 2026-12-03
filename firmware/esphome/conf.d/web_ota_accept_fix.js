// ESPHome web UI v3 puts the OTA <input type=file> inside shadow DOM with
// accept="application/octet-stream". On macOS .bin is UTI "MacBinary", so
// those files are greyed out. Walk open shadow roots and loosen accept.
(() => {
  const ACCEPT = ".bin,application/octet-stream,*/*";

  const visit = (root, fn) => {
    fn(root);
    root.querySelectorAll("*").forEach((el) => {
      if (el.shadowRoot) visit(el.shadowRoot, fn);
    });
  };

  const fix = () => {
    visit(document, (root) => {
      root.querySelectorAll('input[type="file"][name="update"]').forEach((el) => {
        if (el.getAttribute("accept") !== ACCEPT) {
          el.setAttribute("accept", ACCEPT);
        }
      });
    });
  };

  fix();
  new MutationObserver(fix).observe(document.documentElement, {
    childList: true,
    subtree: true,
  });
  // Lit / esp-app mounts async; retry a few times after load.
  [100, 500, 1000, 2000, 5000].forEach((ms) => setTimeout(fix, ms));
})();

// The CDN web UI (oi.esphome.io/v3/www.js) opens /events before esp-entity-table
// subscribes, so the one-shot state snapshot is missed. It also drops any state
// event that has no domain, and this firmware's events only send id + name.
// Fill domain from the id prefix and replay the snapshot into the table.
(() => {
  const findTable = () => {
    const visit = (root) => {
      if (!root || !root.querySelector) return null;
      const found = root.querySelector("esp-entity-table");
      if (found) return found;
      for (const el of root.querySelectorAll("*")) {
        if (el.shadowRoot) {
          const inner = visit(el.shadowRoot);
          if (inner) return inner;
        }
      }
      return null;
    };
    return visit(document);
  };

  const withDomain = (ev) => {
    if (!ev || typeof ev.data !== "string") return ev;
    let data;
    try {
      data = JSON.parse(ev.data);
    } catch {
      return ev;
    }
    if (!data || data.domain || typeof data.id !== "string") return ev;
    const dash = data.id.indexOf("-");
    if (dash <= 0) return ev;
    data.domain = data.id.slice(0, dash);
    return new MessageEvent("state", { data: JSON.stringify(data) });
  };

  const replay = (table) => {
    const url = (window.source && window.source.url) || "/events";
    const es = new EventSource(url);
    let idle;
    let saw = false;
    const arm = () => {
      clearTimeout(idle);
      idle = setTimeout(() => es.close(), saw ? 800 : 8000);
    };
    const send = (ev, name) => {
      saw = true;
      arm();
      const fn = table[name];
      if (typeof fn === "function") fn.call(table, ev);
    };
    es.addEventListener("state", (ev) => send(withDomain(ev), "_handleState"));
    es.addEventListener("sorting_group", (ev) => send(ev, "_handleSortingGroup"));
    arm();
  };

  const attach = () => {
    const table = findTable();
    if (!table || table.__pfbDomain || typeof table._handleState !== "function") return;
    table.__pfbDomain = true;
    const orig = table._handleState;
    table._handleState = function (ev) {
      return orig.call(this, withDomain(ev));
    };
    if (window.source) {
      window.source.removeEventListener("state", orig);
      window.source.addEventListener("state", table._handleState);
    }
    replay(table);
  };

  attach();
  new MutationObserver(attach).observe(document.documentElement, {
    childList: true,
    subtree: true,
  });
  [100, 500, 1000, 2000, 5000].forEach((ms) => setTimeout(attach, ms));
})();
