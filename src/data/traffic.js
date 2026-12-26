import { setStatus, S } from "../state.js";
import { getJSON } from "./http.js";
import { URL_SIT, SEV, SIT_LABEL, VEI_CATS } from "../constants.js";
import { $, clock, esc, road, km, fmtDate } from "../utils.js";
import { inRange, dC, G } from "../map.js";
import { drawPasses } from "./passes.js";
import { renderSummary } from "../ui/summary.js";

async function loadSit() {
  setStatus("vei", "load", "Vegvesen");
  try {
    const j = await getJSON(URL_SIT, 40000);
    const seen = new Set();
    S.sit = (j.features || [])
      .map((f) => f.properties)
      .filter((p) => {
        if (!p || seen.has(p.RECORD_ID)) return false;
        seen.add(p.RECORD_ID);
        return p.COORDINATES_FOR_DISPLAY_LATITUDE != null;
      });
    setStatus("vei", "ok", "Vegvesen");
    $("veiTime").textContent = "Oppdatert " + clock(Date.now());
    renderVei();
  } catch (e) {
    setStatus("vei", "err", "Vegvesen");
    $("veiList").innerHTML =
      `<div class="card err">Kunne ikke hente trafikkmeldinger (${esc(e.message)}).</div>`;
  }
}

const isNow = (p) => {
  const n = Date.now(),
    s = p.START_TIME ? new Date(p.START_TIME) : null,
    e = p.END_TIME ? new Date(p.END_TIME) : null;
  return (!s || s <= n + 3600e3) && (!e || e >= n);
};

const sitTxt = (p) =>
  (
    (p.SITUATION_TYPE || "") +
    " " +
    (p.SECONDARY_TYPES || "") +
    " " +
    (p.DESCRIPTION || "")
  ).toLowerCase();

function veiMatch(p) {
  const t = sitTxt(p);
  switch (S.veiCat) {
    case "Ulykke":
      return /accident|ulykke|kollisjon/.test(t);
    case "Stengt":
      return /stengt|closed|roadclosed/.test(t);
    case "Vegarbeid":
      return /maintenance|construction|roadworks|vegarbeid|asfalt/.test(t);
    case "Kø":
      return /abnormaltraffic|queue|kø|stationary|slow/.test(t);
    case "Føre/vær":
      return /weather|condition|glatt|snø|is|vind|kolonne|sikt|ice|snow/.test(
        t,
      );
    case "Høy alvorlighet":
      return (SEV[p.SEVERITY] || SEV.unknown)[0] >= 4;
    default:
      return true;
  }
}

function veiList() {
  return S.sit
    .filter(
      (p) =>
        (S.planned || isNow(p)) &&
        inRange(
          p.COORDINATES_FOR_DISPLAY_LATITUDE,
          p.COORDINATES_FOR_DISPLAY_LONGITUDE,
        ),
    )
    .map((p) => ({
      p,
      d: dC(
        p.COORDINATES_FOR_DISPLAY_LATITUDE,
        p.COORDINATES_FOR_DISPLAY_LONGITUDE,
      ),
    }));
}

function renderVei() {
  const all = veiList(),
    list = all
      .filter((x) => veiMatch(x.p))
      .sort(
        (a, b) =>
          (SEV[b.p.SEVERITY] || SEV.unknown)[0] -
            (SEV[a.p.SEVERITY] || SEV.unknown)[0] || a.d - b.d,
      );
  $("veiList").innerHTML = list.length
    ? list
        .slice(0, 150)
        .map(({ p, d }) => {
          const s = SEV[p.SEVERITY] || SEV.unknown;
          return `<article class="card${s[0] >= 4 ? " hot" : ""}"><div class="crow"><span class="tag" style="--c:${s[2]}">${esc(SIT_LABEL[p.SITUATION_TYPE] || p.SITUATION_TYPE || "Melding")}</span>${road(p.ROAD_NUMBER)}<b>${esc(p.LOCATION_DESCRIPTION)}</b></div>
    <div class="msg">${esc(p.DESCRIPTION)}</div>
    <div class="foot"><span>${km(d)} unna</span><span>Alvorlighet: ${esc(s[1])}</span>${p.START_TIME ? `<span>Fra ${esc(fmtDate(p.START_TIME))}</span>` : ""}${p.END_TIME ? `<span>Til ${esc(fmtDate(p.END_TIME))}</span>` : ""}</div></article>`;
        })
        .join("")
    : `<div class="empty">Ingen ${S.veiCat === "Alle" ? "" : esc(S.veiCat.toLowerCase()) + "-"}meldinger innenfor ${S.radius ? S.radius + " km" : "landet"}.</div>`;
  const c = $("cVei"),
    n = all.filter((x) => /accident|closed|stengt/.test(sitTxt(x.p))).length;
  c.hidden = !n;
  c.textContent = n;
  G.vei.clearLayers();
  for (const { p } of all) {
    const s = SEV[p.SEVERITY] || SEV.unknown;
    G.vei.pt(
      p.COORDINATES_FOR_DISPLAY_LATITUDE,
      p.COORDINATES_FOR_DISPLAY_LONGITUDE,
      {
        radius: s[0] >= 4 ? 8 : 6,
        color: "#111",
        weight: 1.5,
        fillColor: s[2],
        fillOpacity: 0.95,
      },
      `<b>${esc(SIT_LABEL[p.SITUATION_TYPE] || p.SITUATION_TYPE)}</b> ${road(p.ROAD_NUMBER)}<br>${esc(p.LOCATION_DESCRIPTION)}<br><br>${esc(p.DESCRIPTION)}`,
    );
  }
  G.vei.flush();
  if (typeof drawPasses === "function") drawPasses();
  renderSummary();
}

/** Knytter hendelser og tilstand etter at modulene er lastet. */
export function initDataTraffic() {
  /* ---------- VEI ---------- */
  $("veiChips").innerHTML = VEI_CATS.map(
    (c) =>
      `<button class="chip${c === S.veiCat ? " on" : ""}" data-c="${esc(c)}">${esc(c)}</button>`,
  ).join("");

  $("veiChips").onclick = (e) => {
    const b = e.target.closest(".chip");
    if (!b) return;
    S.veiCat = b.dataset.c;
    for (const x of $("veiChips").children) x.classList.toggle("on", x === b);
    renderVei();
  };
}

export { veiList, renderVei, loadSit, isNow, sitTxt };
