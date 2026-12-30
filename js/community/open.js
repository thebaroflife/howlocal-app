// The door to js/community: loads it the first time it is needed. Without a backend in js/config.js the tab
// stays hidden and nothing is loaded.
const ACCOUNT = "hl.account"; // see cloud.js

export function openCommunity({ config, storage, root, tab, badge, host }) {
  const practice = !!(config && config.practice);
  const on = practice || !!(config && config.url && config.key);
  if (tab) tab.hidden = !on; // none on an older page, right after an update
  let pending = null;

  const door = {
    on,
    current: null, // the Community, once it is loaded
    load() {
      if (!on) return Promise.resolve(null);
      pending ||= start().catch((err) => {
        pending = null; // the next tap tries again
        throw err;
      });
      return pending;
    },
    async show() {
      if (!on) return;
      door.wanted = true;
      try {
        const c = await door.load();
        if (door.wanted) c.show();
      } catch {
        const p = document.createElement("div");
        p.className = "sticker meet-msg";
        p.setAttribute("role", "alert");
        p.textContent = "Meetups need a connection the first time. Check yours, then try again.";
        const again = document.createElement("button");
        again.type = "button";
        again.className = "btn btn--yellow";
        again.textContent = "Try again";
        again.addEventListener("click", () => location.reload()); // a browser may remember that it didn't get a script
        p.append(again);
        const list = document.createElement("div");
        list.className = "meet-list";
        list.append(p);
        root.replaceChildren(list);
      }
    },
    hide() {
      door.wanted = false;
      if (door.current) door.current.hide();
    },
  };

  async function start() {
    const { Community } = await import("./index.js");
    let cloud;
    if (practice) {
      const { Practice, seed } = await import("./practice.js");
      const { loadData } = await import("../geo.js");
      cloud = new Practice({ storage, lively: true, places: (id, lat, lon) => host.findSpot({ id, lat, lon }) });
      await seed(cloud, (await loadData("data/sample-places.json")) || [], host.area() || undefined);
      globalThis.HL_PRACTICE = cloud; // for the tests, and for whoever wants to look around
    } else {
      const { Cloud } = await import("./cloud.js");
      cloud = new Cloud({ url: config.url, key: config.key, storage });
    }
    door.current = new Community({ cloud, host, root, badge });
    return door.current;
  }

  // Somebody with a profile gets the number on the tab from the start, and "Plan a meetup here" is on every spot.
  if (on) {
    const early = () => door.load().then((c) => (practice || storage.get(ACCOUNT) ? c.hello() : null)).catch(() => {});
    if (globalThis.requestIdleCallback) requestIdleCallback(early, { timeout: 4000 });
    else setTimeout(early, 1500);
  }
  return door;
}
