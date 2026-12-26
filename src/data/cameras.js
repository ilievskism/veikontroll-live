import { setStatus, S } from "../state.js";
import { getJSON } from "./http.js";
import { URL_CAM } from "../constants.js";
import { $, esc, road, km } from "../utils.js";
import { tab } from "../ui/navigation.js";
import { dC, G } from "../map.js";
/* ---------- KAMERA ---------- */
const bucket = () => Math.floor(Date.now() / 30000);

const camSrc = (c) =>
  c.url + (c.url.includes("?") ? "&" : "?") + "t=" + bucket();

async function loadCam() {
  setStatus("cam", "load", "Kamera");
  try {
    const j = await getJSON(URL_CAM, 40000);
    S.cam = (j.features || [])
      .filter((f) => f.geometry && f.properties && f.properties.STILL_IMAGE_URL)
      .map((f) => ({
        id: f.properties.CAMERA_ID,
        name: f.properties.DESCRIPTION || "Kamera",
        dir: f.properties.ORIENTATION_DESCRIPTION || "",
        url: f.properties.STILL_IMAGE_URL,
        road: f.properties.ROAD_NUMBER || "",
        ok:
          f.properties.STATUS_STILL_IMAGE_AVAILABILITY !==
          "noVideoOrImagesAvailable",
        lat: f.geometry.coordinates[1],
        lon: f.geometry.coordinates[0],
        live:
          +f.properties.VIDEO_SERVICE_LEVEL === 1 &&
          /hls/i.test(f.properties.VIDEO_ENCODING_STANDARD || ""),
      }));
    for (const c of S.cam)
      if (c.live)
        c.video =
          "https://kamera.vegvesen.no/public/" +
          encodeURIComponent(c.id) +
          "/manifest.m3u8";
    $("camChips").children[1].textContent =
      "Bare live video (" + S.cam.filter((c) => c.live).length + ")";
    setStatus("cam", "ok", "Kamera");
    $("camTime").textContent =
      S.cam.length +
      " kamera · " +
      S.cam.filter((c) => c.live).length +
      " med live video";
    drawCamMap();
    if (tab === "kamera") renderCams();
  } catch (e) {
    setStatus("cam", "err", "Kamera");
    $("camList").innerHTML =
      `<div class="card err">Kunne ikke hente kameraliste (${esc(e.message)}).</div>`;
  }
}

function camsSorted() {
  const q = $("camSearch").value.trim().toLowerCase();
  return S.cam
    .filter((c) => !S.camLive || c.live)
    .filter(
      (c) =>
        !q ||
        (
          c.name +
          " " +
          c.dir +
          " " +
          c.road +
          " " +
          c.road.replace(/^R/, "rv ").replace(/^F/, "fv ")
        )
          .toLowerCase()
          .includes(q),
    )
    .map((c) => ({ c, d: dC(c.lat, c.lon) }))
    .sort((a, b) => a.d - b.d);
}

function renderCams() {
  const list = camsSorted();
  stopGridVideos();
  $("camList").innerHTML = list.length
    ? list
        .slice(0, S.camShow)
        .map(
          (
            { c, d },
            i,
          ) => `<button class="cam" data-i="${esc(c.id)}"${c.live ? ' data-live="1"' : ""}>
    <div class="img">${c.live ? '<span class="livebadge">LIVE</span>' : ""}${c.ok ? `<img loading="lazy" alt="${esc(c.name)}" src="${esc(camSrc(c))}" onerror="this.replaceWith(Object.assign(document.createElement('span'),{textContent:'Bilde utilgjengelig'}))">` : "Kamera ute av drift"}</div>
    <div class="cap"><b>${esc(c.name)}</b>${road(c.road)} ${esc(c.dir ? "mot " + c.dir : "")} · ${km(d)}</div></button>`,
        )
        .join("")
    : `<div class="empty">Ingen kamera funnet.</div>`;
  $("camMore").hidden = list.length <= S.camShow;
  for (const el of document.querySelectorAll("#camList .cam[data-live]"))
    camIO.observe(el);
}

let openCam = null;

/* ---- live video (HLS): Safari/iPhone spiller det selv, andre nettlesere bruker hls.js ---- */
let hlsLoad = null;

function needHlsJs() {
  const v = document.createElement("video");
  return !v.canPlayType("application/vnd.apple.mpegurl");
}

function loadHlsJs() {
  if (window.Hls) return Promise.resolve();
  if (hlsLoad) return hlsLoad;
  hlsLoad = new Promise((ok, bad) => {
    const sc = document.createElement("script");
    sc.src = import.meta.env.BASE_URL + "lib/hls.min.js";
    sc.onload = ok;
    sc.onerror = bad;
    document.head.appendChild(sc);
  });
  return hlsLoad;
}

async function playStream(v, url, onFail) {
  stopStream(v);
  v.muted = true;
  v.playsInline = true;
  v.setAttribute("playsinline", "");
  v.setAttribute("muted", "");
  let failed = false;
  const fail = () => {
    if (failed) return;
    failed = true;
    stopStream(v);
    onFail && onFail();
  };
  const tm = setTimeout(() => {
    if (v.readyState < 2) fail();
  }, 15000);
  v._tm = tm;
  v.onerror = fail;
  v.onplaying = () => clearTimeout(tm);
  try {
    if (!needHlsJs()) {
      v.src = url;
      await v.play().catch(() => {});
    } else {
      await loadHlsJs();
      if (!window.Hls || !Hls.isSupported()) return fail();
      const h = new Hls({
        lowLatencyMode: true,
        liveSyncDurationCount: 2,
        maxBufferLength: 8,
      });
      v._hls = h;
      h.loadSource(url);
      h.attachMedia(v);
      h.on(Hls.Events.MANIFEST_PARSED, () => v.play().catch(() => {}));
      h.on(Hls.Events.ERROR, (e, d) => {
        if (d.fatal) fail();
      });
    }
  } catch (e) {
    fail();
  }
}

