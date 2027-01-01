/* Finanzen (früher Real Cash) – Oberfläche.
   Fünf Bereiche (Heute · Plan · Kalender · Vermögen · Mehr), alles Bedienbare unten.
   Rechnen: kern.js · Speichern: speicher.js · Excel: export.js */
"use strict";

const VERSION = "4.0";
const $ = (sel, el = document) => el.querySelector(sel);
const $$ = (sel, el = document) => [...el.querySelectorAll(sel)];
Object.assign(S, {
  filter: LS.get("filter", { text: "", richtung: "alle", merkmal: "" }),
  kalKonto: null, kalDatum: null, alleNext: false,
});

/* ---------- Icons (eigene SVG, Strich 1,75) ---------- */
const ICON = {
  heute: "M7 3v18M7 6h3.5M7 9.5h2M7 13h3.5M7 16.5h2M13 15.5c1.3-.9 2.7-.9 4 0s2.7.9 4 0M13 19.5c1.3-.9 2.7-.9 4 0s2.7.9 4 0",
  plan: "M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01",
  kalender: "M4 6.5h16V20H4zM4 10.5h16M8.5 3.5v4M15.5 3.5v4",
  vermoegen: "M3.5 11 12 4.5l8.5 6.5M5.5 9.5V20h13V9.5M10 20v-5h4v5",
  mehr: "M4 7h9M17 7h3M4 17h3M11 17h9M15 5v4M9 15v4",
  plus: "M12 5v14M5 12h14",
  pfeil: "M9 6l6 6-6 6",
  datum: "M4 6.5h16V20H4zM4 10.5h16M8.5 3.5v4M15.5 3.5v4",
  wichtig: "M12 4 2.8 19.5h18.4L12 4zM12 10v4.5M12 17h.01",
  tipp: "M9.5 18h5M10.5 21h3M12 3a6 6 0 0 0-3.5 10.9V16h7v-2.1A6 6 0 0 0 12 3z",
  info: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 11v5.5M12 7.8h.01",
  gut: "M5 12.5l4.5 4.5L19 7.5",
  immobilie: "M3.5 11 12 4.5l8.5 6.5M5.5 9.5V20h13V9.5M10 20v-5h4v5",
  kredit: "M4 6h16v12H4zM4 10h16M7.5 14.5h4",
  darlehen: "M17.5 7.2a6.3 6.3 0 1 0 0 9.6M4.5 10.5h8.5M4.5 13.5h8.5",
  bauspar: "M12 4c4.4 0 8 1.3 8 3s-3.6 3-8 3-8-1.3-8-3 3.6-3 8-3zM4 7v5c0 1.7 3.6 3 8 3s8-1.3 8-3V7M4 12v5c0 1.7 3.6 3 8 3s8-1.3 8-3v-5",
  depot: "M4 19.5h16M5 15l4-4 3 3 7-7M15 7h4v4",
};
const ic = (n, cls = "") => `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true"><path d="${ICON[n]}"/></svg>`;

/* ---------- Bereiche und Navigation ---------- */
const BEREICHE = [["heute", "Heute"], ["plan", "Plan"], ["kalender", "Kalender"], ["vermoegen", "Vermögen"], ["darlehen", "Darlehen"], ["mehr", "Mehr"]];
const ALTE_ADRESSEN = { uebersicht: "heute", posten: "plan", einstellungen: "mehr", auswertung: "heute" };
function aktuellerBereich() {
  const h = location.hash.slice(1);
  const b = ALTE_ADRESSEN[h] || h;
  return BEREICHE.some(([x]) => x === b) ? b : "heute";
}
// Auf Janas Gerät (Person auf der Startseite) keine Einträge, die Datei oder Speicherort ersetzen
const nurNutzen = () => { try { return JSON.parse(localStorage.getItem("rb.person") || '""') === "Jana"; } catch { return false; } };
const VIEWS = { heute: viewHeute, plan: viewPlan, kalender: viewKalender, vermoegen: viewVermoegen, darlehen: viewDarlehen, mehr: viewMehr };

