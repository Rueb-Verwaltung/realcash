/* Real Cash – Vermögen: Immobilien, Kredite, Bausparverträge, Depots/Konten.
   Wird vor app.js geladen und enthält nur Funktionen; alle Berechnungen laufen lokal.
   Posten werden über das Feld "verknuepft" (ID eines Vermögenswerts) zugeordnet. */
"use strict";

const VTYP = {
  immobilie: { name: "Immobilie", icon: "M12 3 2 11h3v9h6v-6h2v6h6v-9h3L12 3Z" },
  kredit: { name: "Kredit", icon: "M4 6h16v2H4V6Zm0 5h16v7H4v-7Zm2 2v3h5v-3H6Z" },
  bauspar: { name: "Bausparvertrag", icon: "M5 21V10l7-6 7 6v11h-5v-6h-4v6H5Zm7-9.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3Z" },
  depot: { name: "Depot / Konto", icon: "M3 17h3v4H3v-4Zm5-5h3v9H8v-9Zm5 3h3v6h-3v-6Zm5-8h3v14h-3V7ZM4 13l5-5 4 3 7-7 1 1-8 8-4-3-4 4-1-1Z" },
};

/* ---------- Hilfsfunktionen ---------- */
const vListe = (d = S.daten) => d.vermoegen || [];
const vFind = (id, d = S.daten) => vListe(d).find((v) => v.id === id);
const vDatum = (s) => (s ? new Date(s + "T00:00:00") : null);
const isoHeute = () => { const h = heute(); return `${h.getFullYear()}-${String(h.getMonth() + 1).padStart(2, "0")}-${String(h.getDate()).padStart(2, "0")}`; };
const monatJahr = (dt) => (dt ? `${String(dt.getMonth() + 1).padStart(2, "0")}/${dt.getFullYear()}` : "–");
// Anzahl der Monatszahlungen zwischen zwei Daten (vereinfachend: volle Kalendermonate)
const monateZwischen = (a, b) => (b.getFullYear() - a.getFullYear()) * 12 + (b.getMonth() - a.getMonth());
// Anzahl Monatszahlungen seit dem Stichtag (Stichtag = Tag einer Zahlung): die nächste zählt erst am selben Tag im Folgemonat
const ratenSeit = (a, b) => Math.max(0, monateZwischen(a, b) - (b.getDate() < a.getDate() ? 1 : 0));
const verknuepftePosten = (id, d = S.daten) => d.posten.filter((p) => p.verknuepft === id);
// monatliche Zahlung auf einen Vermögenswert (Rate bzw. Sparrate) aus den verknüpften Abgängen
const rateVon = (id, d = S.daten) => verknuepftePosten(id, d).filter((p) => p.richtung === "Abgang").reduce((s, p) => s + monatswert(p, d), 0);
const zahlOderNull = (n) => (typeof n === "number" && Number.isFinite(n) ? n : null);

/* ---------- Projektionen ---------- */
function kreditProjektion(v, d = S.daten) {
  const R0 = zahlOderNull(v.restschuld), i = (zahlOderNull(v.zins) ?? 0) / 100, rate = rateVon(v.id, d);
  const start = vDatum(v.stichtag) || heute();
  const fortschreiben = (R, n) => {
    for (let k = 0; k < n && R > 0.005; k++) { const z = (R * i) / 12; R = Math.max(0, R - Math.max(0, rate - z)); }
    return R;
  };
  if (R0 == null) return { rate, vollstaendig: false };
  const Rheute = fortschreiben(R0, ratenSeit(start, heute()));
  const zinsJetzt = (Rheute * i) / 12;
  const tilgJetzt = Math.max(0, Math.min(rate - zinsJetzt, Rheute));
  const bis = vDatum(v.zinsbindungBis);
  const Rbis = bis ? fortschreiben(R0, Math.max(0, monateZwischen(start, bis))) : null;
  let R = Rheute, n = 0;
  if (tilgJetzt > 0.005) while (R > 0.005 && n < 1200) { R -= rate - (R * i) / 12; n++; }
  return { rate, Rheute, zinsJetzt, tilgJetzt, Rbis, bis, restMonate: tilgJetzt > 0.005 && n < 1200 ? n : null,
    vollstaendig: v.zins != null && rate > 0 };
}
function bausparProjektion(v, d = S.daten) {
  const G0 = zahlOderNull(v.guthaben), g = (zahlOderNull(v.zins) ?? 0) / 100, rate = rateVon(v.id, d);
  const start = vDatum(v.stichtag) || heute();
  if (G0 == null) return { rate, vollstaendig: false };
  let G = G0;
  for (let k = 0; k < ratenSeit(start, heute()); k++) G = G * (1 + g / 12) + rate;
  const summe = zahlOderNull(v.bausparsumme), mindest = summe ? (summe * (v.mindestProzent ?? 40)) / 100 : null;
  let n = 0, H = G;
  if (mindest && rate > 0) while (H < mindest && n < 600) { H = H * (1 + g / 12) + rate; n++; }
  const erreicht = mindest && G >= mindest;
  const mindestDatum = mindest && !erreicht && n < 600 ? new Date(heute().getFullYear(), heute().getMonth() + n, 1) : null;
  return { rate, Gheute: G, summe, mindest, erreicht, mindestDatum, vollstaendig: summe != null };
}
function depotProjektion(v, d = S.daten) {
  const W0 = zahlOderNull(v.wert), rate = rateVon(v.id, d);
  if (W0 == null) return { rate, vollstaendig: false };
  const n = ratenSeit(vDatum(v.stichtag) || heute(), heute());
  return { rate, Wheute: W0 + n * rate, vollstaendig: true };
}

