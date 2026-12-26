import { store, toRad, dist, ago, $, esc, km } from "./utils.js";
import { S, geoCache } from "./state.js";
import { isCtrl, geoKey } from "./data/police.js";
import { isNow, sitTxt } from "./data/traffic.js";
import { SEV, SIT_LABEL, TIP_TYPES } from "./constants.js";
import { jfetch } from "./data/http.js";
import { alertsAt, loadAlerts } from "./data/weather.js";
import {
  ll,
  Grp,
  map,
  mapReady,
  BASES,
  baseName,
  set3D,
  closePopups,
} from "./map.js";
import { applyLayerPrefs } from "./ui/layers.js";
import { watchId, startGps } from "./ui/navigation.js";
import { renderAll, renderKtrl } from "./ui/summary.js";
import { drawTips } from "./ui/tips.js";
import { controlsEnabled } from "./config.js";
/* ================= KJØREMODUS ================= */
const D = {
  on: false,
  muted: store.get("dmute", false),
  heading: null,
  prev: null,
  speed: null,
  alerted: {},
  wake: null,
  ac: null,
  map: null,
  me: null,
  layer: null,
  limit: null,
  limitAt: null,
  limitT: 0,
  lastDraw: 0,
  lastFix: 0,
};

const bearing = (a, b, c, d) => {
  const y = Math.sin(toRad(d - b)) * Math.cos(toRad(c)),
    x =
      Math.cos(toRad(a)) * Math.sin(toRad(c)) -
      Math.sin(toRad(a)) * Math.cos(toRad(c)) * Math.cos(toRad(d - b));
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
};

const angDiff = (a, b) => Math.abs(((a - b + 540) % 360) - 180);

function sayDist(km) {
  const m = km * 1000;
  if (m < 1000) return Math.max(100, Math.round(m / 100) * 100) + " meter";
  return (Math.round(km * 2) / 2).toString().replace(".", ",") + " kilometer";
}

function beep(n) {
  try {
    if (!D.ac) return;
    const t = D.ac.currentTime;
    for (let i = 0; i < (n == null ? 2 : n); i++) {
      const o = D.ac.createOscillator(),
        g = D.ac.createGain();
      o.frequency.value = 880;
      o.connect(g);
      g.connect(D.ac.destination);
      g.gain.setValueAtTime(0, t + i * 0.22);
      g.gain.linearRampToValueAtTime(0.35, t + i * 0.22 + 0.02);
      g.gain.linearRampToValueAtTime(0, t + i * 0.22 + 0.16);
      o.start(t + i * 0.22);
      o.stop(t + i * 0.22 + 0.18);
    }
  } catch (e) {}
}

function speak(txt, n) {
  if (D.muted) return;
  beep(n);
  try {
    const u = new SpeechSynthesisUtterance(txt);
    u.lang = "nb-NO";
    const v = speechSynthesis
      .getVoices()
      .find((v) => /^(nb|no|nn)/i.test(v.lang));
    if (v) u.voice = v;
    u.rate = 1.05;
    setTimeout(() => speechSynthesis.speak(u), n === 0 ? 0 : 450);
  } catch (e) {}
}

