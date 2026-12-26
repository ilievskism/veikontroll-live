import { $ } from "./utils.js";
import { loadPol } from "./data/police.js";
import { loadSit } from "./data/traffic.js";
import { loadCam, stopGridVideos, openCam, camSrc } from "./data/cameras.js";
import { loadNvdb } from "./data/nvdb.js";
import { drawTips } from "./ui/tips.js";
import { tab } from "./ui/navigation.js";
import { S } from "./state.js";

let tick = 0;

/** Knytter hendelser og tilstand etter at modulene er lastet. */
export function initRefresh() {
  /* ---------- oppdateringssløyfe ---------- */
  $("refresh").onclick = () => {
    loadPol();
    loadSit();
    loadCam();
    loadNvdb(true);
  };

  setInterval(() => {
    if (document.hidden) return;
    tick++;
    loadPol();
    if (tick % 2 === 0) loadSit();
    if (tick % 10 === 0) loadCam();
    drawTips();
  }, 60000);

  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) {
      loadPol();
      loadSit();
    } else stopGridVideos();
  });

  /* stillbilder byttes hvert 30. sekund (Vegvesenet oppdaterer de fleste kamera hvert minutt eller oftere) */
  setInterval(() => {
    if (document.hidden) return;
    if (openCam && !$("camBig").hidden) $("camBig").src = camSrc(openCam);
    if (tab === "kamera")
      for (const img of document.querySelectorAll("#camList img")) {
        const id = img.closest(".cam").dataset.i;
        const c = S.cam.find((x) => x.id === id);
        if (c) img.src = camSrc(c);
      }
  }, 30000);
}