function objektRechnung(imm, d = S.daten) {
  const kredite = vListe(d).filter((v) => v.typ === "kredit" && v.objekt === imm.id).map((v) => ({ v, k: kreditProjektion(v, d) }));
  const bauspar = vListe(d).filter((v) => v.typ === "bauspar" && v.objekt === imm.id).map((v) => ({ v, b: bausparProjektion(v, d) }));
  const posten = verknuepftePosten(imm.id, d);
  const miete = posten.filter((p) => p.richtung === "Zugang").reduce((s, p) => s + monatswert(p, d), 0);
  const kosten = posten.filter((p) => p.richtung === "Abgang").reduce((s, p) => s + monatswert(p, d), 0);
  const zinsen = kredite.reduce((s, x) => s + (x.k.zinsJetzt || 0), 0);
  const tilgung = kredite.reduce((s, x) => s + (x.k.tilgJetzt || 0), 0);
  const raten = kredite.reduce((s, x) => s + x.k.rate, 0);
  const bausparen = bauspar.reduce((s, x) => s + x.b.rate, 0);
  const schulden = kredite.reduce((s, x) => s + (x.k.Rheute || 0), 0);
  const guthaben = bauspar.reduce((s, x) => s + (x.b.Gheute || 0), 0);
  const wert = zahlOderNull(imm.wert);
  return {
    kredite, bauspar, miete, kosten, zinsen, tilgung, raten, bausparen, schulden, guthaben, wert,
    ueberschuss: miete - kosten - zinsen,                 // Ergebnis vor Tilgung und Steuern
    cashflow: miete - kosten - raten - bausparen,          // was das Objekt monatlich vom Konto braucht/bringt
    eigenkapital: wert != null ? wert - schulden + guthaben : null,
    beleihung: wert ? Math.max(0, schulden - guthaben) / wert : null,
  };
}

function vermoegenSumme(d = S.daten) {
  let immo = 0, bauspar = 0, depots = 0, schulden = 0, tilgung = 0, sparen = 0, fehlt = 0;
  for (const v of vListe(d)) {
    if (v.typ === "immobilie") { if (zahlOderNull(v.wert) == null) fehlt++; else immo += v.wert; }
    if (v.typ === "kredit") { const k = kreditProjektion(v, d); if (k.Rheute == null) fehlt++; else { schulden += k.Rheute; tilgung += k.tilgJetzt; } if (v.zins == null) fehlt++; }
    if (v.typ === "bauspar") { const b = bausparProjektion(v, d); if (b.Gheute == null) fehlt++; else bauspar += b.Gheute; sparen += b.rate; }
    if (v.typ === "depot") { const p = depotProjektion(v, d); if (p.Wheute == null) fehlt++; else depots += p.Wheute; sparen += p.rate; }
  }
  return { immo, bauspar, depots, schulden, netto: immo + bauspar + depots - schulden, aufbau: tilgung + sparen, tilgung, sparen, fehlt };
}

