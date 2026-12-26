import { test, expect, openApp, fixedTime } from "./app-fixture.js";

test("faner, kategorier og tekst fra datakildene", async ({ page }) => {
  await openApp(page);
  await page.locator('[data-p="politi"]').click();
  await expect(page.locator("#polList .card")).toHaveCount(2);
  await expect(page.locator("#polList")).toContainText(
    "<script>window.injected=true</script>",
  );
  expect(await page.evaluate(() => window.injected)).toBeUndefined();
  await page.locator('#polChips [data-c="Kontroller"]').click();
  await expect(page.locator("#polList .card")).toHaveCount(1);
  await expect(page.locator("#polList")).toContainText("Fartskontroll");
  await page.locator('[data-p="vei"]').click();
  await expect(page.locator("#veiList .card")).toHaveCount(1);
  await expect(page.locator("#veiList")).toContainText("Testulykke");
  await expect(page.locator("#passList")).toContainText("1 stengt");
  await expect(page.locator("#veiList")).not.toContainText("Duplikat");
  await page.locator('#veiChips [data-c="Vegarbeid"]').click();
  await expect(page.locator("#veiList")).toContainText("Ingen");
  await page.locator("#openSet").click();
  await page.locator("#sPlanned").check();
  await page.locator("#setClose").click();
  await expect(page.locator("#veiList")).toContainText("Planlagt testarbeid");
  await page.locator('[data-p="kontroll"]').click();
  for (const text of ["Testfotoboks", "Teststrekning", "Testkontrollplass"])
    await expect(page.locator("#ktrlList")).toContainText(text);
});

test("område, radius og innstillinger lagres", async ({ page }) => {
  await openApp(page);
  await page.locator("#region").selectOption("Bergen");
  await page.locator('[data-p="politi"]').click();
  await expect(page.locator("#polList")).toContainText("Testplassen");
  await expect(page.locator("#district")).toHaveValue("207");
  await page.locator("#radius").selectOption("0");
  await page.locator('[data-p="vei"]').click();
  await expect(page.locator("#veiList")).toContainText("Hardangervidda");
  await page.reload();
  await expect(page.locator("#region")).toHaveValue("Bergen");
  await expect(page.locator("#radius")).toHaveValue("0");
  await expect(page.locator("#district")).toHaveValue("207");
});

test("kamera, søk, livefilter og reservebilde ved videofeil", async ({
  page,
}) => {
  await openApp(page);
  await page.locator('[data-p="kamera"]').click();
  await expect(page.locator("#camList .cam")).toHaveCount(2);
  await page.locator("#camSearch").fill("E6");
  await expect(page.locator("#camList .cam")).toHaveCount(1);
  await page.locator("#camList .cam").click();
  await expect(page.locator("#camModal")).toBeVisible();
  await expect(page.locator("#camBig")).toBeVisible();
  await page.locator("#camClose").click();
  await page.locator("#camSearch").fill("");
  await page.locator('#camChips [data-c="live"]').click();
  await expect(page.locator("#camList .cam")).toHaveCount(1);
  await page.locator("#camList .cam").click();
  await expect(page.locator("#camBigCap")).toContainText("viser stillbilde", {
    timeout: 20000,
  });
  await expect(page.locator("#camVid")).toBeHidden();
  await page.locator("#camClose").click();
  await expect(page.locator("#camModal")).toBeHidden();
});

test("tips lagres lokalt, utløper og tillater aldri ruskontroll", async ({
  page,
}) => {
  await page.addInitScript(
    ({ now }) => {
      localStorage.setItem(
        "vkl_tips",
        JSON.stringify([
          { type: "Promille-/ruskontroll", lat: 59.91, lon: 10.75, t: now },
          {
            type: "Fartskontroll (laser/radar)",
            lat: 59.91,
            lon: 10.75,
            t: now - 5 * 3600000,
          },
        ]),
      );
    },
    { now: fixedTime.getTime() },
  );
  await openApp(page);
  await page.locator("#tipBtn").click();
  await expect(page.locator("#tipOpts")).not.toContainText(/promille|rus/i);
  await expect(page.locator("#tipOpts button")).toHaveCount(4);
  await page.locator("#tipSave").click();
  const tips = await page.evaluate(() =>
    JSON.parse(localStorage.getItem("vkl_tips")),
  );
  expect(tips).toHaveLength(1);
  expect(tips[0].type).toBe("Fartskontroll (laser/radar)");
  await page.locator('[data-p="kontroll"]').click();
  await expect(page.locator("#ktrlList")).toContainText(
    "Fartskontroll (laser/radar)",
  );
  await page.clock.setFixedTime(new Date(fixedTime.getTime() + 5 * 3600000));
  // Oppdateringssløyfen skal fjerne tipset uten omlasting.
  await page.clock.runFor(60001);
  expect(
    await page.evaluate(() => JSON.parse(localStorage.getItem("vkl_tips"))),
  ).toHaveLength(0);
});

