import { CTRL_RE, DISTRICTS, POL_API, POL_CATS } from "../constants.js";
import { S, setStatus, geoCache } from "../state.js";
import { jfetch, getJSON } from "./http.js";
import { $, esc, clock, ago, km, store } from "../utils.js";
import { dC, G } from "../map.js";
import { renderKtrl, renderSummary } from "../ui/summary.js";
import { controlsEnabled } from "../config.js";

export function visiblePolice() {
  return S.pol.filter((t) => controlsEnabled() || !isCtrl(t));
}

const polText = (t) => (t.messages || []).map((m) => m.text).join(" ");

const isCtrl = (t) => CTRL_RE.test(polText(t));

/* Politiloggen: prøv direkte først. Blokkerer nettleseren det, brukes en kopi som GitHub henter hvert 5. minutt. */
const POL_MIRROR =
  "https://raw.githubusercontent.com/ilievskism/veikontroll-live/data/politi.json";

const normD = (s) =>
  String(s || "")
    .toLowerCase()
    .replace(/politidistrikt/g, "")
    .replace(/[\s\-]/g, "");

function inDistrict(t) {
  if (!S.district) return true;
  if (t.districtId != null) return +t.districtId === S.district;
  const d = DISTRICTS.find((x) => x[0] === S.district);
  return d ? normD(t.district) === normD(d[1]) : true;
}

let polMode = null;
// "direct" eller "mirror"
async function polDirect() {
  let u =
    POL_API +
    "/messagethreads?Take=150&Skip=0&TimeSpanType=LastDay&SortByEnum=LastMessageOn" +
    (S.district ? "&DistrictIds=" + S.district : "") +
    "&_t=" +
    Date.now();
  const ctl = new AbortController();
  const tm = setTimeout(() => ctl.abort(), 9000);
  try {
    const r = await jfetch(u, {
      signal: ctl.signal,
      headers: { Accept: "application/json" },
    });
    if (!r.ok) throw new Error("HTTP " + r.status);
    const j = await r.json();
    return { list: j.messageThreads || [], when: Date.now() };
  } finally {
    clearTimeout(tm);
  }
}

async function polMirror() {
  const r = await fetch(POL_MIRROR + "?_t=" + Date.now(), {
    cache: "no-store",
  });
  if (!r.ok) throw new Error("HTTP " + r.status);
  const j = await r.json();
  return {
    list: (j.messageThreads || []).filter(inDistrict),
    when: new Date(j.updated).getTime(),
  };
}

async function loadPol() {
  setStatus("pol", "load", "Politi");
  const order =
    polMode === "mirror" ? [polMirror, polDirect] : [polDirect, polMirror];
  let res = null,
    err = null;
  for (const fn of order) {
    try {
      res = await fn();
      polMode = fn === polMirror ? "mirror" : "direct";
      break;
    } catch (e) {
      err = e;
    }
  }
  if (!res) {
    setStatus("pol", "err", "Politi");
    $("polList").innerHTML =
      `<div class="card err">Kunne ikke hente Politiloggen (${esc(err && err.message)}). Prøver igjen om ett minutt.</div>`;
    return;
  }
  S.pol = res.list
    .slice()
    .sort((a, b) => new Date(b.lastMessageOn) - new Date(a.lastMessageOn));
  setStatus("pol", "ok", "Politi", res.when);
  $("polTime").textContent =
    (polMode === "mirror" ? "Hentet " : "Oppdatert ") +
    clock(res.when) +
    (polMode === "mirror" ? " (oppdateres ca. hvert 5. min)" : "");
  renderPol();
  geocodePol();
}

function polFiltered() {
  return visiblePolice().filter((t) =>
    S.polCat === "Alle"
      ? true
      : S.polCat === "Kontroller"
        ? isCtrl(t)
        : t.category === S.polCat,
  );
}