/* ---------- Aus Posten erkennen ---------- */
const RE_V_KREDIT = /kredit|darlehen/i, RE_V_BAUSPAR = /bauspar/i, RE_V_DEPOT = /trade republic|depot|etf|sparplan|investment|tagesgeld/i;
function betragAusName(s) {
  const m = String(s).match(/\(([\d.]+(?:,\d+)?)\s*€?\)/);
  return m ? zahl(m[1]) : null;
}
function objektPraefix(s) {
  const m = String(s).match(/^(.+?)\s+-\s+/);
  return m && /\d/.test(m[1]) ? m[1].trim() : null;
}
function vorschlaegeAusPosten(d) {
  const neu = [], links = {};
  const bekannt = new Set(vListe(d).map((v) => v.name.toLowerCase()));
  const offen = d.posten.filter((p) => !p.verknuepft);
  // Immobilien aus Adress-Präfixen ("Musterstr. 1 - …")
  const objekte = {};
  for (const p of offen) {
    const pre = objektPraefix(p.bezeichnung);
    if (!pre) continue;
    objekte[pre] ||= { vermietet: false };
    if (p.richtung === "Zugang" && /miete|pacht/i.test(p.bezeichnung)) objekte[pre].vermietet = true;
  }
  const objId = {};
  for (const [name, o] of Object.entries(objekte)) {
    const vorh = vListe(d).find((v) => v.typ === "immobilie" && v.name.toLowerCase() === name.toLowerCase());
    if (vorh) { objId[name] = vorh.id; continue; }
    const id = uid();
    objId[name] = id;
    neu.push({ id, typ: "immobilie", name, nutzung: o.vermietet ? "vermietet" : "selbst", wert: null, notiz: "" });
  }
  for (const p of offen) {
    if (p.richtung !== "Abgang" && !objektPraefix(p.bezeichnung)) continue;
    const pre = objektPraefix(p.bezeichnung);
    const kurz = p.bezeichnung.replace(/\s*\([^)]*\)\s*$/, "").trim();
    let typ = null;
    if (p.richtung === "Abgang" && RE_V_BAUSPAR.test(p.bezeichnung)) typ = "bauspar";
    else if (p.richtung === "Abgang" && RE_V_KREDIT.test(p.bezeichnung)) typ = "kredit";
    else if (p.richtung === "Abgang" && p.kostenSparen === "Sparen" && RE_V_DEPOT.test(p.bezeichnung)) typ = "depot";
    if (typ) {
      // gleichnamige Verträge (z. B. zwei Kredite je Objekt) über den Betrag unterscheiden
      const betrag = betragAusName(p.bezeichnung);
      const name = bekannt.has(kurz.toLowerCase()) || offen.some((q) => q !== p && q.bezeichnung.replace(/\s*\([^)]*\)\s*$/, "").trim() === kurz)
        ? (betrag ? `${kurz} (${eur0(betrag)})` : p.bezeichnung) : kurz;
      if (bekannt.has(name.toLowerCase())) continue;
      const id = uid();
      const v = { id, typ, name, objekt: pre ? objId[pre] : null, stichtag: isoHeute(), notiz: "" };
      if (typ === "kredit") Object.assign(v, { nennbetrag: betrag, restschuld: null, zins: null, zinsbindungBis: "" });
      if (typ === "bauspar") Object.assign(v, { bausparsumme: betrag, guthaben: null, zins: null, mindestProzent: 40 });
      if (typ === "depot") Object.assign(v, { wert: null });
      neu.push(v); links[p.id] = id; bekannt.add(name.toLowerCase());
    } else if (pre) {
      links[p.id] = objId[pre]; // Miete, Betriebskosten, Grundsteuer, Versicherungen
    }
  }
  return { neu, links };
}

/* ---------- Ansicht ---------- */
function viewVermoegen() {
  const d = S.daten, liste = vListe(d);
  if (!liste.length) {
    const v = vorschlaegeAusPosten(d);
    const zahlTyp = (t) => v.neu.filter((x) => x.typ === t).length;
    return `<section class="karte leerstart">
      <h2>Vermögen</h2>
      <p>Hier stehen eure Immobilien, Kredite, Bausparverträge und Depots – mit Restschulden, Zins und Tilgung, Eigenkapital pro Objekt und Nettovermögen.</p>
      ${v.neu.length ? `<p class="hinweis">In euren Posten habe ich ${[["immobilie", "Immobilien"], ["kredit", "Kredite"], ["bauspar", "Bausparverträge"], ["depot", "Depots/Konten"]].filter(([t]) => zahlTyp(t)).map(([t, n]) => `${zahlTyp(t)} ${n}`).join(", ")} gefunden.</p>
      <button class="knopf primaer" data-v-erkennen>Aus Posten anlegen</button>` : ""}
      <button class="knopf sekundaer" data-v-neu>Manuell anlegen</button>
    </section>`;
  }
  const s = vermoegenSumme(d);
  const imms = liste.filter((v) => v.typ === "immobilie");
  const ohne = liste.filter((v) => v.typ !== "immobilie" && !(v.objekt && vFind(v.objekt, d)));
  const max = Math.max(s.immo + s.bauspar + s.depots, s.schulden, 1);
  const vorschlag = vorschlaegeAusPosten(d);
  return `
  <section class="karte">
    <div class="hero-label">Nettovermögen (geschätzt, heute)</div>
    <div class="hero-wert num ${s.netto < 0 ? "neg" : ""}">${eur0(s.netto)}</div>
    <div class="bilanz num">
      ${s.immo ? `<div><span>Immobilien</span><b>${eur0(s.immo)}</b></div>` : ""}
      ${s.bauspar ? `<div><span>Bausparguthaben</span><b>${eur0(s.bauspar)}</b></div>` : ""}
      ${s.depots ? `<div><span>Depots & Konten</span><b>${eur0(s.depots)}</b></div>` : ""}
      ${s.schulden ? `<div><span>Restschulden</span><b class="neg">−${eur0(s.schulden)}</b></div>` : ""}
    </div>
    <div class="bilanz-balken" aria-hidden="true">
      <span style="--w:${((s.immo + s.bauspar + s.depots) / max) * 100}%;--c:var(--series-3)"></span>
      <span style="--w:${(s.schulden / max) * 100}%;--c:var(--series-2)"></span>
    </div>
    <div class="aufteilung num"><span>Vermögensaufbau <b>${eur0(s.aufbau)}</b> / Monat</span><span>davon Tilgung <b>${eur0(s.tilgung)}</b></span><span>Sparraten <b>${eur0(s.sparen)}</b></span></div>
    ${vListe(d).some((v) => v.schaetzung) ? `<p class="hinweis sz-legende" style="margin:10px 0 0"><span class="geschaetzt num">gelb</span> = geschätzter Wert, bitte bei Gelegenheit durch einen belegten Wert ersetzen.</p>` : ""}
    ${s.fehlt ? `<p class="hinweis" style="margin:10px 0 0">⚠ ${s.fehlt} Angaben fehlen noch – tippt auf die markierten Einträge. Bis dahin sind die Summen unvollständig.</p>` : ""}
  </section>
  ${imms.map((imm) => immobilieKarte(imm, d)).join("")}
  ${ohne.length ? `<section class="karte"><h2>Ohne Objekt</h2><ul class="liste">${ohne.map((v) => vZeile(v, d)).join("")}</ul></section>` : ""}
  ${vorschlag.neu.length ? `<button class="mini-btn breit" data-v-erkennen>${vorschlag.neu.length} weitere aus Posten erkennen</button>` : ""}
  <p class="hinweis" style="margin:12px 4px">Restschulden und Guthaben werden ab eurem Stichtag mit Rate und Zins fortgeschrieben, Depots ohne Kursentwicklung. Immobilienwerte sind eure Schätzung.</p>`;
}

