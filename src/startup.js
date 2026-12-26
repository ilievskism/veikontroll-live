import { tab, startGps } from "./ui/navigation.js";
import { D } from "./drive.js";
import { loadVeh } from "./data/vehicles.js";
import { loadFly } from "./data/aircraft.js";
import { loadAlerts, loadRadar } from "./data/weather.js";
import { map, drawCenter, mapReady } from "./map.js";
import { drawTips } from "./ui/tips.js";
import { renderSummary } from "./ui/summary.js";
import { loadPol } from "./data/police.js";
import { loadSit } from "./data/traffic.js";
import { loadCam } from "./data/cameras.js";
import { loadNvdb } from "./data/nvdb.js";
import { loadBom } from "./data/tolls.js";
import { geocodePasses } from "./data/passes.js";
import { S } from "./state.js";

/** Knytter hendelser og tilstand etter at modulene er lastet. */
export function initStartup() {
  /* ---- oppdatering av live-lag ---- */
  setInterval(() => {
    if (document.hidden || (tab !== "kart" && !D.on)) return;
    loadVeh();
  }, 10000);

  setInterval(() => {
    if (document.hidden || tab !== "kart") return;
    loadFly();
  }, 10000);

  setInterval(() => {
    if (document.hidden) return;
    loadAlerts();
    loadRadar();
  }, 10 * 60000);

  map.on("moveend", () => {
    clearTimeout(map._mv);
    map._mv = setTimeout(() => {
      loadVeh();
      loadFly();
    }, 600);
  });

  try {
    if ("serviceWorker" in navigator && location.protocol === "https:")
      navigator.serviceWorker
        .register(import.meta.env.BASE_URL + "sw.js", {
          scope: import.meta.env.BASE_URL,
        })
        .catch(() => {});
  } catch (e) {}

  drawCenter();
  drawTips();
  renderSummary();

  loadPol();
  loadSit();
  loadCam();
  loadNvdb(false);
  loadBom(false);
  geocodePasses();

  mapReady.then(() => {
    loadAlerts();
    loadRadar();
    loadVeh();
    loadFly();
  });

  if (S.follow) startGps(false);
}
