/* ---------- hjelpere ---------- */
const $ = (id) => document.getElementById(id);

const esc = (s) =>
  String(s ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );

const store = {
  get(k, d) {
    try {
      const v = localStorage.getItem("vkl_" + k);
      return v == null ? d : JSON.parse(v);
    } catch (e) {
      return d;
    }
  },
  set(k, v) {
    try {
      localStorage.setItem("vkl_" + k, JSON.stringify(v));
    } catch (e) {}
  },
};

const toRad = (d) => (d * Math.PI) / 180;

/**
 * Storcirkelavstand mellom to WGS84-punkter.
 * @param {number} a Fra breddegrad.
 * @param {number} b Fra lengdegrad.
 * @param {number} c Til breddegrad.
 * @param {number} d Til lengdegrad.
 * @returns {number} Kilometer.
 */
function dist(a, b, c, d) {
  const R = 6371,
    x = toRad(c - a),
    y = toRad(d - b),
    h =
      Math.sin(x / 2) ** 2 +
      Math.cos(toRad(a)) * Math.cos(toRad(c)) * Math.sin(y / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

const km = (d) =>
  d == null
    ? ""
    : d < 1
      ? Math.round(d * 1000) + " m"
      : (d < 10 ? d.toFixed(1).replace(".", ",") : Math.round(d)) + " km";

function ago(t) {
  const d = new Date(t);
  if (isNaN(d)) return "";
  const m = Math.round((Date.now() - d) / 60000);
  if (m < 1) return "nå";
  if (m < 60) return m + " min siden";
  const h = Math.floor(m / 60);
  if (h < 24) return h + " t " + (m % 60) + " min siden";
  return d.toLocaleString("no-NO", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

const clock = (t) =>
  new Date(t).toLocaleTimeString("no-NO", {
    hour: "2-digit",
    minute: "2-digit",
  });

const fmtDate = (t) =>
  t
    ? new Date(t).toLocaleString("no-NO", {
        weekday: "short",
        day: "numeric",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
      })
    : "";

const road = (r) => {
  if (!r) return "";
  const k = r[0];
  const txt =
    k === "E"
      ? r
      : k === "R"
        ? "Rv " + r.slice(1)
        : k === "F"
          ? "Fv " + r.slice(1)
          : r;
  return `<span class="road ${k === "E" ? "E" : k === "R" ? "R" : ""}">${esc(txt)}</span>`;
};

export { store, $, esc, clock, toRad, dist, ago, km, road, fmtDate };