function immobilieKarte(imm, d) {
  const r = objektRechnung(imm, d);
  const fehlt = r.wert == null;
  const vermietet = imm.nutzung === "vermietet";
  return `<section class="karte objekt">
    <button class="objekt-kopf" data-v-edit="${imm.id}">
      <span class="v-icon"><svg viewBox="0 0 24 24"><path d="${VTYP.immobilie.icon}"/></svg></span>
      <span class="objekt-titel"><b>${esc(imm.name)}</b><span class="chip">${vermietet ? "vermietet" : "selbst genutzt"}</span></span>
      <span class="num ${fehlt ? "fehlt" : imm.schaetzung ? "geschaetzt" : ""}">${fehlt ? "Wert fehlt" : eur0(r.wert)}</span>
    </button>
    <div class="objekt-zahlen num">
      <div><span>Restschuld</span><b>${eur0(r.schulden)}</b></div>
      <div><span>Bausparguthaben</span><b>${eur0(r.guthaben)}</b></div>
      <div><span>Eigenkapital</span><b>${r.eigenkapital == null ? "–" : eur0(r.eigenkapital)}</b></div>
    </div>
    ${r.beleihung != null ? `<div class="beleihung"><div class="balken"><span style="width:${Math.min(100, r.beleihung * 100)}%"></span></div><span class="hinweis">Beleihung ${PROZ.format(r.beleihung)} (Schulden abzgl. Bausparguthaben / Wert)</span></div>` : ""}
    ${vermietet || r.miete ? `<table class="rechnung num objekt-rechnung"><tbody>
      <tr><td>Mieteinnahmen</td><td>${eur(r.miete)}</td></tr>
      <tr><td>− Betriebskosten</td><td>${eur(-r.kosten)}</td></tr>
      <tr><td>− Zinsen</td><td>${eur(-r.zinsen)}</td></tr>
      <tr class="summe"><td>= Überschuss vor Tilgung</td><td class="${r.ueberschuss < 0 ? "neg" : ""}">${eur(r.ueberschuss)}</td></tr>
      <tr><td>− Tilgung & Bausparen</td><td>${eur(-(r.tilgung + r.bausparen))}</td></tr>
      <tr class="summe"><td>= Cashflow pro Monat</td><td class="${r.cashflow < 0 ? "neg" : ""}">${eur(r.cashflow)}</td></tr>
    </tbody></table><p class="hinweis" style="margin:4px 0 8px">Vor Steuern und ohne Instandhaltungsrücklage. Betriebskosten = mit dem Objekt verknüpfte Posten.</p>` : ""}
    <ul class="liste">${[...r.kredite.map((x) => x.v), ...r.bauspar.map((x) => x.v)].map((v) => vZeile(v, d)).join("")}</ul>
  </section>`;
}

