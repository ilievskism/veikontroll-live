import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const NvdbLimit = require("../../lib/nvdb-limit.js");

test("normalizeProxyUrl validerer og renser proxy-adresser", () => {
  assert.equal(
    NvdbLimit.normalizeProxyUrl("https://veikontroll.workers.dev///"),
    "https://veikontroll.workers.dev"
  );
  assert.equal(
    NvdbLimit.normalizeProxyUrl("http://localhost:8787/"),
    "http://localhost:8787"
  );
  assert.equal(NvdbLimit.normalizeProxyUrl("http://example.com"), "");
  assert.equal(NvdbLimit.normalizeProxyUrl("ikke en url"), "");
  assert.equal(NvdbLimit.normalizeProxyUrl(""), "");
});

test("resolveSpeedLimit bruker Worker først og hurtiglagrer i minnet", async () => {
  NvdbLimit.clearCache();
  let calls = 0;
  const fetchImpl = async (url) => {
    calls++;
    assert.ok(url.startsWith("https://proxy.example/api/fartsgrense?"));
    return {
      ok: true,
      status: 200,
      async json() {
        return { limit: 80, roadShort: "E18", source: "nvdb-105" };
      },
    };
  };

  const r1 = await NvdbLimit.resolveSpeedLimit(59.9125, 10.6375, {
    fetchImpl,
    proxyUrl: "https://proxy.example",
  });
  assert.equal(r1.limit, 80);
  assert.equal(r1.roadShort, "E18");
  assert.equal(r1.source, "nvdb-105");
  assert.equal(calls, 1);

  const r2 = await NvdbLimit.resolveSpeedLimit(59.91251, 10.63751, {
    fetchImpl,
    proxyUrl: "https://proxy.example",
  });
  assert.equal(r2.limit, 80);
  assert.equal(r2.cached, true);
  assert.equal(calls, 1);
});

test("resolveSpeedLimit faller tilbake fra feilende Worker til direkte NVDB 105", async () => {
  NvdbLimit.clearCache();
  const seen = [];
  const fetchImpl = async (url, opt) => {
    seen.push({ url, xClient: opt && opt.headers && opt.headers["X-Client"] });
    if (url.startsWith("https://proxy.example")) {
      throw new Error("network down");
    }
    if (url.includes("/vegnett/api/v4/posisjon")) {
      return {
        ok: true,
        status: 200,
        async json() {
          return [
            {
              vegsystemreferanse: {
                vegsystem: { vegkategori: "R", nummer: 7 },
                kortform: "RV7 S1D1 m100",
              },
              veglenkesekvens: {
                veglenkesekvensid: 178747,
                relativPosisjon: 0.5,
                kortform: "0.5@178747",
              },
              avstand: 4.2,
            },
          ];
        },
      };
    }
    if (url.includes("/vegobjekter/105")) {
      return {
        ok: true,
        status: 200,
        async json() {
          return {
            objekter: [
              {
                id: 99,
                egenskaper: [{ id: 2021, navn: "Fartsgrense", verdi: 60 }],
                lokasjon: {
                  stedfestinger: [
                    {
                      veglenkesekvensid: 178747,
                      startposisjon: 0,
                      sluttposisjon: 1,
                    },
                  ],
                },
              },
            ],
          };
        },
      };
    }
    throw new Error("Unexpected URL: " + url);
  };

  const res = await NvdbLimit.resolveSpeedLimit(60.5975, 9.1045, {
    fetchImpl,
    proxyUrl: "https://proxy.example",
    clientName: "veikontroll-live",
  });
  assert.equal(res.limit, 60);
  assert.equal(res.roadShort, "Rv 7");
  assert.equal(res.source, "nvdb-105");
  assert.equal(seen[1].xClient, "veikontroll-live");
  assert.equal(seen[2].xClient, "veikontroll-live");
});

test("resolveSpeedLimit faller tilbake til Overpass hvis NVDB mangler fartsgrense", async () => {
  NvdbLimit.clearCache();
  const fetchImpl = async (url) => {
    if (url.includes("/vegnett/api/v4/posisjon")) {
      return { ok: true, status: 200, async json() { return []; } };
    }
    if (url.includes("overpass-api.de")) {
      return {
        ok: true,
        status: 200,
        async json() {
          return { elements: [{ tags: { maxspeed: "40" } }] };
        },
      };
    }
    throw new Error("Unexpected URL: " + url);
  };

  const res = await NvdbLimit.resolveSpeedLimit(59.91, 10.75, {
    fetchImpl,
    fallbackOverpass: true,
  });
  assert.equal(res.limit, 40);
  assert.equal(res.source, "overpass");
});