function stopStream(v) {
  if (!v) return;
  clearTimeout(v._tm);
  if (v._hls) {
    try {
      v._hls.destroy();
    } catch (e) {}
    v._hls = null;
  }
  v.onerror = null;
  v.removeAttribute("src");
  try {
    v.load();
  } catch (e) {}
}

/* i lista spilles maks 4 videoer samtidig, bare de du ser på skjermen */
const gridPlaying = new Set();

function stopGridVideos() {
  for (const el of gridPlaying) {
    const v = el.querySelector("video");
    if (v) {
      stopStream(v);
      v.remove();
    }
  }
  gridPlaying.clear();
}

const camIO = new IntersectionObserver(
  (es) => {
    for (const e of es) {
      const el = e.target,
        c = S.cam.find((x) => x.id === el.dataset.i);
      if (!c) continue;
      if (
        e.isIntersecting &&
        e.intersectionRatio >= 0.5 &&
        !gridPlaying.has(el) &&
        gridPlaying.size < 4 &&
        tab === "kamera" &&
        !openCam &&
        !el._dead
      ) {
        const v = document.createElement("video");
        v.setAttribute("aria-hidden", "true");
        el.querySelector(".img").appendChild(v);
        gridPlaying.add(el);
        playStream(v, c.video, () => {
          v.remove();
          gridPlaying.delete(el);
          el._dead = 1;
        });
      } else if (!e.isIntersecting && gridPlaying.has(el)) {
        const v = el.querySelector("video");
        if (v) {
          stopStream(v);
          v.remove();
        }
        gridPlaying.delete(el);
      }
    }
  },
  { threshold: [0, 0.5] },
);

function showCam(id) {
  const c = S.cam.find((x) => x.id === id);
  if (!c) return;
  openCam = c;
  stopGridVideos();
  const img = $("camBig"),
    vid = $("camVid");
  img.src = camSrc(c);
  img.alt = c.name;
  img.hidden = false;
  vid.hidden = true;
  $("camLive").hidden = true;
  $("camBigCap").textContent =
    c.name +
    (c.dir ? " – mot " + c.dir : "") +
    (c.live
      ? " · kobler til live video …"
      : " · stillbilde, oppdateres hvert 30. sekund");
  if (c.live) {
    vid.hidden = false;
    img.hidden = true;
    $("camLive").hidden = false;
    vid.onplaying = null;
    playStream(vid, c.video, () => {
      vid.hidden = true;
      img.hidden = false;
      $("camLive").hidden = true;
      $("camBigCap").textContent =
        c.name +
        (c.dir ? " – mot " + c.dir : "") +
        " · live video svarte ikke, viser stillbilde";
    });
    vid.addEventListener(
      "playing",
      () => {
        $("camBigCap").textContent =
          c.name + (c.dir ? " – mot " + c.dir : "") + " · live video";
      },
      { once: true },
    );
  }
  $("camModal").classList.add("show");
}

function closeCam() {
  $("camModal").classList.remove("show");
  stopStream($("camVid"));
  openCam = null;
  if (tab === "kamera") renderCams();
}

function drawCamMap() {
  G.cam.clearLayers();
  if (S.camMap)
    for (const c of S.cam)
      G.cam.pt(
        c.lat,
        c.lon,
        {
          radius: c.live ? 6 : 5,
          color: c.live ? "#e8251a" : "#0c0f12",
          weight: c.live ? 2 : 1,
          fillColor: "#2fd4e0",
          fillOpacity: c.ok ? 0.9 : 0.3,
        },
        () =>
          `<b>${esc(c.name)}</b> ${road(c.road)}${c.live ? ' <span class="livebadge" style="position:static">LIVE</span>' : ""}<br>${esc(c.dir ? "Mot " + c.dir : "")}<img src="${esc(camSrc(c))}" alt=""><a href="#" data-cam="${esc(c.id)}">${c.live ? "▶ Se live video" : "Åpne stort"}</a>`,
      );
  G.cam.flush();
}

/** Knytter hendelser og tilstand etter at modulene er lastet. */
export function initDataCameras() {
  $("camSearch").oninput = () => {
    S.camShow = 24;
    renderCams();
  };

  $("camMore").onclick = () => {
    S.camShow += 24;
    renderCams();
  };

  $("camChips").onclick = (e) => {
    const b = e.target.closest(".chip");
    if (!b) return;
    S.camLive = b.dataset.c === "live";
    for (const x of $("camChips").children) x.classList.toggle("on", x === b);
    S.camShow = 24;
    renderCams();
  };

  $("camList").onclick = (e) => {
    const b = e.target.closest(".cam");
    if (b) showCam(b.dataset.i);
  };

  $("camClose").onclick = closeCam;
}

export {
  showCam,
  renderCams,
  stopGridVideos,
  drawCamMap,
  closeCam,
  loadCam,
  openCam,
  camSrc,
};
