import { dC } from "../map.js";
import { S } from "../state.js";
import { isCtrl, polCard, renderPol } from "../data/police.js";
import { $, esc, ago, km } from "../utils.js";
import { veiList, renderVei } from "../data/traffic.js";
import { tab } from "./navigation.js";
import { renderCams } from "../data/cameras.js";
/* ---------- KONTROLL-fanen ---------- */
import { controlsEnabled } from "../config.js";
import { visiblePolice } from "../data/police.js";

function renderKtrl() {
  if (!controlsEnabled()) {
    $("ktrlList").replaceChildren();
    $("cKtrl").hidden = true;
    return;
  }
  const near = (arr, n) =>
    arr
      .map((x) => ({ ...x, d: dC(x.lat, x.lon) }))
      .filter((x) => S.radius === 0 || x.d <= S.radius)
      .sort((a, b) => a.d - b.d)
      .slice(0, n);
  const pol = S.pol.filter(isCtrl);
  const tips = near(S.tips, 20),
    atk = near(S.atk, 15),
    kp = near(S.kp, 10);
  const satk = S.satk
    .map((s) => ({ ...s, d: Math.min(...s.pts.map((p) => dC(p[0], p[1]))) }))
    .filter((s) => S.radius === 0 || s.d <= S.radius)
    .sort((a, b) => a.d - b.d)
    .slice(0, 8);
  const sec = (t, c, body) =>
    `<div class="sec" style="margin-top:14px"><h2 style="font-size:17px"><span class="tag" style="--c:${c}">●</span> ${t}</h2></div>${body}`;
  const it = (a, b, c) =>
    `<div class="card"><div class="crow"><b>${a}</b><span class="t">${c}</span></div>${b ? `<div class="foot">${b}</div>` : ""}</div>`;
  $("ktrlList").innerHTML =
    sec(
      "Politiet nevner kontroll (siste døgn)",
      "var(--pol)",
      pol.length
        ? pol.slice(0, 15).map(polCard).join("")
        : `<div class="empty">Ingen politimeldinger om kontroller i valgt distrikt siste døgn.</div>`,
    ) +
    sec(
      "Meldt av deg",
      "var(--tip)",
      tips.length
        ? tips
            .map((t) => it(esc(t.type), "Meldt " + esc(ago(t.t)), km(t.d)))
            .join("")
        : `<div class="empty">Ingen. Trykk «+ Meld kontroll» på kartet.</div>`,
    ) +
    sec(
      "Nærmeste fotobokser (ATK)",
      "var(--atk)",
      atk.length
        ? atk
            .map((a) =>
              it(
                esc(a.name),
                a.dir ? "Kontrollretning: " + esc(a.dir) : "",
                km(a.d),
              ),
            )
            .join("")
        : `<div class="empty">${S.atk.length ? "Ingen innenfor valgt avstand." : "Laster …"}</div>`,
    ) +
    sec(
      "Streknings-ATK",
      "var(--atk)",
      satk.length
        ? satk
            .map((s) =>
              it(esc(s.name), "Snittfart måles mellom to punkter", km(s.d)),
            )
            .join("")
        : `<div class="empty">Ingen innenfor valgt avstand.</div>`,
    ) +
    sec(
      "Vegvesenets kontrollplasser",
      "var(--kp)",
      kp.length
        ? kp
            .map((k) =>
              it(esc(k.typ) + (k.name ? " – " + esc(k.name) : ""), "", km(k.d)),
            )
            .join("")
        : `<div class="empty">Ingen innenfor valgt avstand.</div>`,
    );
  const c = $("cKtrl"),
    n = pol.length + S.tips.length;
  c.hidden = !n;
  c.textContent = n;
}

/* ---------- oppsummering på kartet ---------- */
function renderSummary() {
  const pol = visiblePolice().filter((t) => t.isActive).length,
    ctrl = controlsEnabled() ? S.pol.filter(isCtrl).length : 0;
  const vei = S.sit.length ? veiList().length : null;
  const atk =
    controlsEnabled() && S.atk.length
      ? S.atk.reduce((m, a) => Math.min(m, dC(a.lat, a.lon)), 1e9)
      : null;
  $("summary").innerHTML = [
    `<span class="pill"><i class="dot" style="background:var(--pol)"></i>${pol} aktive politisaker</span>`,
    ctrl
      ? `<span class="pill" style="border-color:var(--red)"><i class="dot" style="background:var(--red)"></i>${ctrl} nevner kontroll</span>`
      : "",
    vei != null
      ? `<span class="pill"><i class="dot" style="background:var(--vei)"></i>${vei} veimeldinger</span>`
      : "",
    atk != null
      ? `<span class="pill"><i class="dot" style="background:var(--atk)"></i>Nærmeste ATK ${km(atk)}</span>`
      : "",
  ].join("");
}

function renderAll() {
  renderPol();
  renderVei();
  renderKtrl();
  if (tab === "kamera") renderCams();
}

export { renderAll, renderKtrl, renderSummary };
