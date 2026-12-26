import { $, dist, esc, store } from "../utils.js";
import { S } from "../state.js";
import { driveGps, D } from "../drive.js";
import { REGIONS, DISTRICTS } from "../constants.js";
import { dC, setView, drawCenter, fitRadius, map, ll } from "../map.js";
import { loadPol } from "../data/police.js";
import { renderAll } from "./summary.js";
import { renderCams, stopGridVideos } from "../data/cameras.js";

let watchId = null;

function startGps(jump) {
  if (!navigator.geolocation) {
    alertBox("Nettleseren gir ikke tilgang til posisjon.");
    return;
  }
  $("gps").classList.add("on");
  const ok = (p) => {
    const first = !S.gps;
    S.gps = [p.coords.latitude, p.coords.longitude];
    S.center = S.gps.slice();
    if (typeof driveGps === "function") driveGps(p);
    const near = REGIONS.slice().sort(
      (a, b) => dC(a[1], a[2]) - dC(b[1], b[2]),
    )[0];
    if (first) {
      S.district = near[3];
      $("district").value = String(near[3]);
      $("region").value = "__gps";
      loadPol();
    }
    if ((first || jump) && !D.on) setView(S.center, 13);
    jump = false;
    drawCenter();
    /* tegn listene på nytt bare når du har flyttet deg litt, så mobilen ikke blir treg */
    const lr = startGps.last;
    if (
      !lr ||
      first ||
      dist(lr[0], lr[1], S.gps[0], S.gps[1]) > 0.4 ||
      Date.now() - lr[2] > 30000
    ) {
      startGps.last = [S.gps[0], S.gps[1], Date.now()];
      renderAll();
    }
  };
  const bad = (e) => {
    $("gps").classList.remove("on");
    alertBox(
      "Fikk ikke posisjon: " + e.message + ". Velg område i lista i stedet.",
    );
  };
  if (watchId != null) navigator.geolocation.clearWatch(watchId);
  watchId = navigator.geolocation.watchPosition(ok, bad, {
    enableHighAccuracy: true,
    maximumAge: 2000,
    timeout: 20000,
  });
}

function alertBox(t) {
  const el = $("summary");
  const p = document.createElement("span");
  p.className = "pill";
  p.style.borderColor = "var(--red)";
  p.textContent = t;
  el.prepend(p);
  setTimeout(() => p.remove(), 7000);
}

/* ---------- faner ---------- */
let tab = "kart";

/** Knytter hendelser og tilstand etter at modulene er lastet. */
export function initUiNavigation() {
  /* ---------- kontroller oppe ---------- */
  $("region").innerHTML =
    REGIONS.map(
      (r) =>
        `<option${r[0] === S.region ? " selected" : ""}>${esc(r[0])}</option>`,
    ).join("") + `<option value="__gps">Min GPS</option>`;

  $("district").innerHTML = DISTRICTS.map(
    (d) =>
      `<option value="${d[0]}"${d[0] === S.district ? " selected" : ""}>Politi: ${esc(d[1])}</option>`,
  ).join("");

  $("radius").value = String(S.radius);

  $("region").onchange = (e) => {
    const v = e.target.value;
    if (v === "__gps") {
      startGps(true);
      return;
    }
    const r = REGIONS.find((r) => r[0] === v);
    S.region = v;
    store.set("region", v);
    S.center = [r[1], r[2]];
    S.district = r[3];
    $("district").value = String(r[3]);
    store.set("district", r[3]);
    setView(S.center, S.radius > 100 ? 8 : S.radius > 25 ? 10 : 11);
    drawCenter();
    loadPol();
    renderAll();
  };

  $("radius").onchange = (e) => {
    S.radius = +e.target.value;
    store.set("radius", S.radius);
    drawCenter();
    renderAll();
    if (S.radius > 0) fitRadius();
    else setView([64.5, 13], 4);
  };

  $("district").onchange = (e) => {
    S.district = +e.target.value;
    store.set("district", S.district);
    loadPol();
  };

  $("gps").onclick = () => startGps(true);

  $("recenter").onclick = () =>
    map.easeTo({
      center: ll((S.gps || S.center)[0], (S.gps || S.center)[1]),
      zoom: Math.max(map.getZoom(), 12),
    });

  $("tabs").onclick = (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    tab = b.dataset.p;
    for (const x of $("tabs").children) x.classList.toggle("on", x === b);
    for (const p of document.querySelectorAll(".panel"))
      p.classList.toggle("show", p.id === "p-" + tab);
    if (tab === "kart") setTimeout(() => map.resize(), 50);
    if (tab === "kamera") renderCams();
    else stopGridVideos();
  };
}

export { alertBox, tab, startGps, watchId };
