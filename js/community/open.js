// The door to js/community: loads it the first time it is needed. Without a backend in js/config.js its two tabs
// stay hidden and nothing is loaded.
const ACCOUNT = "hl.account"; // see cloud.js
export const EARLY = "hl.early"; // this phone sees the two tabs before everybody does

/** Is there a backend to talk to? One that isn't open yet is there for a phone with an early look only. */
export const isOn = (config, early = false) => !!(config && config.url && config.key && (config.open !== false || early));

/** `meetups` and `feed` are the two tabs: { root, tab, badge } each. */
export function openCommunity({ config, storage, meetups, feed, host }) {
  const practice = !!(config && config.practice);
  const on = practice || isOn(config, !!storage.get(EARLY));
  for (const { tab } of [meetups, feed]) if (tab) tab.hidden = !on; // none on an older page, right after an update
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
    async show(which) {
      if (!on) return;
      door.wanted = which;
      try {
        const c = await door.load();
        if (door.wanted === which) c.show(which);
      } catch {
        const { root } = which === "feed" ? feed : meetups;
        const p = document.createElement("div");
        p.className = "sticker meet-msg";
        p.setAttribute("role", "alert");
        p.textContent = `${which === "feed" ? "The Feed needs" : "Meetups need"} a connection the first time. Check yours, then try again.`;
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
      door.wanted = "";
      if (door.current) door.current.hide();
    },
    // The search moved to another place: the cards there have other reviews.
    moved() {
      if (door.current) door.current.moved();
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
      cloud = new Cloud({ url: config.url, key: config.key, digits: config.digits, storage });
    }
    door.current = new Community({ cloud, host, root: meetups.root, badge: meetups.badge, feed: { root: feed.root, badge: feed.badge } });
    door.current.early = !practice && config.open === false;
    door.current.loadSpots();
    return door.current;
  }

  // Somebody with a profile gets the numbers on the tabs from the start, and the cards say what people think.
  if (on) {
    const early = () => door.load().then((c) => (practice || storage.get(ACCOUNT) ? c.hello() : null)).catch(() => {});
    if (globalThis.requestIdleCallback) requestIdleCallback(early, { timeout: 4000 });
    else setTimeout(early, 1500);
  }
  return door;
}
