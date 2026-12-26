import { store, esc } from "../utils.js";
import { S } from "../state.js";
import { nvdbAll, wktPts, eg } from "./nvdb.js";
import { G } from "../map.js";

async function loadBom(force) {
  const c = store.get("bom", null);
  if (c && !force && Date.now() - c.t < 7 * 86400e3 && c.list.length) {
    S.bom = c.list;
    drawBom();
    return;
  }
  try {
    const o = await nvdbAll(45);
    S.bom = o
      .map((x) => {
        const p = wktPts(x.geometri && x.geometri.wkt)[0];
        return (
          p && {
            lat: p[0],
            lon: p[1],
            name: eg(x, ["Navn bomstasjon", "Navn"]) || "Bomstasjon",
            small: eg(x, ["Takst liten bil", "Takst liten bil (Kr)"]),
            big: eg(x, ["Takst stor bil", "Takst stor bil (Kr)"]),
            sel: eg(x, ["Navn bompengeselskap", "Bompengeselskap"]),
          }
        );
      })
      .filter(Boolean);
    store.set("bom", { t: Date.now(), list: S.bom });
    drawBom();
  } catch (e) {}
}

function drawBom() {
  G.bom.clearLayers();
  for (const b of S.bom)
    G.bom.pt(
      b.lat,
      b.lon,
      { radius: 5, color: "#0c0f12", weight: 1.5, fillColor: "#f2f2f2" },
      () =>
        `<b>Bomstasjon: ${esc(b.name)}</b>${b.small ? `<br>Liten bil: ${esc(b.small)} kr` : ""}${b.big ? `<br>Stor bil: ${esc(b.big)} kr` : ""}${b.sel ? `<br><span style="color:#8d99a5">${esc(b.sel)}</span>` : ""}<br><span style="color:#8d99a5">Takst kan variere med tid, elbil og avtale.</span>`,
    );
  G.bom.flush();
}

/** Knytter hendelser og tilstand etter at modulene er lastet. */
export function initDataTolls() {
  /* ---- bomstasjoner (NVDB 45) ---- */
  S.bom = store.get("bom", { t: 0, list: [] }).list || [];
}

export { drawBom, loadBom };
