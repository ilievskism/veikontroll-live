import { store } from "../utils.js";
import { PROXIES } from "../constants.js";
const hostPref = {};

/* I iPhone-appen (Capacitor) hentes data direkte fra telefonen: ingen CORS-sperrer og ingen mellomledd */
const NATIVE = !!(
  window.Capacitor &&
  Capacitor.isNativePlatform &&
  Capacitor.isNativePlatform()
);

/**
 * Felles JSON-transport for nettleser og CapacitorHttp.
 * @param {string} url
 * @param {{method?: string, headers?: Record<string, string>, body?: string, signal?: AbortSignal}} opt
 * @returns {Promise<{ok: boolean, status: number, json: () => Promise<unknown>}>}
 */
async function jfetch(url, opt = {}) {
  const H = NATIVE && Capacitor.Plugins && Capacitor.Plugins.CapacitorHttp;
  if (!H) return fetch(url, opt);
  const r = await H.request({
    url,
    method: opt.method || "GET",
    headers: Object.assign(
      { "User-Agent": "VeikontrollLive/1.0 github.com/ilievskism" },
      opt.headers || {},
    ),
    data: opt.body ? JSON.parse(opt.body) : undefined,
    responseType: "json",
    connectTimeout: 15000,
    readTimeout: 20000,
  });
  return {
    ok: r.status >= 200 && r.status < 300,
    status: r.status,
    json: async () =>
      typeof r.data === "string" ? JSON.parse(r.data) : r.data,
  };
}

/**
 * @param {string} url Offentlig JSON-kilde.
 * @param {number} ms Tidsavbrudd per forsøk.
 * @returns {Promise<unknown>} Respons fra direkte kilde eller valgt reserveproxy.
 */
async function getJSON(url, ms = 25000) {
  const host = new URL(url).host;
  if (/politiloggen|ogckart/.test(host))
    url += (url.includes("?") ? "&" : "?") + "_t=" + Date.now();
  const order = store.get("proxy", true) && !NATIVE ? [0, 1, 2] : [0];
  if (hostPref[host] != null) {
    order.splice(order.indexOf(hostPref[host]), 1);
    order.unshift(hostPref[host]);
  }
  let last;
  for (const i of order) {
    const ctl = new AbortController();
    const tm = setTimeout(() => ctl.abort(), ms);
    try {
      const r = await jfetch(PROXIES[i](url), {
        signal: ctl.signal,
        headers: { Accept: "application/json" },
      });
      if (!r.ok) throw new Error("HTTP " + r.status);
      const j = await r.json();
      hostPref[host] = i;
      return j;
    } catch (e) {
      last = e;
    } finally {
      clearTimeout(tm);
    }
  }
  throw last || new Error("Ukjent feil");
}

export { jfetch, getJSON };
