import test from "node:test";
import assert from "node:assert/strict";
import { createHandler } from "../src/index.js";
import {
  buildCacheKeyUrl,
  sanitizeTargetUrl,
} from "../src/config.js";
import {
  dedupeCandidates,
  formatRoadShort,
  pickSpeedLimit,
} from "../src/nvdb.js";

function makeMemoryCache() {
  const store = new Map();
  return {
    async match(req) {
      const key = typeof req === "string" ? req : req.url;
      const hit = store.get(key);
      return hit ? hit.clone() : undefined;
    },
    async put(req, res) {
      const key = typeof req === "string" ? req : req.url;
      store.set(key, res.clone());
    },
    size() {
      return store.size;
    },
  };
}

function makeCtx() {
  const pending = [];
  return {
    waitUntil(p) {
      pending.push(p);
    },
    async flush() {
      await Promise.all(pending);
    },
  };
}

test("sanitizeTargetUrl godkjenner kun tillatte HTTPS-verter", () => {
  assert.equal(sanitizeTargetUrl("").status, 400);
  assert.equal(sanitizeTargetUrl("http://api.met.no/test").status, 400);
  assert.equal(sanitizeTargetUrl("https://user:pass@api.met.no/test").status, 400);
  assert.equal(sanitizeTargetUrl("https://api.met.no:8443/test").status, 400);
  assert.equal(sanitizeTargetUrl("https://evil.example/data").status, 403);

  const ok = sanitizeTargetUrl(
    "https://api.politiloggen.politiet.no/messagethreads?Take=10"
  );
  assert.equal(ok.error, undefined);
  assert.equal(ok.host, "api.politiloggen.politiet.no");
});

test("buildCacheKeyUrl fjerner _t og sorterer parametere", () => {
  const a = buildCacheKeyUrl(
    new URL("https://api.politiloggen.politiet.no/messagethreads?Take=10&_t=111&Skip=0"),
    "https://proxy.example"
  );
  const b = buildCacheKeyUrl(
    new URL("https://api.politiloggen.politiet.no/messagethreads?Skip=0&Take=10&_t=999"),
    "https://proxy.example"
  );
  assert.equal(a, b);
});

test("NVDB hjelpere formaterer veg og velger nærmeste stedfestede fartsgrense", () => {
  assert.equal(
    formatRoadShort({ vegsystem: { vegkategori: "E", nummer: 6 } }),
    "E6"
  );
  assert.equal(
    formatRoadShort({ vegsystem: { vegkategori: "R", nummer: 162 } }),
    "Rv 162"
  );
  assert.equal(
    formatRoadShort({ vegsystem: { vegkategori: "F", nummer: 120 } }),
    "Fv 120"
  );
  assert.equal(
    formatRoadShort({ vegsystem: { vegkategori: "K", nummer: 11237 } }),
    "Kommunal veg"
  );

  const rawPos = [
    {
      vegsystemreferanse: { vegsystem: { vegkategori: "E", nummer: 18 }, kortform: "EV18 S54D1 m984" },
      veglenkesekvens: { veglenkesekvensid: 444232, relativPosisjon: 0.02, kortform: "0.02@444232" },
      avstand: 8.2,
    },
    {
      vegsystemreferanse: { vegsystem: { vegkategori: "E", nummer: 18 }, kortform: "EV18 S54D1 m990" },
      veglenkesekvens: { veglenkesekvensid: 444232, relativPosisjon: 0.04, kortform: "0.04@444232" },
      avstand: 14.0,
    },
    {
      vegsystemreferanse: { vegsystem: { vegkategori: "K", nummer: 100 }, kortform: "KV100" },
      veglenkesekvens: { veglenkesekvensid: 999999, relativPosisjon: 0.5, kortform: "0.5@999999" },
      avstand: 22.1,
    },
  ];
  const cands = dedupeCandidates(rawPos, 3);
  assert.equal(cands.length, 2);

  const objekter = [
    {
      id: 1,
      egenskaper: [{ id: 2021, navn: "Fartsgrense", verdi: 50 }],
      lokasjon: {
        stedfestinger: [
          { veglenkesekvensid: 999999, startposisjon: 0, sluttposisjon: 1 },
        ],
      },
    },
    {
      id: 2,
      egenskaper: [{ id: 2021, navn: "Fartsgrense", verdi: 80 }],
      lokasjon: {
        stedfestinger: [
          { veglenkesekvensid: 444232, startposisjon: 0, sluttposisjon: 0.1 },
        ],
      },
    },
  ];

  const picked = pickSpeedLimit(cands, objekter);
  assert.equal(picked.limit, 80);
  assert.equal(picked.roadShort, "E18");
  assert.equal(picked.source, "nvdb-105");
});

test("/health og CORS tillater GitHub Pages og avviser fremmede origins", async () => {
  const handle = createHandler({ cacheOverride: makeMemoryCache() });

  const okRes = await handle(
    new Request("https://proxy.example/health", {
      headers: { Origin: "https://ilievskism.github.io" },
    })
  );
  assert.equal(okRes.status, 200);
  assert.equal(
    okRes.headers.get("Access-Control-Allow-Origin"),
    "https://ilievskism.github.io"
  );
  const body = await okRes.json();
  assert.equal(body.ok, true);
  assert.ok(body.hosts.includes("nvdbapiles.atlas.vegvesen.no"));

  const blocked = await handle(
    new Request("https://proxy.example/health", {
      headers: { Origin: "https://evil.example" },
    })
  );
  assert.equal(blocked.status, 403);

  const opt = await handle(
    new Request("https://proxy.example/proxy", {
      method: "OPTIONS",
      headers: { Origin: "http://localhost:5173" },
    })
  );
  assert.equal(opt.status, 204);
  assert.equal(
    opt.headers.get("Access-Control-Allow-Origin"),
    "http://localhost:5173"
  );
});