/** @returns {import('./types.js').Hazard[]} Farer innen 25 km, sortert på avstand. */
function hazards() {
  const H = [],
    P = S.gps;
  if (!P) return H;
  const add = (o) => {
    o.d = dist(P[0], P[1], o.lat, o.lon);
    if (o.d <= 25) H.push(o);
  };
  if (controlsEnabled()) {
    for (const a of S.atk)
      add({
        id: "atk" + a.lat.toFixed(5) + a.lon.toFixed(5),
        label: "Fotoboks",
        sub: a.name,
        lat: a.lat,
        lon: a.lon,
        alert: 0.8,
        c: "#ff4d5e",
        say: "Fotoboks",
      });
    for (const s of S.satk) {
      let best = null,
        bd = 1e9;
      for (const p of s.pts) {
        const d = dist(P[0], P[1], p[0], p[1]);
        if (d < bd) {
          bd = d;
          best = p;
        }
      }
      if (best)
        add({
          id: "satk" + s.name,
          label: "Streknings-ATK",
          sub: s.name,
          lat: best[0],
          lon: best[1],
          alert: 1.2,
          c: "#ff4d5e",
          say: "Streknings A T K, hold fartsgrensen",
        });
    }
    for (const k of S.kp)
      add({
        id: "kp" + k.lat.toFixed(5) + k.lon.toFixed(5),
        label: k.typ || "Kontrollplass",
        sub: k.name,
        lat: k.lat,
        lon: k.lon,
        alert: 1,
        c: "#b26bff",
        say: "Kontrollplass",
      });
    for (const t of S.tips)
      add({
        id: "tip" + t.t,
        label: t.type,
        sub: "Meldt av deg " + ago(t.t),
        lat: t.lat,
        lon: t.lon,
        alert: 2,
        c: "#ffe14d",
        say: "Meldt kontroll",
      });
    for (const t of S.pol) {
      if (!t.isActive || !isCtrl(t)) continue;
      const g = geoCache[geoKey(t)];
      if (!g || !g.ok) continue;
      add({
        id: "pol" + t.id,
        label: "Politiet nevner kontroll",
        sub:
          (t.municipality || "") +
          (t.area ? ", " + t.area : "") +
          " · omtrentlig sted",
        lat: g.lat,
        lon: g.lon,
        alert: 4,
        c: "#3d8bff",
        say: "Politiet melder kontroll",
        any: true,
      });
    }
  }
  for (const p of S.sit) {
    if (!isNow(p)) continue;
    const t = sitTxt(p),
      sev = (SEV[p.SEVERITY] || SEV.unknown)[0];
    let o = null;
    if (/accident|ulykke|kollisjon/.test(t))
      o = { label: "Ulykke", alert: 3, c: "#e8251a", say: "Ulykke" };
    else if (/stengt|roadclosed|closed/.test(t))
      o = { label: "Stengt veg", alert: 3, c: "#e8251a", say: "Stengt veg" };
    else if (/abnormaltraffic|queue|stationary/.test(t))
      o = { label: "Kø", alert: 2, c: "#ffb020", say: "Kø" };
    else if (sev >= 4)
      o = {
        label: SIT_LABEL[p.SITUATION_TYPE] || "Trafikkmelding",
        alert: 2,
        c: "#ff6a3d",
        say: SIT_LABEL[p.SITUATION_TYPE] || "Trafikkmelding",
      };
    else if (/maintenance|construction|roadworks|vegarbeid/.test(t))
      o = { label: "Vegarbeid", alert: 0.7, c: "#ffb020", say: "Vegarbeid" };
    if (o)
      add(
        Object.assign(o, {
          id: "sit" + p.RECORD_ID,
          sub:
            (p.ROAD_NUMBER
              ? p.ROAD_NUMBER.replace(/^R/, "Rv ").replace(/^F/, "Fv ") + " · "
              : "") + (p.LOCATION_DESCRIPTION || ""),
          lat: p.COORDINATES_FOR_DISPLAY_LATITUDE,
          lon: p.COORDINATES_FOR_DISPLAY_LONGITUDE,
        }),
      );
  }
  for (const p of S.passes || []) {
    if (p.lat == null || (p.st !== "stengt" && p.st !== "kolonne")) continue;
    add({
      id: "pass" + p.name + p.st,
      label:
        (p.st === "stengt" ? "Stengt fjellovergang: " : "Kolonnekjøring: ") +
        p.name,
      sub: p.rd.replace(/^R/, "Rv ") + " · fjellovergang",
      lat: p.lat,
      lon: p.lon,
      alert: 20,
      c: p.st === "stengt" ? "#e8251a" : "#ffb020",
      say:
        p.st === "stengt"
          ? "Fjellovergangen " + p.name + " er stengt"
          : "Kolonnekjøring over " + p.name,
      any: true,
    });
  }
  for (const b of S.bom || [])
    add({
      id: "bom" + b.lat.toFixed(5) + b.lon.toFixed(5),
      label: "Bomstasjon",
      sub: b.name + (b.small ? " · " + b.small + " kr" : ""),
      lat: b.lat,
      lon: b.lon,
      alert: 0,
      c: "#f2f2f2",
      say: "",
    });
  for (const h of H) {
    h.b = bearing(P[0], P[1], h.lat, h.lon);
    h.ahead =
      h.any || D.heading == null || h.d < 0.25 || angDiff(h.b, D.heading) <= 55;
  }
  return H.sort((a, b) => a.d - b.d);
}