function vZeile(v, d) {
  const obj = v.objekt && vFind(v.objekt, d);
  const anzeige = obj && v.name.toLowerCase().startsWith(obj.name.toLowerCase() + " - ") ? v.name.slice(obj.name.length + 3) : v.name;
  let titel = esc(anzeige), sub = "", wert = "", fehlt = false;
  if (v.typ === "kredit") {
    const k = kreditProjektion(v, d);
    fehlt = k.Rheute == null || v.zins == null;
    wert = k.Rheute == null ? "Restschuld fehlt" : `−${eur0(k.Rheute)}`;
    sub = k.Rheute == null ? (v.nennbetrag ? `Darlehen ${eur0(v.nennbetrag)}` : "") :
      `${v.zins != null ? `${String(v.zins).replace(".", ",")} % · ` : ""}Rate ${eur0(k.rate)} = Zins ${eur0(k.zinsJetzt)} + Tilgung ${eur0(k.tilgJetzt)}` +
      (k.bis ? ` · Zinsbindung bis ${monatJahr(k.bis)}: Rest ${eur0(k.Rbis)}` : "") +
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
    sub = p.rate ? `Sparrate ${eur0(p.rate)} / Monat` : "";
  }
  return `<li><button class="zeile" data-v-edit="${v.id}">
    <span class="v-icon klein"><svg viewBox="0 0 24 24"><path d="${VTYP[v.typ].icon}"/></svg></span>
    <div class="zeile-haupt"><div class="zeile-titel">${titel}${v.schaetzung && !fehlt ? `<span class="sz-chip">geschätzt</span>` : ""}</div><div class="zeile-sub">${esc(sub) || VTYP[v.typ].name}</div></div>
    <div class="zeile-betrag"><div class="b1 num ${fehlt ? "fehlt" : v.schaetzung ? "geschaetzt" : ""}">${wert}</div></div>
  </button></li>`;
}

function bindeVermoegen(main) {
  $$("[data-v-edit]", main).forEach((b) => b.addEventListener("click", () => vFormular(vFind(b.dataset.vEdit))));
  $$("[data-v-neu]", main).forEach((b) => b.addEventListener("click", () => vTypWaehlen()));
  $$("[data-v-erkennen]", main).forEach((b) => b.addEventListener("click", async () => {
    const { neu, links } = vorschlaegeAusPosten(S.daten);
    if (!neu.length && !Object.keys(links).length) { status("Nichts Neues gefunden"); return; }
    await aendern((x) => {
      x.vermoegen = [...(x.vermoegen || []), ...neu];
      for (const p of x.posten) if (links[p.id] && !p.verknuepft) p.verknuepft = links[p.id];
    }, `${neu.length} Einträge angelegt`);
  }));
}

/* ---------- Eingabe ---------- */
function vTypWaehlen() {
  const dlg = $("#dlg");
  dlg.innerHTML = `<div class="blatt-kopf"><button type="button" class="text-btn" data-zu>Abbrechen</button><h2 id="dlg-titel">Neuer Eintrag</h2><span style="width:70px"></span></div>
    <div class="blatt-inhalt">${Object.entries(VTYP).map(([t, x]) => `<button class="knopf sekundaer typ-knopf" data-typ="${t}"><span class="v-icon klein"><svg viewBox="0 0 24 24"><path d="${x.icon}"/></svg></span>${x.name}</button>`).join("")}</div>`;
  $("[data-zu]", dlg).addEventListener("click", () => dlg.close());
  $$("[data-typ]", dlg).forEach((b) => b.addEventListener("click", () => vFormular(null, b.dataset.typ)));
  if (!dlg.open) dlg.showModal();
}

