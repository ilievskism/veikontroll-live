import { store, road, esc, $ } from "../utils.js";
import { S } from "../state.js";
import { isNow, sitTxt } from "./traffic.js";
import { getJSON } from "./http.js";
import { G } from "../map.js";
/* ---- fjelloverganger (status fra Vegvesenets trafikkmeldinger) ---- */
const PASSES = [
  ["E6", "Dovrefjell", "Hjerkinn"],
  ["E16", "Filefjell", "Filefjell"],
  ["E39", "Ørskogfjellet", "Ørskogfjellet"],
  ["E39", "Fursetfjellet", "Fursetfjellet"],
  ["E134", "Haukelifjell", "Haukeliseter"],
  ["R3", "Kvikne", "Kvikne"],
  ["R7", "Hardangervidda", "Dyranut"],
  ["R9", "Hovden – Haukeli", "Hovden"],
  ["R13", "Vikafjellet", "Vikafjellet"],
  ["R15", "Strynefjellet", "Grotli"],
  ["R52", "Hemsedalsfjellet", "Hemsedalsfjellet"],
  ["E6", "Saltfjellet", "Saltfjellet"],
  ["E6", "Kråkmofjellet", "Kråkmo"],
  ["E6", "Gratangsfjellet", "Gratangsfjellet"],
  ["E6", "Kvænangsfjellet", "Kvænangsfjellet"],
  ["E6", "Sennalandet", "Sennalandet"],
  ["E6", "Hatter", "Hatter"],
  ["E10", "Bjørnfjell", "Bjørnfjell"],
  ["E12", "Umbukta", "Umbukta"],
  ["E69", "Skarsvåg – Nordkapp", "Skarsvåg"],
  ["R73", "Krutfjellet", "Krutfjellet"],
  ["R77", "Graddis", "Graddis"],
  ["R94", "Kvalsund bru – Hammerfest", "Kvalsund"],
];

const passGeo = store.get("passgeo", {});

const passKey = (n) =>
  n
    .split(/[ –-]/)[0]
    .toLowerCase()
    .replace(/fjellet$|fjell$/, "");

function passStatus() {
  return PASSES.map(([rd, name, q]) => {
    const k = passKey(name);
    const hits = S.sit.filter(
      (p) =>
        isNow(p) &&
        (p.ROAD_NUMBER || "") === rd &&
        ((p.LOCATION_DESCRIPTION || "") + " " + (p.DESCRIPTION || ""))
          .toLowerCase()
          .includes(k),
    );
    const txt = hits.map(sitTxt).join(" ");
    const st = /stengt|roadclosed|closed/.test(txt)
      ? "stengt"
      : /kolonne|convoy/.test(txt)
        ? "kolonne"
        : /kjettingkrav|kjetting|vinterlukket|nattestengt|stengt om natta/.test(
              txt,
            )
          ? "merk"
          : "åpen";
    const g = hits[0]
      ? {
          lat: hits[0].COORDINATES_FOR_DISPLAY_LATITUDE,
          lon: hits[0].COORDINATES_FOR_DISPLAY_LONGITUDE,
        }
      : passGeo[name];
    return { rd, name, q, st, hits, lat: g && g.lat, lon: g && g.lon };
  });
}

const PST = {
  stengt: ["Stengt", "#e8251a"],
  kolonne: ["Kolonnekjøring", "#ffb020"],
  merk: ["Merk: se melding", "#ffd400"],
  åpen: ["Ingen melding om stenging", "#3ccf7a"],
};

let passGeoBusy = false;

async function geocodePasses() {
  if (passGeoBusy) return;
  passGeoBusy = true;
  for (const [, name, q] of PASSES) {
    if (passGeo[name]) continue;
    try {
      const j = await getJSON(
        "https://ws.geonorge.no/stedsnavn/v1/navn?sok=" +
          encodeURIComponent(q) +
          "&treffPerSide=1&utkoordsys=4258",
        12000,
      );
      const p = j.navn && j.navn[0] && j.navn[0].representasjonspunkt;
      if (p) passGeo[name] = { lat: p.nord, lon: p["øst"] };
    } catch (e) {}
  }
  store.set("passgeo", passGeo);
  passGeoBusy = false;
  drawPasses();
}

function drawPasses() {
  const P = passStatus();
  S.passes = P;
  G.pass.clearLayers();
  for (const p of P) {
    if (p.lat == null) continue;
    const s = PST[p.st];
    G.pass.pt(
      p.lat,
      p.lon,
      {
        radius: p.st === "åpen" ? 7 : 10,
        color: "#0c0f12",
        weight: 2,
        fillColor: s[1],
      },
      () =>
        `<b>${road(p.rd)} ${esc(p.name)}</b><br><span style="color:${s[1]};font-weight:600">${esc(s[0])}</span>${p.hits.map((h) => `<br><br>${esc(h.DESCRIPTION)}`).join("")}${p.st === "åpen" ? "<br><br>Ingen aktiv melding fra Vegvesenet. Sjekk alltid før du kjører over fjellet." : ""}`,
    );
  }
  G.pass.flush();
  renderPassCard();
}

function renderPassCard() {
  const el = $("passList");
  if (!el || !S.passes) return;
  const ord = { stengt: 0, kolonne: 1, merk: 2, åpen: 3 };
  const P = S.passes.slice().sort((a, b) => ord[a.st] - ord[b.st]);
  el.innerHTML = `<details class="card"${P.some((p) => p.st !== "åpen") ? " open" : ""}><summary style="cursor:pointer"><b>Fjelloverganger</b> <span class="t">${P.filter((p) => p.st === "stengt").length} stengt · ${P.filter((p) => p.st === "kolonne").length} kolonne</span></summary>
   ${P.filter((p) => p.st !== "åpen")
     .map(
       (p) =>
         `<div class="crow" style="margin-top:8px"><span class="tag" style="--c:${PST[p.st][1]}">${esc(PST[p.st][0])}</span>${road(p.rd)}<b>${esc(p.name)}</b></div>`,
     )
     .join("")}
   ${
     P.some((p) => p.st === "åpen")
       ? `<div class="msg" style="margin-top:10px"><span class="tag" style="--c:var(--ok)">Ingen melding nå</span><br>${P.filter(
           (p) => p.st === "åpen",
         )
           .map((p) => esc(p.name))
           .join(" · ")}</div>`
       : ""
   }
   <p class="note" style="margin-top:10px">Status hentes fra Vegvesenets trafikkmeldinger. «Ingen melding» betyr at Vegvesenet ikke har meldt stenging eller kolonne nå.</p></details>`;
}

export { drawPasses, geocodePasses };