function render(nurInhalt = false) {
  if (!S.daten) return;
  const b = aktuellerBereich();
  $(".nav").hidden = false;
  $("#inhalt").dataset.wischEigen = b === BEREICHE[0][0] ? "links" : "beide";   // erster Bereich: nach rechts zur Startseite (wischen.js)
  $$(".nav a").forEach((a) => (a.dataset.b === b ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current")));
  $("#titel").textContent = BEREICHE.find(([x]) => x === b)[1];
  const out = VIEWS[b]();
  const main = $("#inhalt");
  main.innerHTML = out.html;
  bindeInhalt(main, b);
  if (!nurInhalt) {
    const wz = $("#werkzeug");
    wz.innerHTML = out.werkzeug || "";
    wz.hidden = !out.werkzeug;
    if (out.werkzeug) bindeWerkzeug(wz, b);
  }
  const plus = $("#plus");
  plus.hidden = !out.plus;
  if (out.plus) plus.setAttribute("aria-label", out.plus);
  masse();
}
function masse() {
  const r = document.documentElement.style, wz = $("#werkzeug");
  r.setProperty("--nav-h", $(".nav").offsetHeight + "px");
  r.setProperty("--werkzeug-h", wz.hidden ? "0px" : wz.offsetHeight + "px");
}
addEventListener("resize", () => masse());

/* ---------- Meldungen ---------- */
function status(t, istFehler = false) {
  const el = $("#meldung");
  el.textContent = t;
  el.classList.toggle("fehler", istFehler);
  el.classList.add("an");
  clearTimeout(status.t);
  if (window.RB_MELDUNG) RB_MELDUNG.unten(el, t, istFehler); else status.t = setTimeout(() => el.classList.remove("an"), istFehler ? 6000 : 2200);
}
function fehler(e) {
  console.error(e);
  if (e instanceof NichtAngemeldet) { zeigeLogin("Die Anmeldung ist abgelaufen. Bitte erneut anmelden."); return; }
  status(e.message || String(e), true);
}
function standZeigen(t) { $("#stand").textContent = t; }
function standAktuell() {
  if (DEMO) { standZeigen("Demo · Beispieldaten"); return; }
  const n = OFFLINE.anzahl();
  if (n) { standZeigen(`Offline · ${n} Eingabe${n === 1 ? "" : "n"} warte${n === 1 ? "t" : "n"}`); return; }
  const z = new Date(S.geladenUm || Date.now());
  standZeigen(`Stand ${z.toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" })}`);
}

/* ---------- Blätter ---------- */
const LEISTE_SICHERN = `<button type="button" class="knopf" data-zu>Abbrechen</button><button type="submit" class="knopf primaer">Sichern</button>`;
const LEISTE_SCHLIESSEN = `<button type="button" class="knopf primaer" data-zu style="flex:1">Schließen</button>`;
const blattHtml = (titel, inhalt, leiste = LEISTE_SICHERN, formId = "bform") =>
  `<form class="blatt-form" id="${formId}" novalidate>
    <header class="blatt-titel"><h2 id="dlg-titel">${titel}</h2></header>
    <div class="blatt-inhalt">${inhalt}</div>
    <footer class="blatt-leiste">${leiste}</footer>
  </form>`;
function blattOeffnen(html, { dlg = $("#dlg"), klein = false } = {}) {
  dlg.className = "blatt" + (klein ? " klein" : "");
  dlg.innerHTML = html;
  $$("[data-zu]", dlg).forEach((b) => b.addEventListener("click", () => dlg.close()));
  if (!dlg.open) dlg.showModal();
  return dlg;
}
const blattOffen = () => $("#dlg").open || $("#dlg2").open;
// Tippen auf den abgedunkelten Hintergrund schließt das Blatt
for (const id of ["dlg", "dlg2"]) {
  const d = document.getElementById(id);
  d.addEventListener("click", (e) => { if (e.target === d) d.close(); });
}
// Kleine Abfragen (ersetzen prompt/confirm, Knöpfe unten)
function eingabe(titel, { label = "", wert = "", hinweis = "", modus = "text", ok = "Übernehmen", platzhalter = "", pflicht = false } = {}) {
  return new Promise((fertig) => {
    const dlg = $("#dlg2");
    blattOeffnen(blattHtml(titel, `
      <div class="feldgruppe"><div class="feld block"><label for="eg-wert">${esc(label)}</label>
      <input id="eg-wert" name="wert" value="${esc(wert)}" placeholder="${esc(platzhalter)}" ${modus === "zahl" ? 'inputmode="decimal"' : ""} autocomplete="off" style="text-align:left"></div></div>
      ${hinweis ? `<p class="vorschau">${hinweis}</p>` : ""}`,
      `<button type="button" class="knopf" data-zu>Abbrechen</button><button type="submit" class="knopf primaer">${esc(ok)}</button>`, "egform"), { dlg, klein: true });
    let wertRaus = null;
    $("#egform").addEventListener("submit", (e) => { e.preventDefault(); const roh = $("#eg-wert").value.trim();
      if (pflicht && !roh) { $("#eg-wert").focus(); status(`Bitte ausfüllen: ${label}`, true); return; }
      if (modus === "zahl" && roh && Number.isNaN(zahl(roh))) { $("#eg-wert").focus(); status("Bitte einen gültigen Betrag eingeben, z. B. 49,90", true); return; }
      wertRaus = $("#eg-wert").value; dlg.close(); });
    dlg.addEventListener("close", () => fertig(wertRaus), { once: true });
    setTimeout(() => $("#eg-wert")?.focus(), 60);
  });
}
function frage(titel, text, { ja = "Ja", gefahr = false } = {}) {
  return new Promise((fertig) => {
    const dlg = $("#dlg2");
    let antwort = false;
    blattOeffnen(blattHtml(titel, `<p style="margin:4px 4px 8px;color:var(--text-2)">${esc(text)}</p>`,
      `<button type="button" class="knopf" data-zu>Abbrechen</button><button type="submit" class="knopf primaer" ${gefahr ? 'style="background:var(--marke);color:var(--auf-akzent)"' : ""}>${esc(ja)}</button>`, "frform"), { dlg, klein: true });
    $("#frform").addEventListener("submit", (e) => { e.preventDefault(); antwort = true; dlg.close(); });
    dlg.addEventListener("close", () => fertig(antwort), { once: true });
  });
}

/* ---------- Heute ---------- */
function pegelSvg(p) {
  const H = 220, T = 8, B = 212, X0 = 10, X1 = 42;
  const roh = Math.max(p.stand, p.marke, 1) * 1.15;
  const schritt = Math.pow(10, Math.floor(Math.log10(roh)));
  const max = Math.ceil(roh / schritt) * schritt;
  const y = (v) => B - (Math.max(0, Math.min(v, max)) / max) * (B - T);
  const striche = [];
  for (let i = 0; i <= 20; i++) {
    const yy = B - (i / 20) * (B - T);
    striche.push(`<line x1="${X0}" x2="${X0 + (i % 5 === 0 ? 18 : i % 1 === 0 && i % 2 === 0 ? 11 : 7)}" y1="${yy}" y2="${yy}"/>`);
  }
  const ys = y(p.stand), ym = y(p.marke), yb = y(p.minimum);
  return `<svg class="pegel-svg" viewBox="0 0 64 ${H}" preserveAspectRatio="xMidYMax meet" role="img"
      aria-label="Pegel: laut Plan ${eur0(p.stand)}, Marke ${eur0(p.marke)}">
    <rect x="${X0}" y="${T}" width="${X1 - X0}" height="${B - T}" rx="3" fill="var(--flaeche-2)"/>
    ${p.stand > 0 ? `<rect x="${X0}" y="${ys}" width="${X1 - X0}" height="${B - ys}" fill="var(--wasser)"/>` : ""}
    ${p.minimum > 0 ? `<rect x="${X0}" y="${yb}" width="${X1 - X0}" height="${B - yb}" fill="var(--band)"/>` : ""}
    <g stroke="var(--text-2)" stroke-width="1.5" opacity=".7">${striche.join("")}</g>
    ${p.stand > 0 ? `<line x1="${X0}" x2="${X1}" y1="${ys}" y2="${ys}" stroke="var(--akzent)" stroke-width="2.5"/>` : ""}
    <line x1="4" x2="${X1 + 8}" y1="${ym}" y2="${ym}" stroke="var(--marke)" stroke-width="3" stroke-linecap="round"/>
    <path d="M${X1 + 10} ${ym}l8 -5v10z" fill="var(--marke)"/>
  </svg>`;
}

function viewHeute() {
  const d = S.daten, u = uebersicht(d), konto = hauptkonto(d), h = heute();
  const p = konto ? pegel(konto, h, d) : null;
  const weitere = d.listen.konten.filter((x) => x !== konto).map((x) => [x, sollHeute(x, d)]).filter(([, v]) => v);
  const quote = u.zug ? u.rc / u.zug : 0;
  const ampel = u.rc < 0 ? ["wichtig", "Plan geht nicht auf"] : quote < 0.05 ? ["tipp", "Knapp kalkuliert"] : ["gut", "Solide"];
  const variabel = u.vari + (u.ohne || 0);
  const anteil = (v) => (u.zug ? (Math.max(0, v) / u.zug) * 100 : 0);
  const kachel = (titel, wert, zeichen, cls = "") => `<div class="rc-kachel ${cls}"><span>${titel}</span><b class="num ${cls === "rc" && wert < 0 ? "neg" : ""}">${Math.round(wert) ? zeichen : ""}${zahl0(wert)}</b></div>`;

  const bis = new Date(h); bis.setDate(bis.getDate() + 30);
  const naechste = zahlungenZwischen(h, bis, d);
  const summe30 = naechste.reduce((s, b) => s + (b.konto === konto ? b.betrag : 0), 0);
  const zeigeN = S.alleNext ? 99 : 5;
  const ist = konto ? istStand(konto, d) : null;
  const istMarke = ist ? mindestbestand(konto, "gesamt", d, ist.tag) : null;
  const istAbstand = ist && istMarke ? ist.betrag - istMarke.betrag : null;
  const morgen = new Date(h); morgen.setDate(morgen.getDate() + 1);
  const jahrBis = new Date(h); jahrBis.setFullYear(jahrBis.getFullYear() + 1);
  const naechsteJ = p && p.zufuehrung > 0.5 ? zahlungenZwischen(morgen, jahrBis, d).find((b) => b.konto === konto && istJahresZahlung(b)) : null;

  const pegelKarte = p ? `
  <a class="karte pegel-karte" href="#kalender" aria-label="Heute mindestens ${eur0(p.marke)} auf ${esc(kurzKonto(konto))}, zum Kalender">
    <div class="pegel-text">
      <span class="pegel-label">Heute mindestens auf ${esc(kurzKonto(konto))}</span>
      <span class="pegel-wert num">${eur0(p.marke)}</span>
      <span class="pegel-abstand num ${p.abstand >= -0.5 ? "ueber" : "unter"}">${p.abstand >= -0.5 ? `${zahl0(p.abstand)} € über der Marke` : `${zahl0(p.abstand)} € unter der Marke`}</span>
      <ul class="pegel-zeilen num">
        <li><span><i class="punkt wasser"></i>Laut Plan heute</span><b class="${p.stand < 0 ? "neg" : ""}">${eur0(p.stand)}</b></li>
        <li><span><i class="punkt marke"></i>Marke (mindestens)</span><b>${eur0(p.marke)}</b></li>
        <li><span><i class="punkt band"></i>davon Monatsausgaben</span><b>${eur0(p.minimum)}</b></li>
        ${p.einmal > 0.5 ? `<li><span><i class="punkt marke"></i>davon Einmalzahlungen</span><b>${eur0(p.einmal)}</b></li>` : ""}
        ${ist ? `<li><span><i class="punkt ist"></i>Echt am ${datumText(ist.tag)}.</span><b>${eur0(ist.betrag)}</b></li>` : ""}
      </ul>
      ${istAbstand != null ? `<span class="pegel-ist ${istAbstand >= -0.5 ? "ueber" : "unter"}">Echter Stand ${zahl0(istAbstand)} € ${istAbstand >= -0.5 ? "über" : "unter"} der Marke</span>` : ""}
      ${weitere.length ? `<div class="pegel-weitere num">${weitere.map(([x, v]) => `<span>${esc(kurzKonto(x))} laut Plan <b>${eur0(v.saldo)}</b></span>`).join("")}</div>` : ""}
    </div>
    ${pegelSvg(p)}
  </a>
  ${p.zufuehrung > 0.5 ? `<section class="karte">
    <div class="karte-kopf"><h2>Rücklage Jahresausgaben</h2><span class="neben num">${eur0(p.zufuehrung)} im Monat</span></div>
    <div class="kal-zahlen num">
      <div class="kal-zahl"><span>Heute angespart laut Plan</span><b>${eur0(p.ruecklage)}</b></div>
      ${naechsteJ ? `<div class="kal-zahl"><span>Nächste: ${esc(naechsteJ.p.bezeichnung)}, ${datumText(naechsteJ.datum)}.</span><b>${eur0(-naechsteJ.betrag)}</b></div>` : ""}
    </div>
    <p class="hinweis">Am Monatsersten fließt ein Zwölftel aller jährlichen Zahlungen in die Rücklage, auch über den Jahreswechsel. So ist das Geld da, wenn sie fällig werden.</p>
  </section>` : ""}` : "";

  if (!d.posten.length) return { plus: "Neuen Posten anlegen", html: `<section class="karte">
    <h2>Willkommen bei Finanzen</h2>
    <p class="leise" style="margin:0">Tragt eure regelmäßigen Einnahmen und Ausgaben als Posten ein: Gehalt, Miete, Versicherungen, auch jährliche Zahlungen. Dann zeigt diese Seite, wie viel heute mindestens auf dem Konto sein muss.</p>
    <button class="knopf primaer" data-neu-posten>Ersten Posten anlegen</button>
  </section>` };
  if (typeof PV !== "undefined") PV.laden();
  return { plus: "Neuen Posten anlegen", html: `
  ${typeof PV !== "undefined" ? PV.karte(d) : ""}
  ${pegelKarte}
  <section class="karte">
    <div class="karte-kopf"><h2>Real Cash</h2><span class="status-text ${ampel[0]}">${ampel[1]}</span></div>
    <div class="rc-kacheln">
      ${kachel("Zugänge", u.zug, "+")}
      ${kachel("Fix", -u.fix, "−")}
      ${kachel("Variabel", -variabel, "−")}
      ${kachel("Frei", u.rc, u.rc < 0 ? "−" : "", "rc")}
    </div>
    <div class="anteil" aria-hidden="true"><span style="width:${anteil(u.fix)}%;background:var(--serie-1)"></span><span style="width:${anteil(variabel)}%;background:var(--serie-2)"></span><span style="width:${anteil(u.rc)}%;background:var(--serie-3)"></span></div>
    <p class="hinweis">Euro pro Monat. Jährliche Zahlungen sind anteilig umgelegt.</p>
  </section>
  <section class="karte">
    <div class="karte-kopf"><h2>Als Nächstes</h2><span class="neben num">30 Tage · ${summe30 >= 0 ? "+" : "−"}${eur0(Math.abs(summe30))}</span></div>
    ${naechste.length ? `<ul class="liste">${naechste.slice(0, zeigeN).map((b) => `
      <li><button class="zeile" data-edit="${b.p.id}">
        <span class="datum"><b class="num">${b.datum.getDate()}.</b>${MON_KURZ[b.datum.getMonth()]}</span>
        <span class="zeile-haupt"><span class="zeile-titel" style="display:block">${esc(b.p.bezeichnung)}</span><span class="zeile-sub">${esc(kurzKonto(b.konto))}</span></span>
        <span class="zeile-betrag"><span class="b1 num ${b.betrag > 0 ? "pos" : ""}">${b.betrag > 0 ? "+" : "−"}${eur(Math.abs(b.betrag))}</span></span>
      </button></li>`).join("")}</ul>
      ${naechste.length > zeigeN ? `<button class="mehr-knopf" data-alle-next>Alle ${naechste.length} anzeigen</button>` : ""}` : `<p class="leer">Keine Zahlungen in den nächsten 30 Tagen.</p>`}
  </section>
  ${hinweiseHtml()}
  ${auswertungHtml(u)}
  <p class="fuss">Berechnet auf diesem Gerät aus euren Plandaten. Keine Anlage- oder Steuerberatung.</p>` };
}

const STUFE_TEXT = { wichtig: "Wichtig", tipp: "Tipp", info: "Info", gut: "Gut" };
function hinweisHtml(e) {
  return `<details class="hw ${e.stufe}">
    <summary><span class="hw-icon">${ic(e.stufe)}</span>
      <span><span class="hw-titel" style="display:block">${esc(e.titel)}</span>
      <span class="hw-meta num">${STUFE_TEXT[e.stufe]}${e.wirkung ? ` · bis +${eur(e.wirkung)} im Monat` : ""}</span></span></summary>
    <div class="hw-body">
      <p>${esc(e.text)}</p>
      ${e.liste?.length ? `<ul class="hw-liste">${e.liste.map(([n, w, id]) => `<li><button data-edit="${id}"><span>${esc(n)}</span><span class="num leise">${esc(w)}</span></button></li>`).join("")}</ul>` : ""}
      <div class="hw-aktionen">
        ${(e.aktionen || []).map(([typ, wert, text]) => `<button class="knopf-klein primaer" data-aktion="${typ}" data-wert="${esc(wert)}">${esc(text)}</button>`).join("")}
        <button class="knopf-klein" data-ausblenden="${e.id}" data-schluessel="${esc(e.schluessel)}">${e.aus ? "Wieder einblenden" : "Ausblenden"}</button>
      </div>
    </div>
  </details>`;
}
function hinweiseHtml() {
  const alle = empfehlungen(), sichtbar = alle.filter((e) => !e.aus), aus = alle.filter((e) => e.aus);
  const erste = sichtbar.slice(0, 3), rest = sichtbar.slice(3);
  return `<section class="karte" id="hinweise">
    <div class="karte-kopf" style="margin-bottom:2px"><h2>Hinweise</h2><span class="neben">${sichtbar.length} offen</span></div>
    ${erste.length ? erste.map(hinweisHtml).join("") : `<p class="leer">Keine offenen Hinweise.</p>`}
    ${rest.length ? `<details class="unterklapp"><summary>${rest.length} weitere</summary>${rest.map(hinweisHtml).join("")}</details>` : ""}
    ${aus.length ? `<details class="unterklapp"><summary>${aus.length} ausgeblendet</summary>${aus.map(hinweisHtml).join("")}</details>` : ""}
  </section>`;
}
function auswertungHtml(u) {
  const d = S.daten, rc = u.rc;
  const balken = (titel, basis, teile) => {
    const pos = teile.map(([n, v, c]) => [n, Math.max(0, v), c, v]);
    const summe = pos.reduce((s, t) => s + t[1], 0) || 1;
    return `<div class="balken-block"><h3>${titel}</h3>
      <div class="anteil" style="height:12px;margin-top:0">${pos.map(([, v, c]) => `<span style="width:${(v / summe) * 100}%;background:${c}"></span>`).join("")}</div>
      <div class="balken-legende num">${pos.map(([n, , c, roh]) => `<span><i class="farbe" style="background:${c}"></i>${n}</span><span>${basis ? PROZ.format(roh / basis) : "–"}</span><span>${eur0(roh)}</span>`).join("")}</div>
    </div>`;
  };
  const c1 = "var(--serie-1)", c2 = "var(--serie-2)", c3 = "var(--serie-3)";
  const top = d.posten.filter((p) => p.richtung === "Abgang").sort((a, b) => monatswert(b) - monatswert(a)).slice(0, 10);
  const maxTop = monatswert(top[0] || { betrag: 1 }) || 1;
  const ver = {};
  for (const p of d.posten) if (p.richtung === "Abgang") ver[p.verursacher || "–"] = (ver[p.verursacher || "–"] || 0) + monatswert(p);
  const klapp = (titel, neben, inhalt) => `<details class="karte klapp"><summary><h2>${titel}</h2><span class="neben">${neben}</span></summary><div class="klapp-inhalt">${inhalt}</div></details>`;
  return `<h2 class="abschnitt">Auswertung</h2>
  ${klapp("Aufteilung der Zugänge", "Anteile", `
    ${balken("Kosten / Sparen", u.zug, [["Kosten", u.kosten, c1], ["Sparen", u.sparen, c2], ["Frei", rc, c3]])}
    ${balken("fix / variabel", u.zug, [["fix", u.fix, c1], ["variabel", u.vari, c2], ["Frei", rc, c3]])}
    ${balken("Kosten fix / variabel", u.kostenFix + u.kostenVar + rc, [["fix", u.kostenFix, c1], ["variabel", u.kostenVar, c2], ["Frei", rc, c3]])}
    ${balken("Sparen fix / variabel", u.sparenFix + u.sparenVar + rc, [["fix", u.sparenFix, c1], ["variabel", u.sparenVar, c2], ["Frei", rc, c3]])}
    <p class="hinweis">Anteile an den Zugängen (${eur0(u.zug)} im Monat). Sparraten zählen zu den Abgängen.</p>`)}
  ${klapp("Größte Abgänge", "pro Monat", `<ul class="liste">${top.map((p) => `<li><button class="zeile" data-edit="${p.id}">
      <span class="zeile-haupt"><span class="zeile-titel" style="display:block">${esc(p.bezeichnung)}</span>
      <span class="balken-klein" style="display:block"><span style="width:${(monatswert(p) / maxTop) * 100}%"></span></span></span>
      <span class="zeile-betrag"><span class="b1 num">${eur(monatswert(p))}</span></span></button></li>`).join("")}</ul>`)}
  ${klapp("Abgänge nach Verursacher", "Monat · Jahr", `<table class="rechnung num"><tbody>${Object.entries(ver).sort((a, b) => b[1] - a[1]).map(([n, v]) => `<tr><td>${esc(n)}</td><td>${eur(v)}</td><td>${eur0(v * 12)}</td></tr>`).join("")}</tbody></table>`)}`;
}

/* ---------- Plan (Posten) ---------- */
function postenZeile(p) {
  const mw = monatswert(p);
  const vorz = p.richtung === "Zugang" ? "+" : p.richtung === "Übertrag" ? "" : "−";
  const merkmale = [];
  if (p.richtung === "Übertrag") merkmale.push("Übertrag");
  if (p.kostenSparen === "Sparen") merkmale.push("Sparen");
  if (p.fixVariabel === "variabel") merkmale.push("variabel");
  if (intervall(p) > 1) merkmale.push(`alle ${intervall(p)} J.`);
  const einmal = p.rhythmus === "einmalig", ed = einmal ? einmalDatum(p) : null, vorbei = ed && ed < heute();
  if (vorbei) merkmale.push("vorbei");
  if (hatEnde(p)) merkmale.push(beendet(p) ? `beendet ${langDatum(vDatum(p.ende))}` : `endet ${langDatum(vDatum(p.ende))}`);
  const haupt = p.rhythmus === "jährlich" || einmal ? eur(p.betrag) : eur(mw);
  const neben = einmal ? (ed ? langDatum(ed) : "Termin offen") : p.rhythmus === "jährlich" ? `${eur(mw)} / Monat` : `${eur0(mw * 12)} / Jahr`;
  const kontoText = p.richtung === "Übertrag" ? `${kurzKonto(p.konto)} → ${kurzKonto(p.zielkonto)}` : kurzKonto(p.konto);
  return `<li><button class="zeile" data-edit="${p.id}">
    <span class="datum"><b class="num">${einmal && !ed ? "–" : einmal ? ed.getDate() + "." : p.tag + "."}</b>${einmal && !ed ? "offen" : einmal ? `${MON_KURZ[ed.getMonth()]} ${String(ed.getFullYear()).slice(2)}` : p.rhythmus === "jährlich" ? MON_KURZ[(p.monat || 1) - 1] : "mtl."}</span>
    <span class="zeile-haupt">
      <span class="zeile-titel" style="display:block">${esc(p.bezeichnung)}</span>
      <span class="zeile-sub"><span>${esc(kontoText)}</span>${merkmale.map((m) => `<span class="merkmal">${m}</span>`).join("")}${!p.betrag && p.richtung !== "Übertrag" ? `<span class="merkmal null">0 €</span>` : ""}</span>
    </span>
    <span class="zeile-betrag"><span class="b1 num ${p.richtung === "Zugang" ? "pos" : ""}" style="display:block">${vorz}${haupt}</span><span class="b2 num">${neben}</span></span>
  </button></li>`;
}
function viewPlan() {
  const f = S.filter, d = S.daten;
  const liste = d.posten.filter((p) => postenPasst(p, f)).sort((a, b) => sortKey(a) - sortKey(b));
  const mon = liste.filter((p) => p.rhythmus === "monatlich" || !p.rhythmus), jahr = liste.filter((p) => p.rhythmus === "jährlich"), einmal = liste.filter((p) => p.rhythmus === "einmalig");
  const summe = liste.filter((p) => p.richtung !== "Übertrag").reduce((s, p) => s + (p.richtung === "Zugang" ? 1 : -1) * monatswert(p), 0);
  const opt = (v, t) => `<option value="${esc(v)}" ${f.merkmal === v ? "selected" : ""}>${esc(t)}</option>`;
  const seg = (v, t) => `<button type="button" data-richtung="${v}" aria-pressed="${f.richtung === v}">${t}</button>`;
  const gefiltert = f.text || f.merkmal || f.richtung !== "alle";
  const werkzeug = `
    <div class="segment" role="group" aria-label="Richtung">${seg("alle", "Alle")}${seg("Abgang", "Abgänge")}${seg("Zugang", "Zugänge")}${seg("Übertrag", "Überträge")}</div>
    <div class="wz-zeile">
      <input class="feld-klein suche" type="search" placeholder="Suchen" value="${esc(f.text)}" id="suche" aria-label="Posten suchen" enterkeyhint="search">
      <select class="feld-klein" id="merkmal" aria-label="Filter">
        ${opt("", "Alle Merkmale")}${opt("ks:Kosten", "Kosten")}${opt("ks:Sparen", "Sparen")}${opt("fv:fix", "fix")}${opt("fv:variabel", "variabel")}
        ${opt("rh:monatlich", "monatlich")}${opt("rh:jährlich", "jährlich")}${opt("rh:einmalig", "einmalig")}
        ${d.listen.konten.map((k) => opt("konto:" + k, "Konto: " + kurzKonto(k))).join("")}
        ${d.listen.verursacher.map((k) => opt("ver:" + k, "Verursacher: " + k)).join("")}
      </select>
    </div>`;
  const html = `
  <div class="karte" style="padding:12px 16px;display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap">
    <span class="leise">${liste.length} Posten${gefiltert ? " (gefiltert)" : ""}</span>
    <span class="num" style="font-weight:500">${summe >= 0 ? "+" : "−"}${eur(Math.abs(summe))} / Monat</span>
  </div>
  ${mon.length ? `<section class="karte"><h2>Monatlich</h2><ul class="liste">${mon.map(postenZeile).join("")}</ul></section>` : ""}
  ${jahr.length ? `<section class="karte"><h2>Jährlich</h2><ul class="liste">${jahr.map(postenZeile).join("")}</ul></section>` : ""}
  ${einmal.length ? `<section class="karte"><h2>Einmalig geplant</h2><p class="leise" style="margin:0 0 6px">Ausgaben zählen ab heute voll bei „Heute mindestens“, auch mit offenem Termin. Eingänge zählen erst ab ihrem Datum. Nicht im Monatsschnitt.</p><ul class="liste">${einmal.map(postenZeile).join("")}</ul></section>` : ""}
  ${!liste.length ? `<p class="leer" style="text-align:center;margin:32px 0">${d.posten.length ? "Keine Posten zu diesem Filter." : "Noch keine Posten. Mit dem Plus-Knopf legt ihr den ersten an."}</p>` : ""}`;
  return { html, werkzeug, plus: "Neuen Posten anlegen" };
}

/* ---------- Kalender ---------- */
function schoeneSchritte(lo, hi) {
  const roh = (hi - lo) / 4, p = Math.pow(10, Math.floor(Math.log10(roh)));
  for (const f of [1, 2, 2.5, 5, 10]) if (roh <= f * p) return f * p;
  return 10 * p;
}
function kurzEuro(v) { return Math.abs(v) >= 1000 ? (v / 1000).toLocaleString("de-DE", { maximumFractionDigits: 1 }) + " T€" : Math.round(v) + " €"; }
function kurveSkala(k) {
  const werte = k.tage.map((t) => t.saldo);
  let lo = Math.min(0, ...werte), hi = Math.max(0, ...werte);
  if (hi - lo < 1) hi = lo + 1;
  const schritt = schoeneSchritte(lo, hi);
  return { werte, schritt, lo: Math.floor(lo / schritt) * schritt, hi: Math.ceil(hi / schritt) * schritt };
}
const KURVE = { W: 360, H: 200, L: 44, R: 8, T: 12, B: 22 };
function kurveSvg(k, markTag) {
  const { W, H, L, R, T, B } = KURVE;
  const { werte, schritt, lo, hi } = kurveSkala(k);
  const n = werte.length;
  const x = (i) => L + (i / (n - 1)) * (W - L - R);
  const y = (v) => T + (1 - (v - lo) / (hi - lo)) * (H - T - B);
  const linie = werte.map((v, i) => (i ? "L" : "M") + x(i).toFixed(1) + " " + y(v).toFixed(1)).join("");
  const flaeche = `${linie}L${x(n - 1).toFixed(1)} ${y(0).toFixed(1)}L${x(0).toFixed(1)} ${y(0).toFixed(1)}Z`;
  const ticks = [];
  for (let v = lo; v <= hi + 1e-6; v += schritt) ticks.push(v);
  const minI = werte.indexOf(Math.min(...werte));
  const monatsStarts = k.tage.map((t, i) => (t.datum.getDate() === 1 ? i : -1)).filter((i) => i >= 0);
  const mi = markTag ? k.tage.findIndex((t) => t.datum.getTime() === markTag.getTime()) : -1;
  const istHeute = markTag && markTag.getTime() === heute().getTime();
  return `<svg class="kurve" id="kurve" viewBox="0 0 ${W} ${H}" role="img" aria-label="Verlauf im Jahr, tiefster Stand ${eur(werte[minI])} am ${datumText(k.tage[minI].datum)}">
    <defs>
      <clipPath id="ueber0"><rect x="0" y="0" width="${W}" height="${y(0)}"/></clipPath>
      <clipPath id="unter0"><rect x="0" y="${y(0)}" width="${W}" height="${H}"/></clipPath>
    </defs>
    ${ticks.map((v) => `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="var(--linie)" stroke-width="1"/>
      <text x="${L - 6}" y="${y(v) + 3.5}" text-anchor="end">${kurzEuro(v)}</text>`).join("")}
    ${monatsStarts.filter((_, m) => m % 2 === 0).map((i) => `<text x="${x(i) + 2}" y="${H - 6}">${MON_KURZ[k.tage[i].datum.getMonth()]}</text>`).join("")}
    <path d="${flaeche}" fill="var(--wasser)" clip-path="url(#ueber0)"/>
    <path d="${flaeche}" fill="var(--marke)" opacity=".35" clip-path="url(#unter0)"/>
    <line x1="${L}" x2="${W - R}" y1="${y(0)}" y2="${y(0)}" stroke="var(--text-2)" stroke-width="1"/>
    <path d="${linie}" fill="none" stroke="var(--akzent)" stroke-width="2" stroke-linejoin="round"/>
    ${mi >= 0 ? `<line x1="${x(mi)}" x2="${x(mi)}" y1="${T}" y2="${H - B}" stroke="var(--text)" stroke-width="1" stroke-dasharray="3 3"/>
      <circle cx="${x(mi)}" cy="${y(werte[mi])}" r="5" fill="var(--text)" stroke="var(--flaeche)" stroke-width="2"/>
      <text x="${x(mi) > W - 80 ? x(mi) - 6 : x(mi) + 6}" y="${T + 8}" text-anchor="${x(mi) > W - 80 ? "end" : "start"}" style="fill:var(--text);font-weight:600">${istHeute ? "Heute" : datumText(markTag)} ${kurzEuro(werte[mi])}</text>` : ""}
    <circle cx="${x(minI)}" cy="${y(werte[minI])}" r="4.5" fill="var(--akzent)" stroke="var(--flaeche)" stroke-width="2"/>
    <text x="${Math.min(x(minI) + 8, W - 78)}" y="${Math.min(Math.max(y(werte[minI]) - 8, T + 22), H - B - 4)}" style="fill:var(--text)">Tief ${kurzEuro(werte[minI])}</text>
    <line id="kurve-x" x1="0" x2="0" y1="${T}" y2="${H - B}" stroke="var(--text-2)" stroke-width="1" visibility="hidden"/>
    <circle id="kurve-p" r="4" fill="var(--akzent)" stroke="var(--flaeche)" stroke-width="2" visibility="hidden"/>
    <rect id="kurve-hit" x="${L}" y="${T}" width="${W - L - R}" height="${H - T - B}" fill="transparent"/>
  </svg>`;
}
function kurveBewegen(svg, k) {
  const { W, H, L, R, T, B } = KURVE;
  const { werte, lo, hi } = kurveSkala(k);
  const hit = $("#kurve-hit", svg), lx = $("#kurve-x", svg), pt = $("#kurve-p", svg);
  const breite = W - L - R, hoehe = H - T - B;
  const bewegen = (ev) => {
    const r = svg.getBoundingClientRect();
    const sx = ((ev.clientX - r.left) / r.width) * W;
    const i = Math.max(0, Math.min(werte.length - 1, Math.round(((sx - L) / breite) * (werte.length - 1))));
    const cx = L + (i / (werte.length - 1)) * breite, cy = T + (1 - (werte[i] - lo) / (hi - lo)) * hoehe;
    lx.setAttribute("x1", cx); lx.setAttribute("x2", cx); lx.setAttribute("visibility", "visible");
    pt.setAttribute("cx", cx); pt.setAttribute("cy", cy); pt.setAttribute("visibility", "visible");
    const t = k.tage[i];
    const zeilen = t.posten.slice(0, 4).map((x) => `${x.betrag > 0 ? "+" : "−"}${eur(Math.abs(x.betrag))} ${x.p.bezeichnung}`);
    if (t.posten.length > 4) zeilen.push(`… und ${t.posten.length - 4} weitere`);
    tip(`${t.datum.toLocaleDateString("de-DE")}: ${eur(t.saldo)}${zeilen.length ? "\n" + zeilen.join("\n") : ""}`, ev.clientX, r.top + (cy / H) * r.height);
  };
  hit.addEventListener("pointermove", bewegen);
  hit.addEventListener("pointerdown", bewegen);
  hit.addEventListener("pointerleave", () => { tip(null); lx.setAttribute("visibility", "hidden"); pt.setAttribute("visibility", "hidden"); });
}
function tip(text, x, y) {
  const t = $("#tooltip");
  if (!text) { t.hidden = true; return; }
  t.textContent = text; t.hidden = false;
  const w = t.offsetWidth;
  t.style.left = Math.max(8, Math.min(innerWidth - w - 8, x - w / 2)) + "px";
  t.style.top = Math.max(8, y - t.offsetHeight - 14) + "px";
}

function viewKalender() {
  const d = S.daten;
  const konto = d.listen.konten.includes(S.kalKonto) ? S.kalKonto : hauptkonto(d);
  S.kalKonto = konto;
  const tag = S.kalDatum || heute();
  const j = tag.getFullYear();
  const k0 = kalender(konto, j, d);
  const k = kalenderAnsicht(k0, LS.get("kalAnsicht", "gesamt"));
  const istHeuteTag = tag.getTime() === heute().getTime();
  const gewTag = k.tage.find((t) => t.datum.getTime() === tag.getTime());
  const planWert = gewTag?.saldo ?? 0;
  const mind = mindestbestand(konto, k.ansicht, d, tag);
  const mindMonat = k.ansicht === "gesamt" ? mindestbestand(konto, "monat", d, tag) : null;
  const tagText = istHeuteTag ? "Heute" : "Am " + tag.toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit", year: "numeric" });
  const label = { gesamt: `${tagText} mindestens auf dem Konto`, jahr: `${tagText}: Puffer für Jahresausgaben`, monat: `${tagText}: Minimum für Monatsausgaben` }[k.ansicht];
  const erklaerung = { gesamt: "Damit sind alle geplanten Zahlungen der folgenden zwölf Monate gedeckt.", monat: "Nur die laufenden Zahlungen ohne jährliche Abgänge.", jahr: "Was zusätzlich zum Minimum für die kommenden Jahresausgaben bereitliegen sollte." }[k.ansicht];
  const abstand = planWert - (mind?.betrag ?? 0);
  const iso = isoDatum(tag);
  const ist = istStand(konto, d);
  const istMarke = ist ? mindestbestand(konto, "gesamt", d, ist.tag) : null;
  const istAbstand = ist && istMarke ? ist.betrag - istMarke.betrag : null;

  const monate = MONATE.map((name, m) => {
    const tage = k.tage.filter((t) => t.datum.getMonth() === m);
    const rein = tage.reduce((s, t) => s + t.rein, 0), raus = tage.reduce((s, t) => s + t.raus, 0);
    const gew = (t) => t.datum.getTime() === tag.getTime();
    const mitB = tage.filter((t) => t.posten.length || gew(t));
    return `<details class="monat" ${m === tag.getMonth() ? "open" : ""}>
      <summary><span class="monat-name">${name}</span><span class="monat-summen num"><span class="pos">+${eur0(rein)}</span><span class="ab">−${eur0(raus)}</span></span></summary>
      ${mitB.map((t) => `<div class="tag ${gew(t) ? "gewaehlt" : ""}">
        <div class="tag-kopf num"><span>${gew(t) ? (istHeuteTag ? "Heute · " : "Gewählt · ") : ""}${t.datum.toLocaleDateString("de-DE", { weekday: "short", day: "2-digit", month: "2-digit" })}</span><span>${eur0(t.saldo)}</span></div>
        ${t.posten.length ? t.posten.map((x) => `<div class="buchung"><span>${esc(x.p.bezeichnung)}</span><span class="num ${x.betrag > 0 ? "pos" : ""}">${x.betrag > 0 ? "+" : "−"}${eur(Math.abs(x.betrag))}</span></div>`).join("") : `<div class="buchung"><span class="leise">keine Buchungen</span></div>`}
      </div>`).join("")}
    </details>`;
  }).join("");

  const jahrKopf = k.ansicht === "gesamt"
    ? [`Laut Plan am 01.01.${j}`, eur(k.start),
      `Der Plan läuft über den Jahreswechsel weiter und rutscht in den nächsten fünf Jahren nie ins Minus. Allein für ${j} wären am Jahresanfang ${eur(k.sockel)} nötig.` +
      (k.tief < 0 ? ` <span class="neg">Tiefster Stand ${eur(k.tief)} am ${datumText(k.tiefTag)}.</span>` : ` Tiefster Stand ${eur(k.tief)} am ${datumText(k.tiefTag)}.`)]
    : k.ansicht === "jahr"
      ? [`Puffer für Jahresausgaben am 01.01.${j}`, eur(k.start), "Der Teil des Kontostands über dem Minimum für die Monatsausgaben."]
      : [`Minimum für Monatsausgaben am 01.01.${j}`, eur(k.start), "So viel braucht das Konto allein für die laufenden Zahlungen."];

  const werkzeug = `
  <div class="segment" role="group" aria-label="Sicht">${[["gesamt", "Gesamt"], ["monat", "Monatsausgaben"], ["jahr", "Jahresausgaben"]].map(([w, t]) => `<button type="button" data-ansicht="${w}" aria-pressed="${k.ansicht === w}">${t}</button>`).join("")}</div>
  <div class="wz-zeile">
    <select class="feld-klein" id="kal-konto" aria-label="Konto">${d.listen.konten.map((x) => `<option value="${esc(x)}" ${x === konto ? "selected" : ""}>${esc(kurzKonto(x))}</option>`).join("")}</select>
    <label class="feld-klein datum-wahl">${ic("datum")}<span class="num">${tag.toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit", year: "2-digit" })}</span><input type="date" id="kal-datum" value="${iso}" aria-label="Datum wählen"></label>
    ${istHeuteTag ? "" : `<button type="button" class="knopf-klein" data-kal-heute style="height:40px">Heute</button>`}
  </div>`;

  const html = `
  ${mind ? `<section class="karte">
    <span class="pegel-label">${label}</span>
    <div class="pegel-wert num">${eur0(mind.betrag)}</div>
    <p class="hinweis" style="margin-top:2px">${erklaerung}</p>
    <div class="kal-zahlen num">
      <div class="kal-zahl"><span>Laut Plan an diesem Tag</span><b class="${planWert < 0 ? "neg" : ""}">${eur0(planWert)}</b></div>
      <div class="kal-zahl"><span>Abstand zur Marke</span><b class="${abstand < -0.5 ? "neg" : "pos"}">${abstand >= -0.5 ? "+" : "−"}${zahl0(abstand)} €</b></div>
      ${mindMonat ? `<div class="kal-zahl"><span>davon Monatsausgaben</span><b>${eur0(mindMonat.betrag)}</b></div>
      <div class="kal-zahl"><span>davon Jahresausgaben</span><b>${eur0(Math.max(0, mind.betrag - (mind.einmal || 0) - mindMonat.betrag))}</b></div>
      ${mind.einmal > 0.5 ? `<div class="kal-zahl"><span>davon Einmalzahlungen</span><b>${eur0(mind.einmal)}</b></div>` : ""}` : ""}
    </div>
    ${k.ansicht === "gesamt" && istHeuteTag ? `
    ${ist ? `<div class="kal-zahlen num ist-vergleich">
      <div class="kal-zahl"><span>Echter Stand am ${datumText(ist.tag)}.</span><b>${eur0(ist.betrag)}</b></div>
      ${istAbstand != null ? `<div class="kal-zahl"><span>Abstand zur Marke an dem Tag</span><b class="${istAbstand < -0.5 ? "neg" : "pos"}">${istAbstand >= -0.5 ? "+" : "−"}${zahl0(istAbstand)} €</b></div>` : ""}
    </div>` : ""}
    <p class="hinweis">Der echte Kontostand dient nur zum Vergleich. Der Plan rechnet weiter automatisch.</p>
    <div class="hw-aktionen" style="margin-top:10px">
      <button class="knopf-klein primaer" data-abgleich>${ist ? "Neu eintragen" : "Echten Kontostand eintragen"}</button>
      ${DEMO ? "" : `<button class="knopf-klein" data-auszug>Kontoauszug abgleichen</button>`}
      ${DEMO ? "" : `<button class="knopf-klein" data-fints>Konten abrufen</button>`}
      ${ist ? `<button class="knopf-klein" data-ist-weg>Entfernen</button>` : ""}
    </div>` : ""}
  </section>` : ""}
  <section class="karte">
    <div class="karte-kopf"><h2>Jahr ${j}</h2><span class="neben">${esc(kurzKonto(konto))}</span></div>
    <span class="pegel-label" style="font-size:14px">${jahrKopf[0]}</span>
    <div class="num" style="font-size:22px;font-weight:600;margin:2px 0 4px">${jahrKopf[1]}</div>
    <p class="hinweis" style="margin:0 0 10px">${jahrKopf[2]}</p>
    ${kurveSvg(k, tag)}
    <p class="hinweis num">Stand Jahresende ${eur(k.tage[k.tage.length - 1].saldo)} (${k.ende >= 0 ? "+" : "−"}${eur(Math.abs(k.ende))} im Jahr)</p>
  </section>
  <section class="karte"><h2 style="margin-bottom:0">Monate</h2>${monate}</section>`;
  return { html, werkzeug };
}

/* ---------- Vermögen ---------- */
function herkunftChip(v) {
  const h = herkunft(v);
  if (h === "schaetzung") return `<span class="herkunft schaetzung">geschätzt</span>`;
  if (h === "beleg") return `<span class="herkunft beleg">belegt</span>`;
  return "";
}
function hochgerechnet(v) {
  if (!["kredit", "bauspar", "depot"].includes(v.typ) || !v.stichtag) return "";
  const st = vDatum(v.stichtag);
  return st && ratenSeit(st, heute()) > 0 && rateVon(v.id) > 0 ? `hochgerechnet ab ${monatJahr(st)}` : "";
}
const wertKlasse = (v, fehlt) => (fehlt ? "wert-fehlt" : herkunft(v) === "schaetzung" ? "wert-schaetzung" : "");
function viewVermoegen() {
  const d = S.daten, liste = vListe(d);
  if (!liste.length && !privatSummen(d).gruppen.length) {
    const v = vorschlaegeAusPosten(d);
    const zahlTyp = (t) => v.neu.filter((x) => x.typ === t).length;
    return { plus: "Vermögenswert anlegen", html: `<section class="karte">
      <h2>Vermögen</h2>
      <p class="leise" style="margin:0">Immobilien, Kredite, Bausparverträge und Depots mit Restschuld, Zins und Tilgung, Eigenkapital pro Objekt und Nettovermögen.</p>
      ${v.neu.length ? `<p class="hinweis">In euren Posten stecken ${[["immobilie", "Immobilien"], ["kredit", "Kredite"], ["bauspar", "Bausparverträge"], ["depot", "Depots/Konten"]].filter(([t]) => zahlTyp(t)).map(([t, n]) => `${zahlTyp(t)} ${n}`).join(", ")}.</p>
      <button class="knopf primaer" data-v-erkennen>Aus Posten anlegen</button>` : ""}
      <button class="knopf" data-v-neu>Selbst anlegen</button>
    </section>` };
  }
  const s = vermoegenSumme(d);
  const imms = liste.filter((v) => v.typ === "immobilie");
  const ohne = liste.filter((v) => v.typ !== "immobilie" && !(v.objekt && vFind(v.objekt, d)));
  const vorschlag = vorschlaegeAusPosten(d);
  return { plus: "Vermögenswert anlegen", html: `
  <section class="karte">
    <span class="pegel-label">Nettovermögen heute</span>
    <div class="pegel-wert num ${s.netto < 0 ? "neg" : ""}">${eur0(s.netto)}</div>
    <p class="hinweis" style="margin-top:2px">Vermögensaufbau <b class="num" style="color:var(--text)">${eur0(s.aufbau)}</b> im Monat: Tilgung ${eur0(s.tilgung)}, Sparraten ${eur0(s.sparen)}.</p>
    <div class="bilanz num">
      ${s.immo ? `<span>Immobilien</span><b>${eur0(s.immo)}</b>` : ""}
      ${s.bauspar ? `<span>Bausparguthaben</span><b>${eur0(s.bauspar)}</b>` : ""}
      ${s.depots ? `<span>Depots & Konten</span><b>${eur0(s.depots)}</b>` : ""}
      ${s.schulden ? `<span>Restschulden</span><b>−${eur0(s.schulden)}</b>` : ""}
      ${Math.abs(s.privatSchuld) >= 0.005 ? `<span>Privat geliehen</span><b>${eur0(-s.privatSchuld)}</b>` : ""}
      ${Math.abs(s.privatForderung) >= 0.005 ? `<span>Privat verliehen</span><b>${eur0(s.privatForderung)}</b>` : ""}
    </div>
    ${s.geschaetzt ? `<p class="hinweis"><span class="herkunft schaetzung">geschätzt</span> ${s.geschaetzt} ${s.geschaetzt === 1 ? "Wert ist" : "Werte sind"} geschätzt. Bei Gelegenheit durch einen belegten Wert ersetzen.</p>` : ""}
    ${s.fehlt ? `<p class="hinweis"><span class="wert-fehlt">${s.fehlt} Angaben fehlen.</span> Bis dahin sind die Summen unvollständig.</p>` : ""}
    ${s.luecke ? `<p class="hinweis"><span class="wert-fehlt">${esc(s.luecke)}</span> Das Nettovermögen ist unvollständig.</p>` : ""}
  </section>
  ${imms.map((imm) => immobilieKarte(imm, d)).join("")}
  ${ohne.length ? `<section class="karte"><h2>Ohne Objekt</h2><ul class="liste">${ohne.map((v) => vZeile(v, d)).join("")}</ul></section>` : ""}
  ${s.schulden || s.privatSchuld || s.privatForderung ? `<button type="button" class="mehr-knopf" data-zu-darlehen>Alle Darlehen ansehen</button>` : ""}
  ${vorschlag.neu.length ? `<button class="mehr-knopf" data-v-erkennen>${vorschlag.neu.length} weitere aus Posten erkennen</button>` : ""}
  <p class="hinweis" style="margin:12px 4px">Restschulden und Guthaben werden ab dem Stand-Datum mit Rate und Zins fortgeschrieben („hochgerechnet“), Depots ohne Kursentwicklung.</p>` };
}
function immobilieKarte(imm, d) {
  const r = objektRechnung(imm, d);
  const fehlt = r.wert == null;
  const vermietet = imm.nutzung === "vermietet";
  return `<section class="karte">
    <button class="objekt-kopf" data-v-edit="${esc(imm.id)}">
      <span class="v-icon">${ic("immobilie")}</span>
      <span style="flex:1;min-width:0"><b style="display:block">${esc(imm.name)}</b><span class="zeile-sub"><span>${vermietet ? "vermietet" : "selbst genutzt"}</span>${herkunftChip(imm)}</span></span>
      <span class="num ${wertKlasse(imm, fehlt)}" style="font-weight:600">${fehlt ? "Wert fehlt" : eur0(r.wert)}</span>
    </button>
    <div class="objekt-zahlen num">
      <div><span>Restschuld</span><b>${eur0(r.schulden)}</b></div>
      <div><span>Bausparen</span><b>${eur0(r.guthaben)}</b></div>
      <div><span>Eigenkapital</span><b>${r.eigenkapital == null ? "–" : eur0(r.eigenkapital)}</b></div>
    </div>
    ${r.beleihung != null ? `<div class="balken-klein" style="height:8px"><span style="width:${Math.min(100, r.beleihung * 100)}%"></span></div><p class="hinweis" style="margin-top:6px">Beleihung ${PROZ.format(r.beleihung)} (Schulden abzüglich Bausparguthaben, geteilt durch den Wert)</p>` : ""}
    ${vermietet || r.miete ? `<details class="unterklapp" style="margin-top:6px"><summary>Rechnung pro Monat</summary>
      <table class="rechnung num"><tbody>
      <tr><td>Mieteinnahmen</td><td>${eur(r.miete)}</td></tr>
      <tr><td>− Betriebskosten</td><td>${eur(-r.kosten)}</td></tr>
      <tr><td>− Zinsen</td><td>${eur(-r.zinsen)}</td></tr>
      <tr class="summe"><td>= Überschuss vor Tilgung</td><td class="${r.ueberschuss < 0 ? "neg" : ""}">${eur(r.ueberschuss)}</td></tr>
      <tr><td>− Tilgung & Bausparen</td><td>${eur(-(r.tilgung + r.bausparen))}</td></tr>
      <tr class="summe"><td>= Cashflow</td><td class="${r.cashflow < 0 ? "neg" : ""}">${eur(r.cashflow)}</td></tr>
      </tbody></table><p class="hinweis">Vor Steuern und ohne Instandhaltungsrücklage. Betriebskosten sind die mit dem Objekt verknüpften Posten.</p></details>` : ""}
    <ul class="liste" style="margin-top:4px">${[...r.kredite.map((x) => x.v), ...r.bauspar.map((x) => x.v)].map((v) => vZeile(v, d)).join("")}</ul>
    ${DEMO ? "" : `<button type="button" class="mehr-knopf" data-register="${imm.id}">${imm.register ? "Excel-Register öffnen" : "Excel-Register verknüpfen"}</button>`}
  </section>`;
}
function vZeile(v, d) {
  const obj = v.objekt && vFind(v.objekt, d);
  const anzeige = obj && v.name.toLowerCase().startsWith(obj.name.toLowerCase() + " - ") ? v.name.slice(obj.name.length + 3) : v.name;
  let sub = "", wert = "", fehlt = false;
  if (v.typ === "kredit") {
    const k = kreditProjektion(v, d);
    fehlt = k.Rheute == null || v.zins == null;
    wert = k.Rheute == null ? "Restschuld fehlt" : `−${eur0(k.Rheute)}`;
    sub = k.Rheute == null ? (v.nennbetrag ? `Darlehen ${eur0(v.nennbetrag)}` : "") :
      `${v.zins != null ? `${String(v.zins).replace(".", ",")} % · ` : ""}Rate ${eur0(k.rate)} = Zins ${eur0(k.zinsJetzt)} + Tilgung ${eur0(k.tilgJetzt)}` +
      (k.bis ? ` · bis ${monatJahr(k.bis)}: Rest ${eur0(k.Rbis)}` : "") +
      (k.tilgJetzt < 0.5 && k.rate > 0 ? " · tilgungsfrei" : k.restMonate ? ` · schuldenfrei ca. ${monatJahr(new Date(heute().getFullYear(), heute().getMonth() + k.restMonate, 1))}` : "");
  } else if (v.typ === "bauspar") {
    const b = bausparProjektion(v, d);
    fehlt = b.Gheute == null;
    wert = b.Gheute == null ? "Guthaben fehlt" : eur0(b.Gheute);
    sub = b.Gheute == null ? (v.bausparsumme ? `Bausparsumme ${eur0(v.bausparsumme)}` : "") :
      `Sparrate ${eur0(b.rate)}` + (b.summe ? ` · ${PROZ.format(b.Gheute / b.summe)} von ${eur0(b.summe)}` : "") +
      (b.erreicht ? " · Mindestguthaben erreicht" : b.mindestDatum ? ` · Mindestguthaben ca. ${monatJahr(b.mindestDatum)}` : "");
  } else if (v.typ === "depot") {
    const p = depotProjektion(v, d);
    fehlt = p.Wheute == null;
    wert = p.Wheute == null ? "Wert fehlt" : eur0(p.Wheute);
    sub = p.rate ? `Sparrate ${eur0(p.rate)} im Monat` : "";
  }
  const hoch = !fehlt ? hochgerechnet(v) : "";
  return `<li><button class="zeile" data-v-edit="${esc(v.id)}">
    <span class="v-icon">${ic(v.typ)}</span>
    <span class="zeile-haupt"><span class="zeile-titel" style="display:block">${esc(anzeige)}</span>
      <span class="zeile-sub"><span>${esc(sub) || VTYP[v.typ].name}</span>${!fehlt ? herkunftChip(v) : ""}${hoch ? `<span class="herkunft hoch">${hoch}</span>` : ""}</span></span>
    <span class="zeile-betrag"><span class="b1 num ${wertKlasse(v, fehlt)}">${wert}</span></span>
  </button></li>`;
}

/* ---------- Mehr ---------- */
function viewMehr() {
  const d = S.daten, konto = hauptkonto(d);
  const design = LS.get("design", "dunkel");
  const eintrag = (attr, titel, sub = "", wert = "", cls = "") => `<button class="eintrag ${cls}" ${attr}>
    <span class="e-text">${titel}${sub ? `<span class="e-sub">${sub}</span>` : ""}</span>${wert ? `<span class="e-wert num">${wert}</span>` : ""}${cls === "gefahr" ? "" : ic("pfeil", "pfeil")}</button>`;
  return { html: `
  <section class="gruppe"><h2>Planung</h2>
    ${eintrag("data-planung", "Hauptkonto", "Grundlage für Heute und die Hinweise", esc(kurzKonto(konto)))}
    ${eintrag("data-planung", "Rücklagen-Ziel", "", d.einstellungen.ruecklagenZiel ? eur0(d.einstellungen.ruecklagenZiel) : "keins")}
  </section>
  <section class="gruppe"><h2>Darstellung</h2>
    <div style="padding:6px 12px 12px"><div class="segment" role="group" aria-label="Darstellung">${[["dunkel", "Dunkel"], ["hell", "Hell"], ["automatisch", "Wie System"]].map(([w, t]) => `<button type="button" data-design="${w}" aria-pressed="${design === w}">${t}</button>`).join("")}</div></div>
  </section>
  <section class="gruppe"><h2>Export</h2>
    ${DEMO ? "" : eintrag("data-excel-onedrive", "Excel in OneDrive speichern", "Neben der Datendatei, Aufbau wie eure ursprüngliche Tabelle")}
    ${eintrag("data-excel", "Excel teilen oder herunterladen")}
    ${eintrag("data-selbstauskunft", "Selbstauskunft", "Für Bank oder Vermieter, als PDF druckbar")}
  </section>
  <section class="gruppe"><h2>Daten</h2>
    ${DEMO ? "" : `<div class="eintrag" style="cursor:default"><span class="e-text">Angemeldet als<span class="e-sub" id="m-konto">…</span></span></div>`}
    ${DEMO || nurNutzen() ? "" : eintrag("data-pfad", "Speicherort", esc(dateipfad()))}
    ${eintrag("data-export-json", "Sicherung herunterladen", "Alle Daten als JSON-Datei")}
    ${nurNutzen() ? "" : eintrag("data-import", "Daten importieren", "Ersetzt die aktuellen Daten")}
    ${DEMO ? "" : eintrag("data-neu-laden", "Neu laden", "Daten und App frisch holen")}
    ${DEMO ? eintrag("data-demo-reset", "Beispieldaten zurücksetzen", "", "", "gefahr") : eintrag("data-abmelden", "Abmelden", "", "", "gefahr")}
    <input type="file" accept="application/json,.json" id="m-datei" hidden>
  </section>
  <p class="fuss">${DEMO ? "Demo-Modus: Daten liegen nur in diesem Browser." : "Daten liegen ausschließlich in eurem OneDrive."}<br>Finanzen ${VERSION}</p>` };
}
function planungBlatt() {
  const d = S.daten, konto = hauptkonto(d);
  blattOeffnen(blattHtml("Planung", `
    <div class="feldgruppe">
      <div class="feld"><label for="e-konto">Hauptkonto</label><select id="e-konto" name="konto">${d.listen.konten.map((k) => `<option value="${esc(k)}" ${k === konto ? "selected" : ""}>${esc(kurzKonto(k))}</option>`).join("")}</select></div>
      <div class="feld"><label for="e-ziel">Rücklagen-Ziel</label><input id="e-ziel" name="ziel" inputmode="decimal" placeholder="0 €" value="${zahlFeld(d.einstellungen.ruecklagenZiel || "")}"></div>
    </div>
    <p class="vorschau">Den Bestand am Jahresanfang berechnet die App selbst, jahresübergreifend, sodass das Konto nie unter 0 € fällt.</p>`, LEISTE_SICHERN, "pform"));
  $("#pform").addEventListener("submit", async (e) => {
    e.preventDefault();
    const f = e.target, ziel = zahl(f.ziel.value), hk = f.konto.value;
    if (Number.isNaN(ziel)) { f.ziel.focus(); status("Betrag ungültig", true); return; }
    $("#dlg").close();
    await aendern((x) => { x.einstellungen.ruecklagenZiel = ziel || 0; x.einstellungen.kalenderKonto = hk; });
  });
}

/* ---------- Aufträge der Sprachsteuerung (sprachbefehl.js, gleicher Tab über sessionStorage) ----------
   Gespeichert wird nie direkt: Real Cash öffnet das ausgefüllte Formular, Peter bestätigt. */
async function kontostandEintragen(konto, wert = "") {
  const ein = await eingabe("Echter Kontostand", { label: `${kurzKonto(konto)} heute`, wert, modus: "zahl", pflicht: true, ok: "Eintragen", platzhalter: "z. B. 7.250,00",
    hinweis: "Den Stand aus der Banking-App eintragen, nach allen heutigen Buchungen. Er wird nur mit der Marke verglichen, der Plan bleibt automatisch." });
  if (ein == null || !ein.trim()) return;
  const betrag = Math.round(zahl(ein) * 100) / 100;
  if (Number.isNaN(betrag)) { status("Betrag ungültig", true); return; }
  const datum = isoDatum(heute());
  await aendern((x) => { x.einstellungen.istStand = { ...(x.einstellungen.istStand || {}), [konto]: { betrag, datum } }; }, "Eingetragen");
}
function auftragAusfuehren() {
  let a = null;
  try { a = JSON.parse(sessionStorage.getItem("rb.auftrag") || "null"); } catch (e) { a = null; }
  if (!a || a.modul !== "realcash" || !S.daten || Date.now() - (a.zeit || 0) > 10 * 60e3) return;
  sessionStorage.removeItem("rb.auftrag");
  const d = S.daten, zahlText = (n) => Number(n).toLocaleString("de-DE", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  if (a.art === "einmalzahlung") {
    formular({ id: uid(), richtung: a.richtung === "Zugang" ? "Zugang" : "Abgang", bezeichnung: a.bezeichnung || "", art: "Überweisung", rhythmus: "einmalig",
      datum: a.datum || undefined, tag: 1, monat: 1, intervall: 1, betrag: Number(a.betrag) || 0, fixVariabel: a.richtung === "Zugang" ? "-" : "variabel",
      kostenSparen: a.richtung === "Zugang" ? "-" : "Kosten", konto: hauptkonto(d) || "", verursacher: d.listen.verursacher[0] || "Gemeinschaft", notiz: "per Sprache", _neu: true });
    status("Bitte prüfen und speichern");
  }
  if (a.art === "kontostand") {
    const k = d.listen.konten.find((x) => a.konto && x.toLowerCase().includes(String(a.konto).toLowerCase())) || hauptkonto(d);
    S.kalKonto = k;
    kontostandEintragen(k, zahlText(a.betrag));
  }
  if (a.art === "vertragsende") vertragsende(a);
}
document.addEventListener("rb-auftrag", () => setTimeout(auftragAusfuehren, 50));

/* ---------- Kündigung aus Büro › Verträge (C242) ----------
   Auftrag { art: "vertragsende", name, anbieter, betrag, rhythmus, ende }: passenden Posten mit Enddatum öffnen.
   Eindeutig nur, wenn genau ein Posten im Namen passt; sonst wählt der Mensch. ende "" = Kündigung zurückgenommen. */
function vertragsPosten(a, d = S.daten) {
  const norm = (t) => String(t || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  const allgemein = /^(vertrag|personen|person|gmbh|versicherung|versicherungen|rueb|rub|und|fur|mit|der|die|das)$/;
  const woerter = [...new Set(norm(`${a.name} ${a.anbieter}`).split(/[^a-z0-9]+/).filter((w) => w.length > 2 && !allgemein.test(w)))];
  const teil = { monatlich: 1, "vierteljährlich": 3, "halbjährlich": 6, "jährlich": 12 }[a.rhythmus] || 1, monat = (Number(a.betrag) || 0) / teil;
  return d.posten.filter((p) => p.richtung === "Abgang" && p.rhythmus !== "einmalig").map((p) => {
    const text = norm(`${p.bezeichnung} ${p.notiz}`).split(/[^a-z0-9]+/);
    const name = woerter.filter((w) => text.includes(w)).length;
    const gleich = monat > 0 && Math.abs(monatswert({ ...p, ende: "" }, d) - monat) < 0.01;
    return { p, name, punkte: name * 2 + (gleich ? 1 : 0), sicher: name > 0 && gleich };
  }).sort((x, y) => y.punkte - x.punkte || x.p.bezeichnung.localeCompare(y.p.bezeichnung, "de"));
}
function vertragsende(a) {
  const alle = vertragsPosten(a), sicher = alle.filter((x) => x.sicher);
  const auf = (p) => { formular({ ...structuredClone(p), ende: a.ende || "" }); status(a.ende ? "Enddatum eingetragen – bitte prüfen und sichern" : "Enddatum entfernt – bitte prüfen und sichern"); };
  if (sicher.length === 1) return auf(sicher[0].p);
  const passend = alle.filter((x) => x.name), rest = alle.filter((x) => !x.name);
  const liste = (l) => `<ul class="liste">${l.map((x) => `<li><button type="button" class="zeile" data-ve="${esc(x.p.id)}"><span class="zeile-haupt"><span class="zeile-titel">${esc(x.p.bezeichnung)}</span></span><span class="zeile-betrag"><span class="b1 num">${eur(x.p.betrag)}</span></span></button></li>`).join("")}</ul>`;
  const dlg = blattOeffnen(blattHtml("Welcher Posten endet?", `<p class="vorschau">Vertrag „${esc(a.name)}“${a.betrag ? `, ${eur(Number(a.betrag))} ${esc(a.rhythmus || "")}` : ""}. Der gewählte Posten öffnet sich, gespeichert wird erst mit „Sichern“.</p>
    ${passend.length ? `<div class="gruppen-titel">Passt im Namen</div>${liste(passend)}` : ""}${rest.length ? `<div class="gruppen-titel">${passend.length ? "Weitere" : "Alle Ausgaben"}</div>${liste(rest)}` : ""}`,
    `<button type="button" class="knopf" data-zu style="flex:1">Abbrechen</button>`, "veform"));
  $$("[data-ve]", dlg).forEach((b) => b.addEventListener("click", () => auf(S.daten.posten.find((p) => p.id === b.dataset.ve))));
}

/* ---------- Posten bearbeiten ---------- */
function formular(p) {
  const d = S.daten, neu = !p || !!p._neu;
  const v = p ? structuredClone(p) : {
    id: uid(), richtung: "Abgang", bezeichnung: "", art: "Lastschrift", rhythmus: "monatlich", tag: 1, monat: 1, intervall: 1,
    betrag: 0, fixVariabel: "fix", kostenSparen: "Kosten", konto: hauptkonto(d) || "",
    verursacher: d.listen.verursacher[0] || "Gemeinschaft", notiz: "",
  };
  delete v._neu;
  const listen = structuredClone(d.listen);
  const seg = (name, wert, opts) => `<div class="segment" role="group">${opts.map(([w, t]) => `<button type="button" data-seg="${name}" data-wert="${esc(w)}" aria-pressed="${wert === w}">${t}</button>`).join("")}</div>`;
  const sel = (name, wert, opts, anzeige = (o) => o) => `<select name="${name}" id="f-${name}">${[...new Set([...(opts || []), ...(wert && !opts.includes(wert) ? [wert] : [])])].map((o) => `<option value="${esc(o)}" ${o === wert ? "selected" : ""}>${esc(anzeige(o))}</option>`).join("")}<option value="__neu">Neu …</option></select>`;
  const zeichne = () => {
    const ub = v.richtung === "Übertrag", jr = v.rhythmus === "jährlich", em = v.rhythmus === "einmalig";
    if (em) v.betragAuto = false;
    const tage = Array.from({ length: 31 }, (_, i) => i + 1);
    const inhalt = `
      <div class="feldgruppe">
        <div class="seg-feld">${seg("richtung", v.richtung, [["Abgang", "Abgang"], ["Zugang", "Zugang"], ["Übertrag", "Übertrag"]])}</div>
        <div class="feld"><label for="f-bez">Bezeichnung</label><input id="f-bez" name="bezeichnung" value="${esc(v.bezeichnung)}" placeholder="z. B. Strom" autocomplete="off"></div>
        <div class="feld"><label for="f-art">Zahlungsart</label>${sel("art", v.art, listen.arten)}</div>
      </div>
      <div class="gruppen-titel">Betrag und Termin</div>
      <div class="feldgruppe">
        <div class="seg-feld">${seg("rhythmus", v.rhythmus, [["monatlich", "Monatlich"], ["jährlich", "Jährlich"], ["einmalig", "Einmalig"]])}</div>
        ${ub && !em ? `<div class="seg-feld">${seg("betragAuto", v.betragAuto ? "1" : "0", [["1", "Summe Zielkonto"], ["0", "Fester Betrag"]])}</div>` : ""}
        ${ub && v.betragAuto && !em ? `<div class="feld"><span class="lbl">Betrag</span><span class="num">${eur(uebertragBetrag(v))}</span></div>` :
          `<div class="feld"><label for="f-betrag">${em ? "Betrag" : jr ? "Betrag pro Zahlung" : "Betrag pro Monat"}</label><input id="f-betrag" name="betrag" inputmode="decimal" value="${v.betrag ? zahlFeld(v.betrag) : ""}" placeholder="0,00 €"></div>`}
        ${jr ? `<div class="feld"><label for="f-monat">Monat</label><select id="f-monat" name="monat">${MONATE.map((m, i) => `<option value="${i + 1}" ${v.monat === i + 1 ? "selected" : ""}>${m}</option>`).join("")}</select></div>` : ""}
        ${em ? `<div class="feld"><label for="f-datum">Datum (leer = Termin offen)</label><input type="date" id="f-datum" name="datum" value="${esc(v.datum || "")}"></div>` : `<div class="feld"><label for="f-tag">${jr ? "Tag" : "Zahltag im Monat"}</label><select id="f-tag" name="tag">${tage.map((t) => `<option ${v.tag === t ? "selected" : ""}>${t}</option>`).join("")}</select></div>`}
        ${jr ? `<div class="feld"><label for="f-iv">Wiederholung</label><select id="f-iv" name="intervall">${[1, 2, 3, 4, 5].map((i) => `<option value="${i}" ${intervall(v) === i ? "selected" : ""}>${i === 1 ? "jedes Jahr" : `alle ${i} Jahre`}</option>`).join("")}</select></div>
          ${intervall(v) > 1 ? `<div class="feld"><label for="f-bj">Nächstes Mal im Jahr</label><input id="f-bj" name="bezugsjahr" inputmode="numeric" value="${v.bezugsjahr || new Date().getFullYear()}"></div>` : ""}` : ""}
        ${em ? "" : `<div class="feld"><label for="f-ende">Endet am (leer = läuft weiter)</label><input type="date" id="f-ende" name="ende" value="${esc(v.ende || "")}"></div>`}
      </div>
      ${v.rhythmus === "monatlich" && !ub ? `<div class="feldgruppe"><div class="feld block"><label for="f-staffel">Staffel (optional) – je Zeile: ab Datum und neuer Betrag</label><textarea id="f-staffel" name="staffeltext" rows="2" data-kein-diktat placeholder="01.01.2028 860,00">${esc((v.staffel || []).map((s) => `${s.ab.slice(8, 10)}.${s.ab.slice(5, 7)}.${s.ab.slice(0, 4)} ${zahlFeld(s.betrag)}`).join("\n"))}</textarea></div></div>` : ""}
      <p class="vorschau num" id="vorschau"></p>
      <div class="gruppen-titel">Zuordnung</div>
      <div class="feldgruppe">
        ${v.richtung === "Abgang" ? `
        <div class="seg-feld"><span class="lbl">fix / variabel</span>${seg("fixVariabel", v.fixVariabel, [["fix", "fix"], ["variabel", "variabel"]])}</div>
        <div class="seg-feld"><span class="lbl">Kosten / Sparen</span>${seg("kostenSparen", v.kostenSparen, [["Kosten", "Kosten"], ["Sparen", "Sparen"]])}</div>` : ""}
        <div class="feld"><label for="f-konto">${ub ? "Von Konto" : "Konto"}</label>${sel("konto", v.konto, listen.konten, kurzKonto)}</div>
        ${ub ? `<div class="feld"><label for="f-zielkonto">Auf Konto</label>${sel("zielkonto", v.zielkonto || "", listen.konten, kurzKonto)}</div>` : ""}
        <div class="feld"><label for="f-verursacher">Verursacher</label>${sel("verursacher", v.verursacher, listen.verursacher)}</div>
        ${vListe(d).length ? `<div class="feld"><label for="f-vk">Gehört zu</label><select id="f-vk" name="verknuepft"><option value="">nichts</option>${vListe(d).map((x) => `<option value="${x.id}" ${v.verknuepft === x.id ? "selected" : ""}>${esc(x.name)}</option>`).join("")}</select></div>` : ""}
        <div class="feld block"><label for="f-notiz">Notiz</label><textarea id="f-notiz" name="notiz" rows="2">${esc(v.notiz)}</textarea></div>
      </div>
      ${neu ? "" : `<div class="hw-aktionen" style="margin-top:14px"><button type="button" class="knopf-klein" data-dupl>Duplizieren</button><button type="button" class="knopf-klein" data-loeschen style="color:var(--marke)">Löschen</button></div>`}`;
    const scroll = $("#dlg .blatt-inhalt")?.scrollTop || 0;
    blattOeffnen(blattHtml(neu ? "Neuer Posten" : "Posten bearbeiten", inhalt, LEISTE_SICHERN, "fform"));
    $("#dlg .blatt-inhalt").scrollTop = scroll;
    vorschau();
    const f = $("#fform");
    f.addEventListener("input", () => { lesen(); vorschau(); });
    f.addEventListener("change", async (e) => {
      if (e.target.tagName === "SELECT" && e.target.value === "__neu") {
        const listeName = { konto: "konten", zielkonto: "konten", verursacher: "verursacher", art: "arten" }[e.target.name];
        lesen(true);
        const name = (await eingabe("Neuer Eintrag", { label: { konten: "Konto", verursacher: "Verursacher", arten: "Zahlungsart" }[listeName], pflicht: true }))?.trim();
        if (name) { if (!listen[listeName].includes(name)) listen[listeName].push(name); v[e.target.name] = name; }
        zeichne(); return;
      }
      lesen();
      if (["intervall", "zielkonto"].includes(e.target.name)) zeichne();
    });
    $$("[data-seg]", f).forEach((b) => b.addEventListener("click", () => {
      lesen();
      const n = b.dataset.seg, w = b.dataset.wert;
      v[n] = n === "betragAuto" ? w === "1" : w;
      if (n === "richtung") {
        if (w === "Zugang" || w === "Übertrag") { v.fixVariabel = "-"; v.kostenSparen = "-"; }
        else if (v.fixVariabel === "-") { v.fixVariabel = "fix"; v.kostenSparen = "Kosten"; }
        if (w === "Übertrag") { v.betragAuto ??= true; v.rhythmus = "monatlich"; v.zielkonto ||= listen.konten.find((k) => k !== v.konto) || ""; }
      }
      zeichne();
    }));
    f.addEventListener("submit", async (e) => {
      e.preventDefault(); lesen();
      if (!v.bezeichnung.trim()) { $("#f-bez").focus(); status("Bitte eine Bezeichnung eingeben", true); return; }
      if (Number.isNaN(v.betrag)) { $("#f-betrag").focus(); status("Betrag ungültig", true); return; }
      if (v.staffel === null) { $("#f-staffel")?.focus(); status("Staffel: je Zeile Datum und Betrag, z. B. 01.01.2028 860,00", true); return; }
      if (v.richtung === "Übertrag" && !v.zielkonto) { $("#f-zielkonto")?.focus(); status("Bitte ein Zielkonto wählen", true); return; }
      $("#dlg").close();
      await aendern((x) => {
        x.listen = { ...x.listen, konten: [...new Set([...x.listen.konten, ...listen.konten])], verursacher: [...new Set([...x.listen.verursacher, ...listen.verursacher])], arten: [...new Set([...x.listen.arten, ...listen.arten])] };
        const i = x.posten.findIndex((q) => q.id === v.id);
        const sauber = bereinigen(v);
        if (i >= 0) x.posten[i] = sauber; else x.posten.push(sauber);
      }, neu ? "Posten angelegt" : "Gespeichert");
    });
    $("[data-loeschen]", f)?.addEventListener("click", async () => {
      if (!(await frage("Posten löschen?", `„${v.bezeichnung}“ wird aus dem Plan entfernt.`, { ja: "Löschen", gefahr: true }))) return;
      $("#dlg").close();
      await aendern((x) => { x.posten = x.posten.filter((q) => q.id !== v.id); }, "Gelöscht");
    });
    $("[data-dupl]", f)?.addEventListener("click", () => formular({ ...structuredClone(v), id: uid(), bezeichnung: v.bezeichnung + " (Kopie)", _neu: true }));
  };
  const lesen = (ohneBetrag) => {
    const f = $("#fform"); if (!f) return;
    for (const [k, val] of new FormData(f).entries()) {
      if (val === "__neu") continue;
      if (k === "betrag") { if (!ohneBetrag) v.betrag = zahl(val); }
      else if (k === "staffeltext") v.staffel = staffelLesen(val);
      else if (["tag", "monat", "intervall", "bezugsjahr"].includes(k)) v[k] = Number(val) || undefined;
      else v[k] = val;
    }
  };
  const vorschau = () => {
    const el = $("#vorschau"); if (!el) return;
    if (Number.isNaN(v.betrag)) { el.textContent = "Bitte einen gültigen Betrag eingeben, z. B. 49,90"; return; }
    const mw = monatswert(v);
    if (v.rhythmus === "einmalig") {
      const t = einmalDatum(v), rein = v.richtung === "Zugang";
      if (!t) { el.textContent = rein ? "Termin offen – der Eingang zählt erst, wenn ein Datum eingetragen ist" : "Termin offen – zählt ab heute voll bei „Heute mindestens“"; return; }
      if (t < heute()) { el.textContent = `einmalig am ${langDatum(t)} (liegt in der Vergangenheit, zählt nicht mehr)`; return; }
      if (!rein) { el.textContent = `einmalig am ${langDatum(t)} – zählt ab heute voll bei „Heute mindestens“`; return; }
      let w = null; try { w = v.betrag > 0 ? wirkung(bereinigen(v)) : null; } catch (e) { w = null; }
      el.textContent = `Eingang am ${langDatum(t)} – zählt ab diesem Tag` + (w ? `. Laut Plan dann ${eur0(w.standMit)} statt ${eur0(w.standOhne)} auf ${kurzKonto(v.konto)}` +
        (Math.abs(w.markeMit - w.markeOhne) > 0.5 ? `; „Heute mindestens“ ${eur0(w.markeMit)} statt ${eur0(w.markeOhne)}` : "") : "");
      return;
    }
    el.textContent = v.rhythmus === "jährlich" ? `entspricht ${eur(mw)} pro Monat` : `entspricht ${eur(mw * 12)} pro Jahr`;
    if (v.staffel === null) el.textContent += " · Staffel noch unvollständig";
    else if (v.staffel?.length) el.textContent += ` · Staffel: ${v.staffel.map((s) => `ab ${s.ab.slice(8, 10)}.${s.ab.slice(5, 7)}.${s.ab.slice(0, 4)} ${eur(s.betrag)}`).join(", ")}`;
    if (hatEnde(v)) {
      const l = letzteZahlung(v), ende = vDatum(v.ende), danach = new Date(ende.getFullYear(), ende.getMonth(), ende.getDate() + 1);
      const weg = monatswert({ ...v, ende: "" }, S.daten, ende);
      el.textContent += ` · endet am ${langDatum(ende)}, ${l ? `letzte Zahlung am ${langDatum(l)}` : "keine Zahlung mehr"}`;
      if (v.richtung !== "Übertrag" && weg > 0.005) el.textContent += `. Real Cash ab ${langDatum(danach)}: ${v.richtung === "Zugang" ? "−" : "+"}${eur(weg)} im Monat`;
    }
  };
  zeichne();
  if (neu) setTimeout(() => $("#f-bez")?.focus(), 80);
}
// eine Kopie nur mit den Feldern, die zur gewählten Art gehören (wie Version 2.6)
const POSTEN_FELDER = ["id", "richtung", "bezeichnung", "art", "rhythmus", "tag", "betrag", "fixVariabel", "kostenSparen", "konto", "verursacher", "notiz", "monat", "intervall", "bezugsjahr", "zielkonto", "betragAuto", "verknuepft", "datum", "staffel", "ende", "_neu"];
// Staffel aus dem Textfeld: „01.01.2028 860,00“ je Zeile; leer = keine; null = Eingabe fehlerhaft
function staffelLesen(text) {
  const zeilen = String(text || "").split(/\n/).map((z) => z.trim()).filter(Boolean);
  const out = [];
  for (const z of zeilen) {
    const m = /^(\d{1,2})\.(\d{1,2})\.(\d{4})\s*[:;]?\s+(.+)$/.exec(z);
    const b = m ? zahl(m[4].replace(/€/g, "").trim()) : NaN;
    if (!m || !Number.isFinite(b)) return null;
    out.push({ ab: `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`, betrag: Math.round(b * 100) / 100 });
  }
  return out.sort((a, b) => a.ab.localeCompare(b.ab));
}
function bereinigen(v) {
  // Felder, die diese Version nicht kennt (neuere App), bleiben unverändert erhalten
  const fremd = Object.fromEntries(Object.entries(v).filter(([k]) => !POSTEN_FELDER.includes(k)));
  const p = { ...fremd, id: v.id, richtung: v.richtung, bezeichnung: v.bezeichnung.trim(), art: v.art, rhythmus: v.rhythmus, tag: v.tag || 1,
    betrag: Math.round((v.betrag || 0) * 100) / 100, fixVariabel: v.fixVariabel, kostenSparen: v.kostenSparen,
    konto: v.konto, verursacher: v.verursacher, notiz: v.notiz || "" };
  if (v.rhythmus === "jährlich") { p.monat = v.monat || 1; p.intervall = v.intervall || 1; if (p.intervall > 1) p.bezugsjahr = v.bezugsjahr || new Date().getFullYear(); }
  if (v.rhythmus === "einmalig") { const t = einmalDatum(v); if (t) { p.datum = v.datum; p.tag = t.getDate(); p.monat = t.getMonth() + 1; } else { delete p.datum; p.tag = 1; } }
  if (v.richtung === "Übertrag") { p.zielkonto = v.zielkonto; p.betragAuto = v.rhythmus === "einmalig" ? false : !!v.betragAuto; p.fixVariabel = "-"; p.kostenSparen = "-"; }
  if (v.richtung === "Zugang") { p.fixVariabel = "-"; p.kostenSparen = "-"; }
  if (v.verknuepft) p.verknuepft = v.verknuepft;
  if (v.rhythmus === "monatlich" && v.richtung !== "Übertrag" && Array.isArray(v.staffel) && v.staffel.length) p.staffel = v.staffel; else delete p.staffel;
  if (hatEnde(v)) p.ende = v.ende;
  return p;
}

/* ---------- Vermögen bearbeiten ---------- */
function vTypWaehlen() {
  blattOeffnen(blattHtml("Neuer Vermögenswert", `<div class="typ-wahl">${Object.entries(VTYP).map(([t, x]) => `<button type="button" data-typ="${t}"><span class="v-icon">${ic(t)}</span>${x.name}</button>`).join("")}</div>`,
    `<button type="button" class="knopf" data-zu style="flex:1">Abbrechen</button>`, "tform"), { klein: true });
  $$("[data-typ]", $("#dlg")).forEach((b) => b.addEventListener("click", () => vFormular(null, b.dataset.typ)));
}
function vFormular(alt, typNeu) {
  const d = S.daten, neu = !alt;
  const v = alt ? structuredClone(alt) : { id: uid(), typ: typNeu, name: "", stichtag: isoHeute(), notiz: "", ...(typNeu === "bauspar" ? { mindestProzent: 40 } : {}), ...(typNeu === "immobilie" ? { nutzung: "selbst" } : {}) };
  const t = v.typ;
  const geld = (name, label, wert, ph = "0,00 €") => `<div class="feld"><label for="v-${name}">${label}</label><input id="v-${name}" name="${name}" inputmode="decimal" placeholder="${ph}" value="${wert == null || wert === "" ? "" : zahlFeld(wert)}"></div>`;
  const datumFeld = (name, label, wert) => `<div class="feld"><label for="v-${name}">${label}</label><input id="v-${name}" name="${name}" type="date" value="${esc(wert || "")}"></div>`;
  const objekte = vListe(d).filter((x) => x.typ === "immobilie");
  const posten = d.posten.filter((p) => (t === "immobilie" ? true : p.richtung === "Abgang"));
  const verkn = verknuepftePosten(v.id, d);
  const pr = t === "kredit" ? kreditProjektion(v, d) : t === "bauspar" ? bausparProjektion(v, d) : t === "depot" ? depotProjektion(v, d) : null;
  let quelle = herkunft(v) || "beleg";
  blattOeffnen(blattHtml(VTYP[t].name, `
      <div class="feldgruppe">
        <div class="feld"><label for="v-name">Bezeichnung</label><input id="v-name" name="name" value="${esc(v.name)}" placeholder="${t === "immobilie" ? "z. B. Musterstr. 1" : "Bezeichnung"}" autocomplete="off"></div>
        ${t === "immobilie" ? `<div class="seg-feld"><div class="segment" role="group">${[["selbst", "Selbst genutzt"], ["vermietet", "Vermietet"]].map(([w, l]) => `<button type="button" data-nutzung="${w}" aria-pressed="${v.nutzung === w}">${l}</button>`).join("")}</div></div>` : ""}
        ${t !== "immobilie" ? `<div class="feld"><label for="v-objekt">Gehört zu Objekt</label><select id="v-objekt" name="objekt"><option value="">keins</option>${objekte.map((o) => `<option value="${o.id}" ${v.objekt === o.id ? "selected" : ""}>${esc(o.name)}</option>`).join("")}</select></div>` : ""}
      </div>
      <div class="gruppen-titel">${t === "immobilie" ? "Wert" : "Stand"}</div>
      <div class="feldgruppe">
        ${t === "immobilie" ? geld("wert", "Wert", v.wert) + datumFeld("wertDatum", "Stand vom", v.wertDatum || isoHeute()) + geld("kaufpreis", "Kaufpreis (optional)", v.kaufpreis, "–") : ""}
        ${t === "kredit" ? geld("restschuld", "Restschuld", v.restschuld) + datumFeld("stichtag", "Stand vom", v.stichtag) + geld("zins", "Sollzins % p. a.", v.zins, "z. B. 1,85") + datumFeld("zinsbindungBis", "Zinsbindung bis", v.zinsbindungBis) + geld("nennbetrag", "Ursprüngl. Darlehen", v.nennbetrag, "–") : ""}
        ${t === "bauspar" ? geld("guthaben", "Guthaben", v.guthaben) + datumFeld("stichtag", "Stand vom", v.stichtag) + geld("bausparsumme", "Bausparsumme", v.bausparsumme) + geld("zins", "Guthabenzins % p. a.", v.zins, "z. B. 0,1") + geld("mindestProzent", "Mindestguthaben in %", v.mindestProzent, "40") : ""}
        ${t === "depot" ? geld("wert", "Wert", v.wert) + datumFeld("stichtag", "Stand vom", v.stichtag) : ""}
        <div class="seg-feld"><span class="lbl">Herkunft des Werts</span><div class="segment" role="group">${[["beleg", "Belegt"], ["schaetzung", "Geschätzt"]].map(([w, l]) => `<button type="button" data-quelle="${w}" aria-pressed="${quelle === w}">${l}</button>`).join("")}</div></div>
        <div class="feld"><label for="v-qtext">Quelle (optional)</label><input id="v-qtext" name="quelleText" value="${esc(v.quelle?.text || "")}" placeholder="z. B. Jahresauszug 2025" autocomplete="off"></div>
      </div>
      ${pr && pr.rate ? `<p class="vorschau num">${t === "kredit" ? `Rate aus Posten: ${eur(pr.rate)} im Monat${pr.Rheute != null ? ` · Restschuld heute ca. ${eur0(pr.Rheute)}` : ""}` : `Sparrate aus Posten: ${eur(pr.rate)} im Monat`}</p>` : ""}
      ${t === "kredit" ? `<p class="vorschau">Restschuld, Zins und Zinsbindung stehen im Jahreskontoauszug der Bank. Vorausdarlehen (nur Zinsen) erkennt die App als „tilgungsfrei“.</p>` : ""}
      <div class="gruppen-titel">${t === "immobilie" ? "Verknüpfte Posten (Miete, Betriebskosten)" : t === "kredit" ? "Rate kommt aus Posten" : "Sparrate kommt aus Posten"}</div>
      <div class="feldgruppe">
        ${verkn.map((p) => `<div class="feld"><span class="lbl">${esc(p.bezeichnung)}</span><button type="button" class="knopf-klein" data-loesen="${p.id}">Lösen</button></div>`).join("")}
        <div class="feld"><label for="v-np">Posten hinzufügen</label><select id="v-np" name="neuerPosten"><option value="">auswählen</option>${posten.filter((p) => p.verknuepft !== v.id).map((p) => `<option value="${p.id}">${esc(p.bezeichnung)} (${eur0(monatswert(p, d))}/M)</option>`).join("")}</select></div>
      </div>
      <div class="feldgruppe" style="margin-top:12px"><div class="feld block"><label for="v-notiz">Notiz</label><textarea id="v-notiz" name="notiz" rows="2">${esc(v.notiz || "")}</textarea></div></div>
      ${neu ? "" : `<div class="hw-aktionen" style="margin-top:14px"><button type="button" class="knopf-klein" data-v-loeschen style="color:var(--marke)">Löschen</button></div>`}`, LEISTE_SICHERN, "vform"));
  const f = $("#vform");
  const loesen = new Set();
  $$("[data-nutzung]", f).forEach((b) => b.addEventListener("click", () => { v.nutzung = b.dataset.nutzung; $$("[data-nutzung]", f).forEach((x) => x.setAttribute("aria-pressed", x === b)); }));
  $$("[data-quelle]", f).forEach((b) => b.addEventListener("click", () => { quelle = b.dataset.quelle; $$("[data-quelle]", f).forEach((x) => x.setAttribute("aria-pressed", x === b)); }));
  $$("[data-loesen]", f).forEach((b) => b.addEventListener("click", () => { loesen.add(b.dataset.loesen); b.closest(".feld").remove(); }));
  f.addEventListener("submit", async (e) => {
    e.preventDefault();
    const fd = new FormData(f);
    v.name = String(fd.get("name") || "").trim();
    if (!v.name) { $("#v-name").focus(); status("Bitte eine Bezeichnung eingeben", true); return; }
    for (const k of ["wert", "kaufpreis", "restschuld", "zins", "nennbetrag", "guthaben", "bausparsumme", "mindestProzent"]) {
      if (!fd.has(k)) continue;
      const roh = String(fd.get(k)).trim(), n = zahl(roh);
      if (roh && Number.isNaN(n)) { $(`#v-${k}`).focus(); status(`${$(`label[for="v-${k}"]`)?.textContent.trim() || "Feld"}: Zahl ungültig`, true); return; }
      v[k] = roh ? n : null;
    }
    for (const k of ["stichtag", "zinsbindungBis", "wertDatum", "objekt", "notiz"]) if (fd.has(k)) v[k] = String(fd.get(k));
    // Herkunft: neues Feld "quelle"; "schaetzung" bleibt für ältere App-Versionen erhalten
    const qText = String(fd.get("quelleText") || "").trim();
    v.quelle = { art: quelle, ...(qText ? { text: qText } : {}) };
    if (quelle === "schaetzung") v.schaetzung = true; else delete v.schaetzung;
    if (!v.objekt) delete v.objekt;
    const neuerPosten = String(fd.get("neuerPosten") || "");
    $("#dlg").close();
    await aendern((x) => {
      x.vermoegen ||= [];
      const i = x.vermoegen.findIndex((q) => q.id === v.id);
      if (i >= 0) x.vermoegen[i] = v; else x.vermoegen.push(v);
      for (const p of x.posten) {
        if (loesen.has(p.id) && p.verknuepft === v.id) delete p.verknuepft;
        if (p.id === neuerPosten) p.verknuepft = v.id;
      }
    }, neu ? "Angelegt" : "Gespeichert");
  });
  $("[data-v-loeschen]", f)?.addEventListener("click", async () => {
    if (!(await frage("Eintrag löschen?", `„${v.name}“ wird entfernt. Verknüpfte Posten bleiben erhalten.`, { ja: "Löschen", gefahr: true }))) return;
    $("#dlg").close();
    await aendern((x) => {
      x.vermoegen = (x.vermoegen || []).filter((q) => q.id !== v.id).map((q) => (q.objekt === v.id ? { ...q, objekt: undefined } : q));
      for (const p of x.posten) if (p.verknuepft === v.id) delete p.verknuepft;
    }, "Gelöscht");
  });
}

/* ---------- Interaktion ---------- */
function bindeWerkzeug(wz, b) {
  if (b === "plan") {
    const suche = $("#suche", wz);
    suche.addEventListener("input", () => { S.filter.text = suche.value; LS.set("filter", S.filter); render(true); });
    $$("[data-richtung]", wz).forEach((x) => x.addEventListener("click", () => { S.filter.richtung = x.dataset.richtung; LS.set("filter", S.filter); render(); }));
    $("#merkmal", wz).addEventListener("change", (e) => { S.filter.merkmal = e.target.value; LS.set("filter", S.filter); render(); });
  }
  if (b === "kalender") {
    $("#kal-konto", wz).addEventListener("change", (e) => { S.kalKonto = e.target.value; render(); });
    $("#kal-datum", wz).addEventListener("change", (e) => {
      const [y, mo, da] = String(e.target.value || "").split("-").map(Number);
      if (y) { S.kalDatum = new Date(y, mo - 1, da); render(); }
    });
    $("[data-kal-heute]", wz)?.addEventListener("click", () => { S.kalDatum = null; render(); });
    $$("[data-ansicht]", wz).forEach((x) => x.addEventListener("click", () => { LS.set("kalAnsicht", x.dataset.ansicht); render(); }));
  }
}
function klick(main, sel, fn) { $$(sel, main).forEach((el) => el.addEventListener("click", (e) => fn(el, e))); }
function bindeInhalt(main, b) {
  klick(main, "[data-edit]", (el) => { const p = S.daten.posten.find((q) => q.id === el.dataset.edit); if (p) formular(p); });
  klick(main, "[data-neu-posten]", () => formular(null));
  klick(main, "[data-pv]", (el) => PV.oeffnen(el.dataset.pv));
  klick(main, "[data-alle-next]", () => { S.alleNext = true; render(true); });
  klick(main, "[data-ausblenden]", async (el) => {
    const id = el.dataset.ausblenden, key = el.dataset.schluessel;
    await aendern((x) => {
      const a = { ...(x.einstellungen.ausgeblendet || {}) };
      if (a[id] === key) delete a[id]; else a[id] = key;
      x.einstellungen.ausgeblendet = a;
    }, "Gespeichert");
  });
  klick(main, "[data-aktion]", (el) => {
    const typ = el.dataset.aktion, wert = el.dataset.wert;
    if (typ === "kalender") { S.kalKonto = hauptkonto(); S.kalDatum = null; location.hash = "#kalender"; }
    if (typ === "vermoegen") location.hash = "#vermoegen";
    if (typ === "filter") { S.filter = { text: wert, richtung: "alle", merkmal: "" }; LS.set("filter", S.filter); location.hash = "#plan"; }
  });
  if (b === "kalender") {
    const svg = $("#kurve", main);
    if (svg) kurveBewegen(svg, kalenderAnsicht(kalender(S.kalKonto, (S.kalDatum || heute()).getFullYear()), LS.get("kalAnsicht", "gesamt")));
    klick(main, "[data-abgleich]", () => kontostandEintragen(S.kalKonto));
    klick(main, "[data-auszug]", () => kontoauszugWaehlen(S.kalKonto));
    klick(main, "[data-fints]", () => { const c = fintsLesen(); if (fintsBereit(c) && c.zugaenge.length) fintsAbrufen(); else fintsVerwalten(); });
    klick(main, "[data-ist-weg]", async () => {
      const konto = S.kalKonto;
      await aendern((x) => { const a = { ...(x.einstellungen.istStand || {}) }; delete a[konto]; x.einstellungen.istStand = a; }, "Entfernt");
    });
  }
  if (b === "darlehen") bindeDarlehen(main);
  klick(main, "[data-zu-darlehen]", () => { location.hash = "#darlehen"; });
  if (b === "vermoegen" || b === "darlehen") {
    klick(main, "[data-v-edit]", (el) => vFormular(vFind(el.dataset.vEdit)));
    klick(main, "[data-register]", (el) => registerZeigen(vFind(el.dataset.register)));
    klick(main, "[data-v-neu]", () => vTypWaehlen());
    klick(main, "[data-v-erkennen]", async () => {
      const { neu, links } = vorschlaegeAusPosten(S.daten);
      if (!neu.length && !Object.keys(links).length) { status("Nichts Neues gefunden"); return; }
      await aendern((x) => {
        x.vermoegen = [...(x.vermoegen || []), ...neu];
        for (const p of x.posten) if (links[p.id] && !p.verknuepft) p.verknuepft = links[p.id];
      }, `${neu.length} Einträge angelegt`);
    });
  }
  if (b === "mehr") bindeMehr(main);
}
function bindeMehr(main) {
  if (!DEMO) kontoInfo().then((k) => {
    const el = $("#m-konto", main);
    if (el) el.textContent = k ? [k.name, k.mail && `(${k.mail})`].filter(Boolean).join(" ") : "unbekannt";
  });
  klick(main, "[data-planung]", () => planungBlatt());
  klick(main, "[data-design]", (el) => {
    LS.set("design", el.dataset.design); window.RB_THEMA?.setzen(el.dataset.design); design();
    $$("[data-design]", main).forEach((x) => x.setAttribute("aria-pressed", x === el));
  });
  klick(main, "[data-excel]", async (el) => {
    el.disabled = true;
    try { await teilenOderLaden(excelName(), await excelErzeugen()); status("Excel erstellt"); }
    catch (err) { fehler(new Error("Excel-Export fehlgeschlagen: " + err.message)); }
    finally { el.disabled = false; }
  });
  klick(main, "[data-excel-onedrive]", async (el) => {
    el.disabled = true; status("Excel wird gespeichert …");
    try { status("Gespeichert: " + (await excelNachOneDrive())); }
    catch (err) { fehler(err instanceof NichtAngemeldet ? err : new Error("Speichern fehlgeschlagen: " + err.message)); }
    finally { el.disabled = false; }
  });
  klick(main, "[data-selbstauskunft]", () => saDialog());
  klick(main, "[data-export-json]", () => herunterladen(`realcash-sicherung-${isoHeute()}.json`, JSON.stringify(S.daten, null, 1), "application/json"));
  klick(main, "[data-import]", () => $("#m-datei", main).click());
  $("#m-datei", main).addEventListener("change", async (e) => {
    const file = e.target.files[0]; if (!file) return;
    try {
      const neu = normalisieren(JSON.parse(await file.text()));
      if (!(await frage("Daten ersetzen?", `${neu.posten.length} Posten importieren. Die aktuellen Daten werden ersetzt.`, { ja: "Importieren", gefahr: true }))) return;
      await aendern((x) => { Object.keys(x).forEach((k) => delete x[k]); Object.assign(x, neu); }, "Importiert");
    } catch (err) { fehler(new Error("Datei konnte nicht gelesen werden: " + err.message)); }
    e.target.value = "";
  });
  klick(main, "[data-pfad]", async () => {
    const p = await eingabe("Speicherort", { label: "Ordner und Datei im OneDrive", wert: dateipfad(), hinweis: "Zum Beispiel: Finanzen/Real Cash App/realcash-daten.json" });
    if (p && p.trim() && p.trim() !== dateipfad()) { LS.set("dateipfad", p.trim().replace(/^\/+/, "")); LS.del("cache"); start(); }
  });
  klick(main, "[data-neu-laden]", async () => {
    try { await (await navigator.serviceWorker?.getRegistration())?.update(); } catch {}
    location.reload();
  });
  klick(main, "[data-abmelden]", async () => { if (await frage("Abmelden?", "Auf diesem Gerät abmelden. Die Daten im OneDrive bleiben unverändert.", { ja: "Abmelden", gefahr: true })) AUTH.abmelden(); });
  klick(main, "[data-demo-reset]", () => { LS.del("demo"); start(); });
}

/* ---------- Darstellung (pro Gerät, Standard: dunkel) ---------- */
function design() {
  const d = LS.get("design", "dunkel"), root = document.documentElement;
  if (d === "dunkel") root.setAttribute("data-theme", "dark");
  else if (d === "hell") root.setAttribute("data-theme", "light");
  else if (window.RB_THEMA) RB_THEMA.anwenden(); else root.removeAttribute("data-theme");
  const dunkel = d === "dunkel" || (d === "automatisch" && matchMedia("(prefers-color-scheme: dark)").matches);
  $('meta[name="theme-color"]').setAttribute("content", dunkel ? "#151515" : "#ffffff");
}
design();
matchMedia("(prefers-color-scheme: dark)").addEventListener?.("change", design);

/* ---------- Start ---------- */
function leereAnsicht(html) {
  $("#werkzeug").hidden = true; $("#plus").hidden = true; $(".nav").hidden = !S.daten; masse();
  if (!S.daten) $("#titel").textContent = "Finanzen";
  $("#inhalt").innerHTML = html;
}
function zeigeLogin(text) {
  standZeigen("");
  leereAnsicht(`<div class="login">
    <img src="icons/icon-192.png" alt="" width="72" height="72" style="border-radius:18px;margin:0 auto 18px;display:block">
    <h2>Anmelden</h2>
    <p>${esc(text || "Meldet euch mit eurem Microsoft-Konto an. Die Daten kommen direkt aus eurem OneDrive.")}</p>
    <button class="knopf primaer" id="btn-login">Mit Microsoft anmelden</button>
  </div>`);
  $("#btn-login").addEventListener("click", () => AUTH.anmelden());
}
function zeigeKeineDatei() {
  leereAnsicht(`<div class="login">
    <h2>Keine Datei gefunden</h2>
    <p>Im OneDrive gibt es unter „${esc(dateipfad())}“ keine Datendatei, und die Suche hat keine gefunden.</p>
    <button class="knopf primaer" id="btn-pfad">Speicherort eingeben</button>
    <button class="knopf" id="btn-imp">Sicherung importieren</button>
    <button class="knopf" id="btn-leer">Mit leerer Liste beginnen</button>
    <input type="file" accept="application/json,.json" id="imp-datei" hidden>
  </div>`);
  $("#btn-pfad").addEventListener("click", async () => {
    const p = await eingabe("Speicherort", { label: "Ordner und Datei im OneDrive", wert: dateipfad() });
    if (p && p.trim()) { LS.set("dateipfad", p.trim().replace(/^\/+/, "")); start(); }
  });
  $("#btn-imp").addEventListener("click", () => $("#imp-datei").click());
  $("#imp-datei").addEventListener("change", async (e) => {
    const file = e.target.files[0]; if (!file) return;
    try { await SPEICHER.schreiben(normalisieren(JSON.parse(await file.text())), false); status("Importiert"); render(); }
    catch (err) { fehler(err); }
  });
  $("#btn-leer").addEventListener("click", async () => {
    try { await SPEICHER.schreiben(normalisieren({ posten: [], listen: { konten: ["Girokonto"], verursacher: ["Gemeinschaft"] } }), false); render(); }
    catch (err) { fehler(err); }
  });
}
// Familie-Darlehen nachladen: erst der letzte Stand, damit das Nettovermögen nicht springt
async function familieDarlehenFrisch(zeichnen = true) {
  const stand = (x) => JSON.stringify([x?.liste, x?.fehler]), vorher = stand(S.familieDarlehen), f = await familieDarlehenLesen();
  if (!f) return;
  S.familieDarlehen = f;
  if (zeichnen && stand(f) !== vorher && S.daten && !blattOffen()) render();
}
async function start() {
  if (!DEMO && !S.familieDarlehen) { const l = LS.get("familieDarlehen", null); if (l) S.familieDarlehen = { liste: l }; }
  standZeigen(DEMO ? "Demo · Beispieldaten" : "Laden …");
  try {
    if (!DEMO) await AUTH.rueckkehr();
    const cache = !DEMO && LS.get("cache", null);
    if (!DEMO) OFFLINE.beobachten();
    const offen = !DEMO && OFFLINE.offen();
    if (offen && LS.get("token", null)) { S.daten = normalisieren(offen.lokal); render(); }   // eigene Offline-Eingaben zeigen
    else if (cache && !S.daten && LS.get("token", null)) { S.daten = normalisieren(cache.daten); render(); }
    await SPEICHER.laden();
    S.geladenUm = Date.now();
    render();
    standAktuell();
    auftragAusfuehren();
    // Erst die privaten Darlehen, dann die Monats-Excel: Sonst fehlten sie dort bis zum nächsten Monat
    (DEMO ? Promise.resolve() : familieDarlehenFrisch().catch((e) => console.warn("Familie-Darlehen", e))).then(() => { if (typeof VERBUND !== "undefined") VERBUND.start(); });
    if (!DEMO && typeof fintsTaeglich === "function") setTimeout(fintsTaeglich, 800);
  } catch (e) {
    if (e instanceof NichtAngemeldet) zeigeLogin();
    else if (e instanceof KeineDatei) zeigeKeineDatei();
    else if (S.daten) {
      const n = OFFLINE.anzahl();
      standZeigen(n ? `Offline · ${n} Eingabe${n === 1 ? "" : "n"} warte${n === 1 ? "t" : "n"}` : "Offline · letzter Stand");
      status("Offline: Sie können weiter eintragen – alles wird beim nächsten Online-Gang nachgetragen", true);
    }
    else zeigeLogin("Fehler: " + (e.message || e));
  }
}

window.addEventListener("hashchange", () => {
  const b = aktuellerBereich();
  if (ALTE_ADRESSEN[location.hash.slice(1)]) { history.replaceState(null, "", "#" + b); }
  render(); window.scrollTo(0, 0);
  const main = $("#inhalt"), r = S.wischRichtung;
  S.wischRichtung = null;
  main.classList.remove("rein-links", "rein-rechts");
  if (r && !matchMedia("(prefers-reduced-motion: reduce)").matches) { void main.offsetWidth; main.classList.add("rein-" + r); }
});

/* Wischen: nach links = nächster Bereich, nach rechts = vorheriger.
   Nicht am Bildschirmrand (Zurück-Geste), nicht auf der Kurve und in Feldern. */
(function wischen() {
  const main = $("#inhalt");
  let x0 = 0, y0 = 0, t0 = 0, aktiv = false;
  main.addEventListener("touchstart", (e) => {
    aktiv = false;
    if (e.touches.length !== 1 || blattOffen()) return;
    const t = e.touches[0];
    if (t.clientX < 24 || t.clientX > innerWidth - 24) return;
    if (e.target.closest("input, select, textarea, #kurve, .tabelle-scroll")) return;
    x0 = t.clientX; y0 = t.clientY; t0 = Date.now(); aktiv = true;
  }, { passive: true });
  main.addEventListener("touchend", (e) => {
    if (!aktiv) return;
    aktiv = false;
    const t = e.changedTouches[0], dx = t.clientX - x0, dy = t.clientY - y0;
    if (Math.abs(dx) < 70 || Math.abs(dx) < Math.abs(dy) * 2 || Date.now() - t0 > 700) return;
    const reihe = BEREICHE.map(([x]) => x);
    const j = reihe.indexOf(aktuellerBereich()) + (dx < 0 ? 1 : -1);
    if (j < 0 || j >= reihe.length) return;
    S.wischRichtung = dx < 0 ? "links" : "rechts";
    location.hash = "#" + reihe[j];
  }, { passive: true });
  main.addEventListener("touchcancel", () => { aktiv = false; }, { passive: true });
})();

$("#plus").addEventListener("click", () => { if (S.daten) ({ vermoegen: vTypWaehlen, darlehen: darlehenWaehlen }[aktuellerBereich()] || (() => formular(null)))(); });
{
  const b = ALTE_ADRESSEN[location.hash.slice(1)];
  if (!location.hash || b) history.replaceState(null, "", "#" + (b || "heute"));
}
if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("sw.js").catch(() => {});

/* Automatisch aktuell halten: beim Zurückkehren in die App und alle 15 Minuten
   Daten frisch aus OneDrive holen, nach Mitternacht neu rechnen, neue App-Version suchen.
   Nicht, solange ein Blatt offen ist. */
let rechenTag = heute().getTime();
async function auffrischen(erzwingen = false) {
  if (document.hidden || blattOffen() || !S.daten) return;
  const neuerTag = heute().getTime() !== rechenTag;
  rechenTag = heute().getTime();
  try { (await navigator.serviceWorker?.getRegistration())?.update(); } catch {}
  if (DEMO) { if (neuerTag) render(); return; }
  if (!erzwingen && !neuerTag && Date.now() - (S.geladenUm || 0) < 5 * 60 * 1000) return;
  const vorher = JSON.stringify(S.daten);
  try {
    await SPEICHER.laden();
    S.geladenUm = Date.now(); standAktuell();
    familieDarlehenFrisch();
    if (!neuerTag && JSON.stringify(S.daten) === vorher) return; // nichts Neues: aufgeklappte Karten und Scrollstand bleiben
    render(); status("Aktualisiert");
  } catch (e) { if (e instanceof NichtAngemeldet) zeigeLogin(); else if (neuerTag) render(); }
}
document.addEventListener("visibilitychange", () => { if (!document.hidden) auffrischen(); });
addEventListener("focus", () => auffrischen());
setInterval(() => { if (Date.now() - (S.geladenUm || 0) > 15 * 60 * 1000 || heute().getTime() !== rechenTag) auffrischen(true); }, 60 * 1000);
if ("serviceWorker" in navigator && navigator.serviceWorker.controller) {
  let neuGeladen = false;
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (neuGeladen) return;
    const los = () => { if (blattOffen()) { setTimeout(los, 5000); return; } neuGeladen = true; location.reload(); };
    los();
  });
}
start();

// für Tests
window.__rc = { S, uebersicht, kalender, mindestbestand, pegel, empfehlungen, vermoegenSumme, privatSummen };