function polCard(t) {
  const hot = isCtrl(t),
    ms = (t.messages || [])
      .slice()
      .sort((a, b) => new Date(a.createdOn) - new Date(b.createdOn));
  const c =
    t.category === "Trafikk"
      ? "var(--pol)"
      : t.category === "Ulykke"
        ? "var(--red)"
        : "var(--mut)";
  const g = geoCache[geoKey(t)];
  return `<article class="card${hot ? " hot" : ""}"><div class="crow"><span class="tag" style="--c:${c}">${esc(t.category)}</span>
  ${hot ? '<span class="tag" style="--c:var(--red)">Kontroll</span>' : ""}<b>${esc(t.municipality)}${t.area ? ", " + esc(t.area) : ""}</b><span class="t">${esc(ago(t.lastMessageOn))}</span></div>
  ${ms.map((m) => `<div class="msg"><span class="t">${esc(clock(m.createdOn))}</span>${esc(m.text)}</div>`).join("")}
  <div class="foot"><span>${esc(t.district)}</span><span>${t.isActive ? "Pågår" : "Avsluttet"}</span>${g && g.ok ? `<span>ca. ${km(dC(g.lat, g.lon))} unna</span>` : ""}</div></article>`;
}

function renderPol() {
  const list = polFiltered();
  $("polList").innerHTML = list.length
    ? list.map(polCard).join("")
    : `<div class="empty">Ingen meldinger i denne kategorien siste døgn.</div>`;
  const n = visiblePolice().filter((t) => t.isActive).length;
  const c = $("cPol");
  c.hidden = !n;
  c.textContent = n;
  drawPolMap();
  renderKtrl();
  renderSummary();
}

const geoKey = (t) => (t.area || "") + "|" + (t.municipality || "");

let geoBusy = false;

async function geocodePol() {
  if (geoBusy) return;
  geoBusy = true;
  const todo = S.pol
    .slice(0, 80)
    .filter((t) => t.municipality && !geoCache[geoKey(t)]);
  for (const t of todo) {
    const tries = [];
    if (t.area)
      tries.push(
        "sok=" +
          encodeURIComponent(t.area) +
          "&kommunenavn=" +
          encodeURIComponent(t.municipality),
      );
    tries.push("sok=" + encodeURIComponent(t.municipality));
    let hit = null;
    for (const q of tries) {
      try {
        const j = await getJSON(
          "https://ws.geonorge.no/stedsnavn/v1/navn?" +
            q +
            "&treffPerSide=1&utkoordsys=4258",
          12000,
        );
        const p = j.navn && j.navn[0] && j.navn[0].representasjonspunkt;
        if (p) {
          hit = {
            ok: 1,
            lat: p.nord,
            lon: p["øst"],
            approx: q === tries[tries.length - 1] && !!t.area,
          };
          break;
        }
      } catch (e) {}
    }
    geoCache[geoKey(t)] = hit || { ok: 0 };
  }
  store.set("geo", geoCache);
  geoBusy = false;
  drawPolMap();
  renderKtrl();
}

function drawPolMap() {
  G.pol.clearLayers();
  for (const t of visiblePolice()) {
    const g = geoCache[geoKey(t)];
    if (!g || !g.ok) continue;
    const hot = isCtrl(t);
    const last = (t.messages || []).slice(-1)[0];
    G.pol.pt(
      g.lat,
      g.lon,
      {
        radius: hot ? 9 : 7,
        color: hot ? "#e8251a" : "#fff",
        weight: 2,
        fillColor: "#3d8bff",
        fillOpacity: t.isActive ? 0.95 : 0.4,
      },
      `<b>${esc(t.category)}: ${esc(t.municipality)}${t.area ? ", " + esc(t.area) : ""}</b><br><span style="color:#8d99a5">${esc(ago(t.lastMessageOn))}${g.approx ? " · omtrentlig plassering" : ""}</span><br>${esc(last ? last.text : "")}`,
    );
  }
  G.pol.flush();
}

/** Knytter hendelser og tilstand etter at modulene er lastet. */
export function initDataPolice() {
  /* ---------- POLITI ---------- */
  $("polChips").innerHTML = POL_CATS.map(
    (c) =>
      `<button class="chip${c === S.polCat ? " on" : ""}" data-c="${esc(c)}">${esc(c)}</button>`,
  ).join("");

  $("polChips").onclick = (e) => {
    const b = e.target.closest(".chip");
    if (!b) return;
    S.polCat = b.dataset.c;
    for (const x of $("polChips").children) x.classList.toggle("on", x === b);
    renderPol();
  };
}

export { loadPol, isCtrl, polCard, renderPol, geoKey };