function vFormular(alt, typNeu) {
  const d = S.daten, neu = !alt;
  const v = alt ? structuredClone(alt) : { id: uid(), typ: typNeu, name: "", stichtag: isoHeute(), notiz: "", ...(typNeu === "bauspar" ? { mindestProzent: 40 } : {}), ...(typNeu === "immobilie" ? { nutzung: "selbst" } : {}) };
  const t = v.typ;
  const dlg = $("#dlg");
  const geld = (name, label, wert, ph = "0,00 €") => `<div class="feld"><label for="v-${name}">${label}</label><input id="v-${name}" name="${name}" inputmode="decimal" placeholder="${ph}" value="${wert == null || wert === "" ? "" : String(wert).replace(".", ",")}"></div>`;
  const datumFeld = (name, label, wert) => `<div class="feld"><label for="v-${name}">${label}</label><input id="v-${name}" name="${name}" type="date" value="${esc(wert || "")}"></div>`;
  const objekte = vListe(d).filter((x) => x.typ === "immobilie");
  const posten = d.posten.filter((p) => (t === "immobilie" ? true : p.richtung === "Abgang"));
  const verkn = verknuepftePosten(v.id, d);
  const pr = t === "kredit" ? kreditProjektion(v, d) : t === "bauspar" ? bausparProjektion(v, d) : t === "depot" ? depotProjektion(v, d) : null;
  dlg.innerHTML = `<form id="vform" novalidate>
    <div class="blatt-kopf"><button type="button" class="text-btn" data-zu>Abbrechen</button><h2 id="dlg-titel">${VTYP[t].name}</h2><button type="submit" class="text-btn">Sichern</button></div>
    <div class="blatt-inhalt">
      <div class="feldgruppe">
        <div class="feld"><label for="v-name">Bezeichnung</label><input id="v-name" name="name" value="${esc(v.name)}" placeholder="${t === "immobilie" ? "z. B. Musterstr. 1" : "Bezeichnung"}" autocomplete="off"></div>
        ${t === "immobilie" ? `<div class="seg-feld"><div class="segment" role="group">${[["selbst", "Selbst genutzt"], ["vermietet", "Vermietet"]].map(([w, l]) => `<button type="button" data-nutzung="${w}" aria-pressed="${v.nutzung === w}">${l}</button>`).join("")}</div></div>` : ""}
        ${t !== "immobilie" ? `<div class="feld"><label>Gehört zu Objekt</label><select name="objekt"><option value="">– keins –</option>${objekte.map((o) => `<option value="${o.id}" ${v.objekt === o.id ? "selected" : ""}>${esc(o.name)}</option>`).join("")}</select></div>` : ""}
      </div>
      <div class="gruppen-titel">${t === "immobilie" ? "Wert" : "Stand"}</div>
      <div class="feldgruppe">
        ${t === "immobilie" ? geld("wert", "Geschätzter Wert", v.wert) + datumFeld("wertDatum", "Geschätzt am", v.wertDatum || isoHeute()) + geld("kaufpreis", "Kaufpreis (optional)", v.kaufpreis, "–") : ""}
        ${t === "kredit" ? geld("restschuld", "Restschuld", v.restschuld) + datumFeld("stichtag", "Stand vom", v.stichtag) + geld("zins", "Sollzins % p. a.", v.zins, "z. B. 1,85") + datumFeld("zinsbindungBis", "Zinsbindung bis", v.zinsbindungBis) + geld("nennbetrag", "Ursprüngl. Darlehen", v.nennbetrag, "–") : ""}
        ${t === "bauspar" ? geld("guthaben", "Guthaben", v.guthaben) + datumFeld("stichtag", "Stand vom", v.stichtag) + geld("bausparsumme", "Bausparsumme", v.bausparsumme) + geld("zins", "Guthabenzins % p. a.", v.zins, "z. B. 0,1") + geld("mindestProzent", "Mindestguthaben in %", v.mindestProzent, "40") : ""}
        ${t === "depot" ? geld("wert", "Wert", v.wert) + datumFeld("stichtag", "Stand vom", v.stichtag) : ""}
        <div class="feld"><label for="v-schaetzung">Wert ist geschätzt <span class="sz-chip">gelb</span></label><input id="v-schaetzung" name="schaetzung" type="checkbox" ${v.schaetzung ? "checked" : ""} style="width:22px;height:22px"></div>
      </div>
      ${pr && pr.rate ? `<p class="vorschau num">${t === "kredit" ? `Rate aus Posten: ${eur(pr.rate)} / Monat${pr.Rheute != null ? ` · Restschuld heute ca. ${eur0(pr.Rheute)}` : ""}` : `Sparrate aus Posten: ${eur(pr.rate)} / Monat`}</p>` : ""}
      ${t === "kredit" ? `<p class="vorschau">Tipp: Restschuld, Zins und Zinsbindung stehen im Jahreskontoauszug der Bank. Bei Vorausdarlehen (nur Zinsen, Tilgung über Bausparvertrag) erkennt die App „tilgungsfrei“ automatisch.</p>` : ""}
      <div class="gruppen-titel">${t === "immobilie" ? "Verknüpfte Posten (Miete, Betriebskosten)" : t === "kredit" ? "Rate kommt aus Posten" : "Sparrate kommt aus Posten"}</div>
      <div class="feldgruppe">
        ${verkn.map((p) => `<div class="feld"><span class="lbl klein-text">${esc(p.bezeichnung)}</span><button type="button" class="mini-btn" data-loesen="${p.id}">Lösen</button></div>`).join("")}
        <div class="feld"><label>Posten hinzufügen</label><select name="neuerPosten"><option value="">– auswählen –</option>${posten.filter((p) => p.verknuepft !== v.id).map((p) => `<option value="${p.id}">${esc(p.bezeichnung)} (${eur0(monatswert(p, d))}/M)</option>`).join("")}</select></div>
      </div>
      <div class="feldgruppe"><div class="feld block"><label for="v-notiz">Notiz</label><textarea id="v-notiz" name="notiz" rows="2">${esc(v.notiz || "")}</textarea></div></div>
      <button type="submit" class="knopf primaer">Sichern</button>
      ${neu ? "" : `<button type="button" class="knopf gefahr" data-v-loeschen>Löschen</button>`}
    </div>
  </form>`;
  const f = $("#vform");
  const loesen = new Set();
  $("[data-zu]", f).addEventListener("click", () => dlg.close());
  $$("[data-nutzung]", f).forEach((b) => b.addEventListener("click", () => { v.nutzung = b.dataset.nutzung; $$("[data-nutzung]", f).forEach((x) => x.setAttribute("aria-pressed", x === b)); }));
  $$("[data-loesen]", f).forEach((b) => b.addEventListener("click", () => { loesen.add(b.dataset.loesen); b.closest(".feld").remove(); }));
  f.addEventListener("submit", async (e) => {
    e.preventDefault();
    const fd = new FormData(f);
    v.name = String(fd.get("name") || "").trim();
    if (!v.name) { $("#v-name").focus(); status("Bitte eine Bezeichnung eingeben", true); return; }
    for (const k of ["wert", "kaufpreis", "restschuld", "zins", "nennbetrag", "guthaben", "bausparsumme", "mindestProzent"]) {
      if (!fd.has(k)) continue;
      const roh = String(fd.get(k)).trim();
      const n = zahl(roh);
      if (roh && Number.isNaN(n)) { $(`#v-${k}`).focus(); status("Zahl ungültig", true); return; }
      v[k] = roh ? n : null;
    }
    for (const k of ["stichtag", "zinsbindungBis", "wertDatum", "objekt", "notiz"]) if (fd.has(k)) v[k] = String(fd.get(k));
    if (fd.has("schaetzung")) v.schaetzung = true; else delete v.schaetzung;
    if (!v.objekt) delete v.objekt;
    const neuerPosten = String(fd.get("neuerPosten") || "");
    dlg.close();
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
    if (!confirm(`„${v.name}“ löschen? Verknüpfte Posten bleiben erhalten.`)) return;
    dlg.close();
    await aendern((x) => {
      x.vermoegen = (x.vermoegen || []).filter((q) => q.id !== v.id).map((q) => (q.objekt === v.id ? { ...q, objekt: undefined } : q));
      for (const p of x.posten) if (p.verknuepft === v.id) delete p.verknuepft;
    }, "Gelöscht");
  });
  if (!dlg.open) dlg.showModal();
}