test("lag, bakgrunn og 3D bevares ved gjenbruk av samme kart", async ({
  page,
}, testInfo) => {
  test.setTimeout(60000);
  await openApp(page);
  await page.locator("#btnLayers").click();
  await page.locator('#baseList input[value="Farger (Kartverket)"]').check();
  await page.locator('#layerList input[data-k="cam"]').uncheck();
  await page.locator("#layerClose").click();
  await page.locator("#btn3d").click();
  await expect(page.locator("#btn3d")).toHaveAttribute("aria-pressed", "true");
  await expect
    .poll(() => page.evaluate(() => window.__maps[0].getPitch()))
    .toBe(62);
  const original = await page.evaluate(() => {
    const m = window.__maps[0];
    return {
      center: m.getCenter().toArray(),
      zoom: m.getZoom(),
      pitch: m.getPitch(),
      bearing: m.getBearing(),
    };
  });
  for (let i = 0; i < 2; i++) {
    await page.locator("#driveBtn").click();
    await expect(page.locator("#dMap #map canvas")).toBeVisible();
    await expect(page.locator("#dSpeed")).toHaveText("36");
    await expect(page.locator("#dLimit")).toHaveText("50");
    await expect(page.locator("#dNext")).toContainText("Fotoboks");
    if (i === 0)
      await page.screenshot({ path: testInfo.outputPath("kjoremodus.png") });
    expect(await page.evaluate(() => window.__maps.length)).toBe(1);
    await page.locator("#dExit").click();
    await expect(page.locator("#p-kart #map canvas")).toBeVisible();
    const restored = await page.evaluate(() => {
      const m = window.__maps[0];
      return {
        center: m.getCenter().toArray(),
        zoom: m.getZoom(),
        pitch: m.getPitch(),
        bearing: m.getBearing(),
      };
    });
    expect(restored).toEqual(original);
    expect(
      await page.evaluate(() => window.__maps[0].getTerrain()?.source),
    ).toBe("dem");
    expect(
      await page.evaluate(() =>
        window.__maps[0].getLayoutProperty("b-color", "visibility"),
      ),
    ).toBe("visible");
    expect(
      await page.evaluate(() =>
        window.__maps[0].getLayoutProperty("g-cam-c", "visibility"),
      ),
    ).toBe("none");
  }
  expect(await page.evaluate(() => window.__mapErrors)).toEqual([]);
  await page.screenshot({ path: testInfo.outputPath("kart.png") });
});

test("kjøremodus leser opp varsler og lagrer hurtigtips", async ({ page }) => {
  await openApp(page);
  await page.locator("#driveBtn").click();
  await expect(page.locator("#dNext")).toContainText("Fotoboks");
  await expect
    .poll(() =>
      page.evaluate(() =>
        window.__spoken.some(
          (u) => u.lang === "nb-NO" && u.text.includes("Fotoboks"),
        ),
      ),
    )
    .toBe(true);
  await expect
    .poll(() =>
      page.evaluate(() =>
        window.__spoken.some((u) => u.text.includes("Testvarsel om is")),
      ),
    )
    .toBe(true);
  await page.locator("#dMute").click();
  await expect(page.locator("#dMute")).toHaveText("Lyd av");
  await page.locator("#dTipOther").click();
  expect(
    await page.evaluate(
      () => JSON.parse(localStorage.getItem("vkl_tips"))[0].type,
    ),
  ).toBe("Annet / ukjent kontroll");
  await page.locator("#dExit").click();
  await page.locator("#driveBtn").click();
  await expect(page.locator("#dMute")).toHaveAttribute("aria-pressed", "true");
});

test("én bryter skjuler kontroller mens trafikkfarer fortsatt varsles", async ({
  page,
}) => {
  await openApp(page);
  await page.locator("#openSet").click();
  await page.locator("#sControls").uncheck();
  await page.locator("#setClose").click();
  await expect(page.locator("#tipBtn")).toBeHidden();
  await expect(page.locator('[data-p="kontroll"]')).toBeHidden();
  await expect(page.locator("#summary")).not.toContainText(
    /ATK|nevner kontroll/,
  );
  await page.locator('[data-p="politi"]').click();
  await expect(page.locator("#polList .card")).toHaveCount(1);
  await expect(page.locator("#polList")).toContainText("Ulykke");
  expect(
    await page.evaluate(() =>
      window.__maps[0].getLayoutProperty("g-atk-c", "visibility"),
    ),
  ).toBe("none");
  await page.locator("#driveBtn").click();
  await expect(page.locator("#dNext")).toContainText("Ulykke");
  await expect(page.locator("#dTipSpeed")).toBeHidden();
  await expect
    .poll(() =>
      page.evaluate(() =>
        window.__spoken.some((u) => u.text.includes("Ulykke")),
      ),
    )
    .toBe(true);
  expect(
    await page.evaluate(() =>
      window.__spoken.some((u) => /fotoboks|kontroll|ATK/i.test(u.text)),
    ),
  ).toBe(false);
  await page.locator("#dExit").click();
  await page.reload();
  await expect(page.locator("#tipBtn")).toBeHidden();
  await page.locator("#openSet").click();
  await page.locator("#sControls").check();
  await page.locator("#setClose").click();
  await expect(page.locator("#tipBtn")).toBeVisible();
});

