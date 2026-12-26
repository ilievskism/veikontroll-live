import { test as base, expect } from "@playwright/test";
import { readFileSync } from "node:fs";

const read = (name) =>
  JSON.parse(
    readFileSync(new URL(`./fixtures/${name}.json`, import.meta.url), "utf8"),
  );
const police = read("police"),
  traffic = read("traffic"),
  cameras = read("cameras");
const nvdb = read("nvdb"),
  live = read("live");
const tile = readFileSync(new URL("./fixtures/tile.png", import.meta.url));
export const fixedTime = new Date("2026-12-26T12:00:00Z");

export const test = base.extend({
  apiOptions: [{}, { option: true }],
  page: async ({ page, apiOptions }, use) => {
    const errors = [],
      unexpected = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.clock.setFixedTime(fixedTime);
    await page.addInitScript(() => {
      window.__spoken = [];
      window.__nativeCalls = [];
      Object.defineProperty(window.speechSynthesis, "speak", {
        value: (u) => window.__spoken.push({ text: u.text, lang: u.lang }),
      });
      let watch;
      window.__position = (
        latitude = 59.9139,
        longitude = 10.7522,
        speed = 10,
        heading = 0,
      ) => {
        watch?.({
          coords: { latitude, longitude, speed, heading, accuracy: 5 },
          timestamp: Date.now(),
        });
      };
      Object.defineProperty(navigator.geolocation, "watchPosition", {
        value: (cb) => {
          watch = cb;
          setTimeout(() => window.__position(), 0);
          return 1;
        },
      });
      Object.defineProperty(navigator.geolocation, "clearWatch", {
        value: () => {
          watch = null;
        },
      });
      Element.prototype.requestFullscreen = async () => {};
    });
    if (apiOptions.native)
      await page.addInitScript(() => {
        window.Capacitor = {
          isNativePlatform: () => true,
          Plugins: {
            CapacitorHttp: {
              request: async (options) => {
                window.__nativeCalls.push(options);
                const response = await fetch(options.url, {
                  method: options.method,
                  headers: options.headers,
                  body: options.data ? JSON.stringify(options.data) : undefined,
                });
                return { status: response.status, data: await response.json() };
              },
            },
          },
        };
      });
    await page.route("**/*", async (route) => {
      const url = new URL(route.request().url());
      const json = (data) => route.fulfill({ json: data });
      if (url.origin === "http://127.0.0.1:4173") {
        if (url.pathname.endsWith("/lib/maplibre-gl.js")) {
          const response = await route.fetch();
          return route.fulfill({
            response,
            body:
              (await response.text()) +
              `
            window.__maps = []; window.__mapErrors = [];
            const OriginalMap = maplibregl.Map;
            maplibregl.Map = class extends OriginalMap {
              constructor(options) { super(options); window.__maps.push(this); this.on('error', e => window.__mapErrors.push(String(e.error))); }
            };
          `,
          });
        }
        return route.continue();
      }
      if (url.hostname === "api.politiloggen.politiet.no") {
        if (apiOptions.policeFailure || apiOptions.allPoliceFailure)
          return route.fulfill({ status: 503, body: "Testfeil" });
        const district = Number(url.searchParams.get("DistrictIds"));
        return json({
          ...police,
          messageThreads: police.messageThreads.filter(
            (t) => !district || t.districtId === district,
          ),
        });
      }
      if (url.hostname === "raw.githubusercontent.com") {
        if (apiOptions.allPoliceFailure)
          return route.fulfill({ status: 503, body: "Testfeil" });
        return json(police);
      }
      if (url.hostname === "ogckart-sn1.atlas.vegvesen.no") {
        if (
          apiOptions.trafficFailure &&
          url.searchParams.get("typeNames").includes("Situation")
        )
          return route.fulfill({ status: 503, body: "Testfeil" });
        return json(
          url.searchParams.get("typeNames").includes("Situation")
            ? traffic
            : cameras,
        );
      }
      if (["corsproxy.io", "api.allorigins.win"].includes(url.hostname))
        return route.fulfill({ status: 503, body: "Testfeil" });
      if (url.hostname === "nvdbapiles.atlas.vegvesen.no")
        return json(nvdb[url.pathname.split("/").at(-1)]);
      if (url.hostname === "ws.geonorge.no")
        return json({
          navn: [{ representasjonspunkt: { nord: 59.925, øst: 10.755 } }],
        });
      if (url.hostname === "api.met.no") return json(live.weather);
      if (url.hostname === "api.entur.io") return json(live.vehicles);
      if (["opendata.adsb.fi", "api.airplanes.live"].includes(url.hostname))
        return json(live.aircraft);
      if (url.hostname === "api.rainviewer.com") return json(live.radar);
      if (url.hostname === "overpass-api.de") return json(live.limit);
      if (url.hostname === "kamera.vegvesen.no")
        return route.fulfill({
          status: 404,
          body: "Test: video utilgjengelig",
        });
      if (url.pathname.endsWith("tilejson.json")) {
        if (apiOptions.slowMap)
          await new Promise((resolve) => setTimeout(resolve, 1500));
        return json({
          tilejson: "2.2.0",
          tiles: ["https://fixtures.invalid/terrain/{z}/{x}/{y}.png"],
          minzoom: 0,
          maxzoom: 14,
        });
      }
      if (
        [
          "cache.kartverket.no",
          "tile.openstreetmap.org",
          "fixtures.invalid",
        ].includes(url.hostname)
      )
        return route.fulfill({ contentType: "image/png", body: tile });
      if (url.hostname === "demotiles.maplibre.org")
        return route.fulfill({
          contentType: "application/x-protobuf",
          body: Buffer.alloc(0),
        });
      if (url.hostname === "fonts.googleapis.com")
        return route.fulfill({ contentType: "text/css", body: "" });
      unexpected.push(url.href);
      return route.abort();
    });
    await use(page);
    expect(errors, "Ingen ufangede JavaScript-feil").toEqual([]);
    expect(
      unexpected,
      "Alle eksterne kall skal ha eksplisitte testdata",
    ).toEqual([]);
  },
});

export { expect };

export async function openApp(page) {
  await page.goto("./");
  await expect(page.locator("#status")).toContainText("Politi");
  await expect(page.locator("#camTime")).toContainText("2 kamera");
  await expect
    .poll(() => page.evaluate(() => !!window.__maps?.[0]?.getLayer("g-atk-c")))
    .toBe(true);
  await expect
    .poll(() =>
      page.evaluate(
        () => window.__maps[0].getSource("g-atk")._data.features.length,
      ),
    )
    .toBe(2);
}