/** @param {GeolocationPosition} p GPS-fiks fra den felles posisjonsvakten. */
function driveGps(p) {
  if (!D.on) return;
  const c = p.coords,
    now = Date.now(),
    pos = [c.latitude, c.longitude];
  D.lastFix = now;
  let v = c.speed != null && c.speed >= 0 ? c.speed * 3.6 : null;
  if (D.prev) {
    const dk = dist(D.prev[0], D.prev[1], pos[0], pos[1]),
      dt = (now - D.prev[2]) / 3600e3;
    if (v == null && dt > 0) v = dk / dt;
    if (dk > 0.015) D.heading = bearing(D.prev[0], D.prev[1], pos[0], pos[1]);
  }
  if (c.heading != null && !isNaN(c.heading) && (c.speed || 0) > 2)
    D.heading = c.heading;
  if (!D.prev || dist(D.prev[0], D.prev[1], pos[0], pos[1]) > 0.015)
    D.prev = [pos[0], pos[1], now];
  D.speed = v;
  const acc = Math.round(c.accuracy || 0);
  $("dGps").innerHTML =
    `<i class="dot ${acc && acc <= 25 ? "ok" : "load"}"></i>GPS ${acc ? "±" + acc + " m" : ""}`;
  $("dSpeed").textContent = v == null ? "–" : Math.round(v);
  const over = D.limit && v != null && v > D.limit + 3;
  $("dSpeed").parentElement.classList.toggle("over", !!over);
  if (over && !D.overWarned) {
    D.overWarned = now;
    speak("Du kjører for fort. Fartsgrensen er " + D.limit, 1);
  }
  if (!over && D.overWarned && now - D.overWarned > 20000) D.overWarned = 0;
  fetchLimit(pos);
  driveRender();
}

async function fetchLimit(pos) {
  const now = Date.now();
  if (now - D.limitT < 12000) return;
  if (D.limitAt && dist(D.limitAt[0], D.limitAt[1], pos[0], pos[1]) < 0.12)
    return;
  D.limitT = now;
  const q = `[out:json][timeout:8];way(around:25,${pos[0]},${pos[1]})[highway][maxspeed];out tags;`;
  try {
    const ctl = new AbortController();
    setTimeout(() => ctl.abort(), 9000);
    const r = await jfetch(
      "https://overpass-api.de/api/interpreter?data=" + encodeURIComponent(q),
      { signal: ctl.signal },
    );
    const j = await r.json();
    const w = (j.elements || [])
      .map((e) => parseInt(e.tags && e.tags.maxspeed, 10))
      .filter((n) => n > 0);
    D.limitAt = pos;
    D.limit = w.length ? w[0] : null;
    const el = $("dLimit");
    el.hidden = !D.limit;
    el.textContent = D.limit || "";
  } catch (e) {}
}

