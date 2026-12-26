import { store, $, esc, clock } from "./utils.js";
import { REGIONS, TIP_TYPES } from "./constants.js";
/* ---------- tilstand ---------- */
const S = {
  center: null,
  gps: null,
  radius: +store.get("radius", 50),
  district: +store.get("district", 201),
  region: store.get("region", "Oslo"),
  pol: [],
  sit: [],
  cam: [],
  atk: [],
  satk: [],
  kp: [],
  /** @type {import('./types.js').LocalTip[]} */
  tips: store
    .get("tips", [])
    .filter((t) => TIP_TYPES.includes(t.type) && Date.now() - t.t < 4 * 3600e3),
  polCat: "Alle",
  veiCat: "Alle",
  camShow: 24,
  status: {},
  planned: store.get("planned", false),
  camMap: store.get("cammap", true),
  follow: store.get("follow", false),
};

const geoCache = store.get("geo", {});

function setStatus(k, st, label, t) {
  S.status[k] = { st, label, t: t || Date.now() };
  $("status").innerHTML = Object.entries(S.status)
    .map(
      ([k, v]) =>
        `<span><i class="dot ${v.st}"></i>${esc(v.label)}${v.st === "ok" ? " " + clock(v.t) : v.st === "err" ? " – feil" : " …"}</span>`,
    )
    .join("");
}

/** Knytter hendelser og tilstand etter at modulene er lastet. */
export function initState() {
  {
    const r = REGIONS.find((r) => r[0] === S.region) || REGIONS[0];
    S.center = [r[1], r[2]];
  }
}

export { S, setStatus, geoCache };