/* ---------- Excel-Blatt "Vermögen" (Format-IDs 32–37 stammen aus der Vorlage) ---------- */
function vermoegenBlatt(d, { T, N, F }) {
  const KOPF = 32, EURO = 4, EURO_FETT = 33, TITEL = 34, PROZENT = 35, FETT = 36, HINWEIS = 37;
  const deDatum = (s) => (s ? s.split("-").reverse().join(".") : "");
  const zeilen = [];
  const zeile = (r, zellen) => zeilen.push(`<row r="${r}">${zellen.join("")}</row>`);
  zeile(1, [T("A1", TITEL, "Vermögen")]);
  zeile(2, [T("A2", HINWEIS, `Stand ${new Date().toLocaleDateString("de-DE")} · Restschulden und Guthaben ab eurem Stichtag mit Rate und Zins fortgeschrieben, Depots ohne Kursentwicklung, Immobilienwerte geschätzt.`)]);
  const liste = vListe(d);
  if (!liste.length) { zeile(4, [T("A4", 0, "Noch keine Vermögensdaten erfasst.")]); return zeilen.join(""); }

  // Reihenfolge: jede Immobilie mit ihren Krediten und Bausparverträgen, danach alles ohne Objekt
  const imms = liste.filter((v) => v.typ === "immobilie");
  const reihe = [];
  for (const i of imms) reihe.push(i, ...liste.filter((v) => v.typ !== "immobilie" && v.objekt === i.id));
  reihe.push(...liste.filter((v) => !reihe.includes(v)));

  const START = 13, ende = START + reihe.length - 1;
  const bereich = (sp) => `$${sp}$${START}:$${sp}$${ende}`;
  zeile(4, [T("A4", FETT, "Immobilien"), F("B4", EURO, `SUMIF(${bereich("A")},"Immobilie",${bereich("D")})`)]);
  zeile(5, [T("A5", FETT, "Bausparguthaben"), F("B5", EURO, `SUMIF(${bereich("A")},"Bausparvertrag",${bereich("D")})`)]);
  zeile(6, [T("A6", FETT, "Depots & Konten"), F("B6", EURO, `SUMIF(${bereich("A")},"Depot / Konto",${bereich("D")})`)]);
  zeile(7, [T("A7", FETT, "Restschulden"), F("B7", EURO, `-SUM(${bereich("E")})`)]);
  zeile(8, [T("A8", FETT, "Nettovermögen"), F("B8", EURO_FETT, "SUM(B4:B7)")]);
  zeile(9, [T("A9", FETT, "Vermögensaufbau / Monat"), F("B9", EURO, `SUM(${bereich("K")})+SUMIF(${bereich("A")},"Bausparvertrag",${bereich("I")})+SUMIF(${bereich("A")},"Depot / Konto",${bereich("I")})`),
    T("C9", HINWEIS, "Tilgung + Spar- und Bausparraten")]);
  const kopf = ["Typ", "Bezeichnung", "Objekt", "Wert / Guthaben heute", "Restschuld heute", "Stand vom", "Zins % p. a.", "Zinsbindung bis",
    "Rate / Sparrate mtl.", "davon Zins mtl.", "davon Tilgung mtl.", "Restschuld Ende Zinsbindung", "Bausparsumme", "Notiz"];
  const SP = "ABCDEFGHIJKLMN";
  zeile(12, kopf.map((k, i) => T(`${SP[i]}12`, KOPF, k)));
  reihe.forEach((v, n) => {
    const r = START + n, z = [];
    const obj = v.objekt && vFind(v.objekt, d);
    z.push(T(`A${r}`, 0, VTYP[v.typ].name), T(`B${r}`, 0, v.name), T(`C${r}`, 0, obj ? obj.name : ""));
    if (v.typ === "immobilie") {
      if (v.wert != null) z.push(N(`D${r}`, EURO, v.wert));
      z.push(T(`F${r}`, 0, deDatum(v.wertDatum)));
    } else if (v.typ === "kredit") {
      const k = kreditProjektion(v, d);
      if (k.Rheute != null) z.push(N(`E${r}`, EURO, k.Rheute));
      z.push(T(`F${r}`, 0, deDatum(v.stichtag)));
      if (v.zins != null) z.push(N(`G${r}`, 0, v.zins));
      z.push(T(`H${r}`, 0, deDatum(v.zinsbindungBis)));
      z.push(N(`I${r}`, EURO, k.rate));
      if (k.Rheute != null) z.push(N(`J${r}`, EURO, k.zinsJetzt), N(`K${r}`, EURO, k.tilgJetzt));
      if (k.Rbis != null) z.push(N(`L${r}`, EURO, k.Rbis));
    } else if (v.typ === "bauspar") {
      const b = bausparProjektion(v, d);
      if (b.Gheute != null) z.push(N(`D${r}`, EURO, b.Gheute));
      z.push(T(`F${r}`, 0, deDatum(v.stichtag)));
      if (v.zins != null) z.push(N(`G${r}`, 0, v.zins));
      z.push(N(`I${r}`, EURO, b.rate));
      if (b.summe != null) z.push(N(`M${r}`, EURO, b.summe));
    } else {
      const p = depotProjektion(v, d);
      if (p.Wheute != null) z.push(N(`D${r}`, EURO, p.Wheute));
      z.push(T(`F${r}`, 0, deDatum(v.stichtag)), N(`I${r}`, EURO, p.rate));
    }
    if (v.notiz) z.push(T(`N${r}`, 0, v.notiz));
    // Zellen müssen in Spaltenreihenfolge stehen
    z.sort((a, b) => SP.indexOf(a.match(/r="([A-N])/)[1]) - SP.indexOf(b.match(/r="([A-N])/)[1]));
    zeile(r, z);
  });

  // Objekt-Rechnung je Immobilie
  if (imms.length) {
    let r = ende + 3;
    zeile(r, [T(`A${r}`, FETT, "Objekt-Rechnung pro Monat"), T(`B${r}`, HINWEIS, "vor Steuern und ohne Instandhaltungsrücklage")]);
    r++;
    const k2 = ["Objekt", "Mieteinnahmen", "Betriebskosten", "Zinsen", "Überschuss vor Tilgung", "Tilgung & Bausparen", "Cashflow", "Eigenkapital", "Beleihung"];
    zeile(r, k2.map((k, i) => T(`${SP[i]}${r}`, KOPF, k)));
    for (const i of imms) {
      r++;
      const o = objektRechnung(i, d);
      zeile(r, [T(`A${r}`, 0, i.name), N(`B${r}`, EURO, o.miete), N(`C${r}`, EURO, o.kosten), N(`D${r}`, EURO, o.zinsen),
        F(`E${r}`, EURO_FETT, `B${r}-C${r}-D${r}`), N(`F${r}`, EURO, o.tilgung + o.bausparen), F(`G${r}`, EURO_FETT, `E${r}-F${r}`),
        ...(o.eigenkapital != null ? [N(`H${r}`, EURO, o.eigenkapital)] : []), ...(o.beleihung != null ? [N(`I${r}`, PROZENT, o.beleihung)] : [])]);
    }
  }
  return zeilen.join("");
}

/* ---------- Empfehlungen aus dem Vermögen ---------- */
function vermoegenEmpfehlungen(d) {
  const out = [];
  for (const v of vListe(d).filter((x) => x.typ === "kredit")) {
    const k = kreditProjektion(v, d);
    if (!k.bis || k.Rheute == null) continue;
    const monate = monateZwischen(heute(), k.bis);
    if (monate < 0 || monate > 36) continue;
    out.push({ id: "zinsbindung-" + v.id, stufe: monate <= 12 ? "wichtig" : "tipp",
      titel: `Zinsbindung endet ${monatJahr(k.bis)}: ${v.name}`,
      text: `Dann sind voraussichtlich noch ${eur0(k.Rbis)} offen. Anschlussangebote lassen sich oft schon 12–36 Monate vorher vergleichen und sichern (Forward-Darlehen). Jeder Prozentpunkt Zins macht bei dieser Restschuld rund ${eur0((k.Rbis * 0.01) / 12)} pro Monat aus.`,
      schluessel: v.zinsbindungBis, aktionen: [["vermoegen", "", "Zum Vermögen"]] });
  }
  return out;
}
