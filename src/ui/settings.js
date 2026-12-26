import { $, store } from "../utils.js";
import { S } from "../state.js";
import { startGps } from "./navigation.js";
import { renderVei } from "../data/traffic.js";
import { drawCamMap, closeCam } from "../data/cameras.js";
import { FEATURE_CONTROLS, controlsEnabled } from "../config.js";
import { applyLayerPrefs } from "./layers.js";
import { renderAll } from "./summary.js";
import { closePopups } from "../map.js";

function applyControls() {
  const enabled = controlsEnabled();
  for (const selector of [
    "#tipBtn",
    "#dTipSpeed",
    "#dTipOther",
    '#tabs [data-p="kontroll"]',
    '#polChips [data-c="Kontroller"]',
  ])
    document.querySelector(selector).hidden = !enabled;
  $("tabs").style.gridTemplateColumns = `repeat(${enabled ? 5 : 4},1fr)`;
  if (!enabled) {
    if (S.polCat === "Kontroller") {
      S.polCat = "Alle";
      for (const chip of $("polChips").children)
        chip.classList.toggle("on", chip.dataset.c === "Alle");
    }
    if ($("p-kontroll").classList.contains("show"))
      document.querySelector('#tabs [data-p="kart"]').click();
    $("tipModal").classList.remove("show");
    $("cross").classList.remove("show");
    closePopups();
    $("dNext").innerHTML =
      '<div class="dclear">Ingen kjente farer foran deg</div>';
  }
  applyLayerPrefs();
  renderAll();
}

/** Knytter hendelser og tilstand etter at modulene er lastet. */
export function initUiSettings() {
  $("sControls").checked = controlsEnabled();
  $("sControls").disabled = !FEATURE_CONTROLS;
  $("sControls").onchange = (e) => {
    store.set("controls", e.target.checked);
    applyControls();
  };
  applyControls();
  /* ---------- innstillinger ---------- */
  $("sFollow").checked = S.follow;
  $("sPlanned").checked = S.planned;
  $("sCamMap").checked = S.camMap;
  $("sProxy").checked = store.get("proxy", true);

  $("openSet").onclick = () => $("setModal").classList.add("show");

  $("setClose").onclick = () => $("setModal").classList.remove("show");

  $("sFollow").onchange = (e) => {
    S.follow = e.target.checked;
    store.set("follow", S.follow);
    if (S.follow) startGps(false);
  };

  $("sPlanned").onchange = (e) => {
    S.planned = e.target.checked;
    store.set("planned", S.planned);
    renderVei();
  };

  $("sCamMap").onchange = (e) => {
    S.camMap = e.target.checked;
    store.set("cammap", S.camMap);
    drawCamMap();
  };

  $("sProxy").onchange = (e) => store.set("proxy", e.target.checked);

  for (const m of document.querySelectorAll(".modal"))
    m.addEventListener("click", (e) => {
      if (e.target === m) {
        if (m.id === "camModal") return closeCam();
        m.classList.remove("show");
        $("cross").classList.remove("show");
      }
    });
}