function driveRender() {
  const H = hazards(),
    ahead = H.filter((h) => h.ahead && h.d <= 10);
  /* varsler */
  for (const h of ahead) {
    if (h.d <= h.alert && !D.alerted[h.id]) {
      D.alerted[h.id] = Date.now();
      speak(
        h.any
          ? h.say + ", cirka " + sayDist(h.d) + " unna"
          : h.say + " om " + sayDist(h.d),
        h.c === "#e8251a" || h.label === "Fotoboks" ? 3 : 2,
      );
      const n = $("dNext");
      n.classList.remove("dflash");
      void n.offsetWidth;
      n.classList.add("dflash");
    }
  }
  for (const k in D.alerted)
    if (Date.now() - D.alerted[k] > 30 * 60000) delete D.alerted[k];
  if (S.gps && S.alerts && S.alerts.length) {
    D.met = D.met || {};
    for (const a of alertsAt(S.gps[0], S.gps[1])) {
      const id = a.title + a.end;
      if (!D.met[id]) {
        D.met[id] = 1;
        speak("Farevarsel her: " + a.title, 1);
      }
    }
  }
  const n = ahead[0];
  const el = $("dNext");
  if (n) {
    el.className = "dnext" + (n.d <= n.alert ? " warn" : "");
    el.style.setProperty("--c", n.c);
    el.innerHTML = `<div class="ddist">${esc(km(n.d))}</div><div><div class="dwhat" style="color:${n.c}">${esc(n.label)}</div><div class="dsub">${esc(n.sub || "")}</div></div>`;
  } else {
    el.className = "dnext";
    el.innerHTML = `<div class="dclear">Ingen kjente ${controlsEnabled() ? "kontroller eller " : ""}farer foran deg innen 10 km</div>`;
  }
  $("dList").innerHTML = ahead
    .slice(1, 6)
    .map(
      (h) =>
        `<span class="dchip"><i class="dot" style="background:${h.c}"></i>${esc(h.label)} <b>${esc(km(h.d))}</b></span>`,
    )
    .join("");
  /* kart */
  if (D.map && D.ready && S.gps) {
    D.me
      .clearLayers()
      .pt(S.gps[0], S.gps[1], {
        radius: 9,
        color: "#fff",
        weight: 3,
        fillColor: "#3d8bff",
      })
      .flush();
    D.map.easeTo({
      center: ll(S.gps[0], S.gps[1]),
      zoom: D.map.getZoom() < 12 ? 15 : D.map.getZoom(),
      bearing:
        D.heading != null && (D.speed || 0) > 8
          ? D.heading
          : D.map.getBearing(),
      duration: 900,
    });
    if (Date.now() - D.lastDraw > 8000) {
      D.lastDraw = Date.now();
      D.layer.clearLayers();
      for (const h of H.filter((h) => h.d <= 15))
        D.layer.pt(h.lat, h.lon, {
          radius: h.ahead ? 9 : 6,
          color: "#000",
          weight: 1.5,
          fillColor: h.c,
          fillOpacity: h.ahead ? 1 : 0.45,
        });
      D.layer.flush();
    }
  }
}

async function wakeOn() {
  try {
    if ("wakeLock" in navigator) {
      const lock = await navigator.wakeLock.request("screen");
      if (D.on) D.wake = lock;
      else await lock.release();
    }
  } catch (e) {}
}