test("kollektiv, fly, radar og bomstasjoner hentes når lag slås på", async ({
  page,
}) => {
  await openApp(page);
  await page.locator("#btnLayers").click();
  for (const k of ["veh", "fly", "radar", "bom"])
    await page.locator(`#layerList input[data-k="${k}"]`).check();
  await page.locator("#layerClose").click();
  await expect(page.locator("#status")).toContainText("Kollektiv 1");
  await expect(page.locator("#status")).toContainText("Fly 1");
  await expect
    .poll(() =>
      page.evaluate(
        () => window.__maps[0].getSource("veh")._data.features.length,
      ),
    )
    .toBe(1);
  await expect
    .poll(() =>
      page.evaluate(
        () => window.__maps[0].getSource("fly")._data.features.length,
      ),
    )
    .toBe(1);
  expect(
    await page.evaluate(() => window.__maps[0].getLayer("radar").type),
  ).toBe("raster");
  expect(
    await page.evaluate(
      () => window.__maps[0].getSource("g-bom")._data.features.length,
    ),
  ).toBe(1);
});

test("Pages-filer og dynamisk HLS-bibliotek finnes under prosjektstien", async ({
  page,
}) => {
  await openApp(page);
  for (const path of [
    "manifest.webmanifest",
    "sw.js",
    "icon-192.png",
    "icon-512.png",
    "lib/hls.min.js",
    "lib/maplibre-gl.css",
  ]) {
    const response = await page.request.get(path);
    expect(response.status(), path).toBe(200);
    expect(response.headers()["content-type"], path).not.toContain("text/html");
  }
  expect(
    (await (await page.request.get("manifest.webmanifest")).json()).start_url,
  ).toBe("./");
});

test.describe("reservekilder", () => {
  test.use({ apiOptions: { policeFailure: true } });
  test("Politiloggen bruker speilet og filtrerer distrikt", async ({
    page,
  }) => {
    await openApp(page);
    await page.locator('[data-p="politi"]').click();
    await expect(page.locator("#polTime")).toContainText("hvert 5. min");
    await expect(page.locator("#polList .card")).toHaveCount(2);
    await page.locator("#region").selectOption("Bergen");
    await expect(page.locator("#polList .card")).toHaveCount(1);
    await expect(page.locator("#polList")).toContainText("Testplassen");
  });
});

test.describe("kildefeil", () => {
  test.use({ apiOptions: { allPoliceFailure: true, trafficFailure: true } });
  test("viser forståelig feil og lar øvrige faner virke", async ({ page }) => {
    await openApp(page);
    await page.locator('[data-p="politi"]').click();
    await expect(page.locator("#polList")).toContainText(
      "Kunne ikke hente Politiloggen",
    );
    await page.locator('[data-p="vei"]').click();
    await expect(page.locator("#veiList")).toContainText(
      "Kunne ikke hente trafikkmeldinger",
    );
    await page.locator('[data-p="kamera"]').click();
    await expect(page.locator("#camList .cam")).toHaveCount(2);
  });
});

test.describe("treg kartoppstart", () => {
  test.use({ apiOptions: { slowMap: true } });
  test("kjøremodus kan åpnes og lukkes før kartet er lastet", async ({
    page,
  }) => {
    await page.goto("./", { waitUntil: "domcontentloaded" });
    await page.locator("#driveBtn").click();
    await page.locator("#dExit").click();
    await page.locator("#driveBtn").click();
    await expect
      .poll(() => page.evaluate(() => !!window.__maps[0].getLayer("d-h-c")))
      .toBe(true);
    await expect(page.locator("#dMap #map canvas")).toBeVisible();
    await page.locator("#dExit").click();
    await expect(page.locator("#p-kart #map canvas")).toBeVisible();
    expect(await page.evaluate(() => window.__maps.length)).toBe(1);
    expect(
      await page.evaluate(() =>
        window.__maps[0].getLayoutProperty("d-h-c", "visibility"),
      ),
    ).toBe("none");
    expect(
      await page.evaluate(() =>
        window.__maps[0].getLayoutProperty("g-vei-c", "visibility"),
      ),
    ).toBe("visible");
    expect(await page.evaluate(() => window.__mapErrors)).toEqual([]);
  });
});

test.describe("Capacitor", () => {
  test.use({ apiOptions: { native: true } });
  test("bruker den eksisterende native HTTP-broen", async ({ page }) => {
    await openApp(page);
    expect(
      await page.evaluate(() =>
        window.__nativeCalls.some(
          (c) =>
            c.url.includes("politiloggen") &&
            c.headers["User-Agent"].includes("VeikontrollLive"),
        ),
      ),
    ).toBe(true);
  });
});
