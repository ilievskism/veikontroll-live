import { S } from "../state.js";
import { G, map } from "../map.js";
import { esc, ago, $, store } from "../utils.js";
import { TIP_TYPES } from "../constants.js";
import { renderKtrl } from "./summary.js";
import { controlsEnabled } from "../config.js";
/* ---------- egne tips ---------- */
let tipType = 0;

function drawTips() {
  S.tips = S.tips.filter(
    (t) => TIP_TYPES.includes(t.type) && Date.now() - t.t < 4 * 3600e3,
  );
  store.set("tips", S.tips);
  G.tip.clearLayers();
  for (const t of S.tips)
    G.tip.pt(
      t.lat,
      t.lon,
      {
        radius: 10,
        color: "#111",
        weight: 2,
        fillColor: "#ffe14d",
        fillOpacity: 1,
      },
      `<b>${esc(t.type)}</b><br>Meldt av deg ${esc(ago(t.t))}`,
    );
  G.tip.flush();
}

/** Knytter hendelser og tilstand etter at modulene er lastet. */
export function initUiTips() {
  $("tipOpts").innerHTML = TIP_TYPES.map(
    (t, i) =>
      `<button data-i="${i}"${i === 0 ? ' class="on"' : ""}>${esc(t)}</button>`,
  ).join("");

  $("tipOpts").onclick = (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    tipType = +b.dataset.i;
    for (const x of $("tipOpts").children) x.classList.toggle("on", x === b);
  };

  $("tipBtn").onclick = () => {
    $("cross").classList.add("show");
    $("tipModal").classList.add("show");
  };

  $("tipCancel").onclick = () => {
    $("tipModal").classList.remove("show");
    $("cross").classList.remove("show");
  };

  $("tipSave").onclick = () => {
    if (!controlsEnabled() || !TIP_TYPES.includes(TIP_TYPES[tipType])) return;
    const c = map.getCenter();
    S.tips.push({
      lat: c.lat,
      lon: c.lng,
      type: TIP_TYPES[tipType],
      t: Date.now(),
    });
    store.set("tips", S.tips);
    $("tipModal").classList.remove("show");
    $("cross").classList.remove("show");
    drawTips();
    renderKtrl();
  };
}

export { drawTips };