function driveStart() {
  if (D.on) return;
  closePopups();
  D.savedView = {
    center: map.getCenter(),
    zoom: map.getZoom(),
    bearing: map.getBearing(),
    pitch: map.getPitch(),
  };
  D.lastDraw = 0;
  D.on = true;
  $("drive").hidden = false;
  // Flytt samme DOM-element og WebGL-kontekst mellom de to visningene.
  $("dMap").appendChild(map.getContainer());
  map.stop();
  map.resize();
  const P = S.gps || S.center;
  map.jumpTo({ center: ll(P[0], P[1]), zoom: 15, pitch: 45, bearing: 0 });
  if (D.ready) configureDriveMap();
  try {
    D.ac = D.ac || new (window.AudioContext || window.webkitAudioContext)();
    D.ac.resume();
  } catch (e) {}
  wakeOn();
  try {
    document.documentElement.requestFullscreen &&
      document.documentElement.requestFullscreen().catch(() => {});
  } catch (e) {}
  setTimeout(() => map.resize(), 80);
  $("dMute").setAttribute("aria-pressed", String(D.muted));
  $("dMute").textContent = D.muted ? "Lyd av" : "Lyd på";
  if (watchId == null) startGps(false);
  loadAlerts();
  speak(
    D.muted
      ? ""
      : `Kjøremodus på. Jeg sier fra om ${controlsEnabled() ? "kontroller og " : ""}farer foran deg.`,
    0,
  );
  driveRender();
  D.clock = setInterval(() => {
    $("dClock").textContent = new Date().toLocaleTimeString("no-NO", {
      hour: "2-digit",
      minute: "2-digit",
    });
    if (D.lastFix && Date.now() - D.lastFix > 15000)
      $("dGps").innerHTML = '<i class="dot err"></i>Mistet GPS';
    if (D.on) driveRender();
  }, 5000);
  $("dClock").textContent = new Date().toLocaleTimeString("no-NO", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

function driveStop() {
  if (!D.on) return;
  D.on = false;
  map.stop();
  $("p-kart").prepend(map.getContainer());
  $("drive").hidden = true;
  if (D.ready) {
    D.layer.setVisible(false);
    D.me.setVisible(false);
    for (const id of Object.values(BASES))
      map.setLayoutProperty(
        id,
        "visibility",
        id === BASES[baseName] ? "visible" : "none",
      );
    set3D(store.get("3d", false), true);
    applyLayerPrefs();
  }
  map.jumpTo(D.savedView);
  map.resize();
  clearInterval(D.clock);
  try {
    D.wake && D.wake.release();
  } catch (e) {}
  D.wake = null;
  try {
    document.fullscreenElement && document.exitFullscreen();
  } catch (e) {}
  try {
    speechSynthesis.cancel();
  } catch (e) {}
  setTimeout(() => map.resize(), 80);
  renderAll();
}

/** Setter lag og terreng uten å overskrive brukerens lag-/3D-valg. */
function configureDriveMap() {
  map.setTerrain(null);
  map.setPitch(45);
  map.setLayoutProperty("hill", "visibility", "none");
  for (const id of Object.values(BASES))
    map.setLayoutProperty(
      id,
      "visibility",
      id === "b-dark" ? "visible" : "none",
    );
  applyLayerPrefs();
  D.layer.setVisible(true);
  D.me.setVisible(true);
  driveRender();
}

function quickTip(type) {
  if (!controlsEnabled() || !TIP_TYPES.includes(type)) return;
  const P = S.gps;
  if (!P) {
    speak("Venter på GPS", 1);
    return;
  }
  S.tips.push({ lat: P[0], lon: P[1], type, t: Date.now() });
  store.set("tips", S.tips);
  drawTips();
  renderKtrl();
  D.alerted["tip" + S.tips[S.tips.length - 1].t] = Date.now();
  beep(1);
  speak("Lagret", 0);
}

/** Knytter hendelser og tilstand etter at modulene er lastet. */
export function initDrive() {
  D.map = map;
  mapReady.then(() => {
    D.layer = new Grp(map, "d-h");
    D.me = new Grp(map, "d-me");
    D.layer.init();
    D.me.init();
    D.ready = true;
    D.layer.setVisible(false);
    D.me.setVisible(false);
    if (D.on) configureDriveMap();
  });
  document.addEventListener("visibilitychange", () => {
    if (D.on && !document.hidden) wakeOn();
  });

  $("driveBtn").onclick = driveStart;
  $("dExit").onclick = driveStop;

  $("dMute").onclick = () => {
    D.muted = !D.muted;
    store.set("dmute", D.muted);
    $("dMute").setAttribute("aria-pressed", String(D.muted));
    $("dMute").textContent = D.muted ? "Lyd av" : "Lyd på";
    if (!D.muted) speak("Lyd på", 1);
  };

  $("dTipSpeed").onclick = () => quickTip(TIP_TYPES[0]);
  $("dTipOther").onclick = () => quickTip(TIP_TYPES.at(-1));
}

export { driveGps, bearing, D };