test("/proxy legger på X-Client for NVDB og hurtiglagrer GET-svar", async () => {
  const cache = makeMemoryCache();
  let calls = 0;
  let seenHeaders = null;
  const fetchImpl = async (url, opts) => {
    calls++;
    seenHeaders = new Headers(opts.headers);
    return new Response(JSON.stringify({ objekter: [{ id: 1 }] }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  };
  const handle = createHandler({ fetchImpl, cacheOverride: cache });
  const target =
    "https://nvdbapiles.atlas.vegvesen.no/vegobjekter/api/v4/vegobjekter/162?antall=1";

  const ctx1 = makeCtx();
  const r1 = await handle(
    new Request(
      `https://proxy.example/proxy?url=${encodeURIComponent(target + "&_t=100")}`,
      { headers: { Origin: "https://ilievskism.github.io" } }
    ),
    { NVDB_CLIENT: "veikontroll-live" },
    ctx1
  );
  await ctx1.flush();
  assert.equal(r1.status, 200);
  assert.equal(r1.headers.get("X-Proxy-Cache"), "MISS");
  assert.equal(seenHeaders.get("X-Client"), "veikontroll-live");
  assert.equal(calls, 1);

  // Andre kall med annet _t skal treffe hurtiglageret
  const r2 = await handle(
    new Request(
      `https://proxy.example/proxy?url=${encodeURIComponent(target + "&_t=999")}`,
      { headers: { Origin: "https://ilievskism.github.io" } }
    ),
    { NVDB_CLIENT: "veikontroll-live" },
    makeCtx()
  );
  assert.equal(r2.status, 200);
  assert.equal(r2.headers.get("X-Proxy-Cache"), "HIT");
  assert.equal(calls, 1);
  assert.deepEqual(await r2.json(), { objekter: [{ id: 1 }] });
});

test("/proxy hurtiglagrer ikke feilsvar (500)", async () => {
  const cache = makeMemoryCache();
  let calls = 0;
  const fetchImpl = async () => {
    calls++;
    return new Response("upstream error", { status: 500 });
  };
  const handle = createHandler({ fetchImpl, cacheOverride: cache });
  const target =
    "https://api.politiloggen.politiet.no/messagethreads?Take=10";

  const r1 = await handle(
    new Request(`https://proxy.example/proxy?url=${encodeURIComponent(target)}`),
    {},
    makeCtx()
  );
  assert.equal(r1.status, 500);
  assert.equal(r1.headers.get("X-Proxy-Cache"), "BYPASS");
  assert.equal(cache.size(), 0);
  assert.equal(calls, 1);
});

test("/api/fartsgrense henter fra NVDB 105 og hurtiglagrer per 4-desimalers rute", async () => {
  const cache = makeMemoryCache();
  let calls = 0;
  const fetchImpl = async (url) => {
    calls++;
    if (url.includes("/vegnett/api/v4/posisjon")) {
      return new Response(
        JSON.stringify([
          {
            vegsystemreferanse: {
              vegsystem: { vegkategori: "E", nummer: 6 },
              kortform: "EV6 S23D1 m661",
            },
            veglenkesekvens: {
              veglenkesekvensid: 444221,
              relativPosisjon: 0.89,
              kortform: "0.89@444221",
            },
            avstand: 10.5,
          },
        ]),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }
    if (url.includes("/vegobjekter/105")) {
      return new Response(
        JSON.stringify({
          objekter: [
            {
              id: 123,
              egenskaper: [{ id: 2021, navn: "Fartsgrense", verdi: 110 }],
              lokasjon: {
                stedfestinger: [
                  {
                    veglenkesekvensid: 444221,
                    startposisjon: 0.5,
                    sluttposisjon: 1.0,
                  },
                ],
              },
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }
    throw new Error("Unexpected URL: " + url);
  };

  const handle = createHandler({ fetchImpl, cacheOverride: cache });

  const ctx1 = makeCtx();
  const r1 = await handle(
    new Request("https://proxy.example/api/fartsgrense?lat=60.15501&lon=11.15002"),
    {},
    ctx1
  );
  await ctx1.flush();
  assert.equal(r1.status, 200);
  assert.equal(r1.headers.get("X-Proxy-Cache"), "MISS");
  const j1 = await r1.json();
  assert.equal(j1.limit, 110);
  assert.equal(j1.roadShort, "E6");
  assert.equal(j1.source, "nvdb-105");
  assert.equal(calls, 2);

  // Koordinat 2 meter unna (samme 4-desimalers celle) -> HIT uten nye NVDB-kall
  const r2 = await handle(
    new Request("https://proxy.example/api/fartsgrense?lat=60.15504&lon=11.15004"),
    {},
    makeCtx()
  );
  assert.equal(r2.status, 200);
  assert.equal(r2.headers.get("X-Proxy-Cache"), "HIT");
  assert.equal(calls, 2);
  const j2 = await r2.json();
  assert.equal(j2.limit, 110);

  // Utenfor Norge -> out_of_bounds uten NVDB-kall
  const r3 = await handle(
    new Request("https://proxy.example/api/fartsgrense?lat=48.8566&lon=2.3522"),
    {},
    makeCtx()
  );
  assert.equal(r3.status, 200);
  const j3 = await r3.json();
  assert.equal(j3.limit, null);
  assert.equal(j3.source, "out_of_bounds");
  assert.equal(calls, 2);
});
