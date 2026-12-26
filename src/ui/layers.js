import { store, $, esc } from "../utils.js";
import { G, map, BASES, baseName, setBase, set3D } from "../map.js";
import { loadVeh } from "../data/vehicles.js";
import { loadFly } from "../data/aircraft.js";
import { loadRadar, loadAlerts } from "../data/weather.js";
import { drawBom } from "../data/tolls.js";
import { D } from "../drive.js";
import { controlsEnabled } from "../config.js";
const CONTROL_LAYERS = ["atk", "kp", "tip"];
/* ================= LAG: kollektiv, fly, farevarsler, radar, fjelloverganger, bomstasjoner ================= */
const LAYERS = [
  ["pol", "Politi (Politiloggen)", "#3d8bff", true],
  ["vei", "Trafikkmeldinger", "#ffb020", true],
  ["pass", "Fjelloverganger", "#3ccf7a", true],
  ["cam", "Webkamera", "#2fd4e0", true],
  ["atk", "ATK / fotoboks", "#ff4d5e", true],
  ["kp", "Kontrollplasser", "#b26bff", true],
  ["bom", "Bomstasjoner", "#f2f2f2", false],
  ["tip", "Meldte kontroller", "#ffe14d", true],
  ["alert", "Farevarsler (MET)", "#ffcc00", true],
  ["radar", "Nedbørsradar", "#4aa8ff", false],
  ["veh", "Kollektiv live (buss, tog, trikk, båt)", "#ff7a1a", false],
  ["fly", "Fly live", "#d0d6dd", false],
];

const LV = store.get("layers", {});
const layerOn = (k) =>
  (!CONTROL_LAYERS.includes(k) || controlsEnabled()) &&
  (LV[k] != null ? LV[k] : (LAYERS.find((l) => l[0] === k) || [])[3]);

function applyLayerPrefs() {
  for (const [k] of LAYERS) {
    const on = !D.on && layerOn(k);
    if (G[k]) G[k].setVisible(on);
    if (k === "veh")
      for (const id of ["veh-i", "veh-t"])
        map.getLayer(id) &&
          map.setLayoutProperty(id, "visibility", on ? "visible" : "none");
    if (k === "fly")
      for (const id of ["fly-i", "fly-t"])
        map.getLayer(id) &&
          map.setLayoutProperty(id, "visibility", on ? "visible" : "none");
    if (k === "radar")
      map.getLayer("radar") &&
        map.setLayoutProperty("radar", "visibility", on ? "visible" : "none");
  }
  G.ring.setVisible(!D.on);
  G.me.setVisible(!D.on);
  renderLegend();
}

function setLayer(k, on) {
  LV[k] = on;
  store.set("layers", LV);
  applyLayerPrefs();
  if (on && k === "veh") loadVeh();
  if (on && k === "fly") loadFly();
  if (on && k === "radar") loadRadar();
  if (on && k === "bom") drawBom();
  if (on && k === "alert") loadAlerts();
}

function renderLegend() {
  $("layerList").innerHTML = LAYERS.filter(
    ([k]) => controlsEnabled() || !CONTROL_LAYERS.includes(k),
  )
    .map(
      ([k, n, c]) =>
        `<label><span><i class="dot" style="background:${c}"></i> ${esc(n)}</span><input type="checkbox" data-k="${k}"${layerOn(k) ? " checked" : ""}></label>`,
    )
    .join("");
  $("baseList").innerHTML = Object.keys(BASES)
    .map(
      (n) =>
        `<label><span>${esc(n)}</span><input type="radio" name="base" value="${esc(n)}"${n === baseName ? " checked" : ""}></label>`,
    )
    .join("");
}

/** Knytter hendelser og tilstand etter at modulene er lastet. */
export function initUiLayers() {
  $("layerList").onchange = (e) => {
    const k = e.target.dataset.k;
    if (k) setLayer(k, e.target.checked);
  };

  $("baseList").onchange = (e) => {
    if (e.target.name === "base") setBase(e.target.value);
  };

  $("btnLayers").onclick = () => {
    renderLegend();
    $("layerModal").classList.add("show");
  };

  $("layerClose").onclick = () => $("layerModal").classList.remove("show");

  $("btn3d").onclick = () => set3D(!store.get("3d", false));
}

export { applyLayerPrefs, layerOn };
