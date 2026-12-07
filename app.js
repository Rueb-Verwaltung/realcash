/* Real Cash – Haushaltsplanung als Web-App.
   Datenhaltung: eine JSON-Datei im eigenen OneDrive (Microsoft Graph).
   Ohne clientId in config.js läuft die App im Demo-Modus (Beispieldaten, nur lokal). */
"use strict";

const CFG = window.REALCASH_CONFIG || {};
const DEMO = !CFG.clientId;
const LS = {
  get(k, d) { try { const v = localStorage.getItem("rc." + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem("rc." + k, JSON.stringify(v)); } catch {} },
  del(k) { try { localStorage.removeItem("rc." + k); } catch {} },
};

/* ---------- Hilfsfunktionen ---------- */
const EUR = new Intl.NumberFormat("de-DE", { style: "currency", currency: "EUR" });
const EUR0 = new Intl.NumberFormat("de-DE", { style: "currency", currency: "EUR", maximumFractionDigits: 0 });
const PROZ = new Intl.NumberFormat("de-DE", { style: "percent", maximumFractionDigits: 1 });
const MONATE = ["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"];
const MON_KURZ = ["Jan", "Feb", "Mär", "Apr", "Mai", "Jun", "Jul", "Aug", "Sep", "Okt", "Nov", "Dez"];
const eur = (n) => EUR.format(Math.abs(n) < 0.005 ? 0 : n).replace("-", "−");
const eur0 = (n) => EUR0.format(Math.abs(n) < 0.5 ? 0 : n).replace("-", "−");
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const uid = () => Math.random().toString(36).slice(2, 12);
const $ = (sel, el = document) => el.querySelector(sel);
const $$ = (sel, el = document) => [...el.querySelectorAll(sel)];
function zahl(s) {
  if (typeof s === "number") return s;
  s = String(s || "").trim().replace(/\s|€/g, "");
  if (!s) return 0;
  if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
  else if (/^-?\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, ""); // "150.000" = Tausenderpunkte
  const n = Number(s);
  return Number.isFinite(n) ? n : NaN;
}
const tageImMonat = (j, m) => new Date(j, m, 0).getDate(); // m = 1..12
const heute = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };
const datumText = (d) => d.toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit" }).replace(/\.$/, "");

/* ---------- Zustand ---------- */
const S = {
  daten: null,
  etag: null,
  filter: LS.get("filter", { text: "", richtung: "alle", merkmal: "" }),
  kalJahr: new Date().getFullYear(),
  kalKonto: null,
};

/* ---------- Berechnungen (entsprechen der Excel-Logik) ---------- */
function intervall(p) { return p.rhythmus === "jährlich" ? Math.max(1, p.intervall || 1) : 1; }
// Durchschnittlicher Monatsbetrag eines Postens (wie Spalte "Monatsbetrag")
function monatswert(p, d = S.daten) {
  if (p.richtung === "Übertrag") return uebertragBetrag(p, d);
  return p.rhythmus === "jährlich" ? p.betrag / 12 / intervall(p) : p.betrag;
}
const jahreswert = (p, d) => monatswert(p, d) * 12;
// Übertrag mit "automatisch": Summe aller Abgänge des Zielkontos (wie C24-Formel in Excel)
function uebertragBetrag(p, d = S.daten) {
  if (!p.betragAuto) return p.betrag || 0;
  return d.posten.filter((q) => q.richtung === "Abgang" && q.konto === p.zielkonto).reduce((s, q) => s + monatswert(q, d), 0);
}
// Betrag pro Zahlung (für Kalender)
function zahlbetrag(p, d = S.daten) { return p.richtung === "Übertrag" ? uebertragBetrag(p, d) : p.betrag; }

function uebersicht(d = S.daten) {
  const sum = (f) => d.posten.filter(f).reduce((s, p) => s + monatswert(p, d), 0);
  const ab = (p) => p.richtung === "Abgang";
  const zug = sum((p) => p.richtung === "Zugang");
  const fix = sum((p) => ab(p) && p.fixVariabel === "fix");
  const vari = sum((p) => ab(p) && p.fixVariabel === "variabel");
  const ohne = sum((p) => ab(p) && p.fixVariabel !== "fix" && p.fixVariabel !== "variabel");
  const rcVar = zug - fix;
  const rc = rcVar - vari - ohne;
  const jahrM = sum((p) => ab(p) && p.rhythmus === "jährlich");
  const kosten = sum((p) => ab(p) && p.kostenSparen === "Kosten");
  const sparen = sum((p) => ab(p) && p.kostenSparen === "Sparen");
  const ks = (k, fv) => sum((p) => ab(p) && p.kostenSparen === k && p.fixVariabel === fv);
  return {
    zug, fix, vari, ohne, rcVar, rc, jahrM, kosten, sparen,
    kostenFix: ks("Kosten", "fix"), kostenVar: ks("Kosten", "variabel"),
    sparenFix: ks("Sparen", "fix"), sparenVar: ks("Sparen", "variabel"),
  };
}

// Alle Zahlungen eines Jahres als Liste {datum, p, konto, betrag(±)}
function buchungen(jahr, d = S.daten) {
  const out = [];
  const add = (datum, p, konto, betrag) => { if (betrag) out.push({ datum, p, konto, betrag }); };
  for (const p of d.posten) {
    const wert = zahlbetrag(p, d);
    const termine = [];
    if (p.rhythmus === "jährlich") {
      const iv = intervall(p);
      if (iv > 1 && p.bezugsjahr && ((jahr - p.bezugsjahr) % iv + iv) % iv !== 0) continue;
      const m = p.monat || 1;
      termine.push(new Date(jahr, m - 1, Math.min(p.tag || 1, tageImMonat(jahr, m))));
    } else {
      for (let m = 1; m <= 12; m++) termine.push(new Date(jahr, m - 1, Math.min(p.tag || 1, tageImMonat(jahr, m))));
    }
    for (const t of termine) {
      if (p.richtung === "Zugang") add(t, p, p.konto, wert);
      else if (p.richtung === "Abgang") add(t, p, p.konto, -wert);
      else if (p.richtung === "Übertrag") { add(t, p, p.konto, -wert); add(t, p, p.zielkonto, wert); }
    }
  }
  return out.sort((a, b) => a.datum - b.datum);
}

const istJahresZahlung = (x) => x.p.richtung === "Abgang" && x.p.rhythmus === "jährlich";

// Sicht auf den Kalender: "gesamt" (alles), "jahr" (nur Jahresausgaben = Puffer) oder
// "monat" (alles außer jährlichen Abgängen = absolutes Minimum). Alte Werte "nur"/"ohne" werden übernommen.
const ANSICHTEN = [["gesamt", "Gesamt"], ["jahr", "Jahresausgaben"], ["monat", "Monatsausgaben"]];
const ansichtNorm = (a) => ({ nur: "jahr", ohne: "monat" })[a] || (["jahr", "monat"].includes(a) ? a : "gesamt");
function kalenderAnsicht(k, ansicht) {
  ansicht = ansichtNorm(ansicht);
  if (ansicht === "gesamt") return { ...k, ansicht };
  const nur = ansicht === "jahr";
  // Zerlegung: Kontostand (Gesamt) = Monatsausgaben-Bestand (Minimum) + Puffer Jahresausgaben
  const tage = k.tage.map((t) => {
    const posten = t.posten.filter((x) => (nur ? istJahresZahlung(x) : !istJahresZahlung(x)));
    const rein = posten.reduce((s, x) => s + Math.max(0, x.betrag), 0), raus = posten.reduce((s, x) => s + Math.max(0, -x.betrag), 0);
    return { datum: t.datum, posten, rein, raus, saldo: nur ? t.saldo - t.monat : t.monat };
  });
  let tief = Infinity, tiefTag = null;
  for (const t of tage) if (t.saldo < tief - 1e-9) { tief = t.saldo; tiefTag = t.datum; }
  const start = nur ? k.start - k.monatStart : k.monatStart;
  return { ...k, ansicht, tage, start, tief, tiefTag, ende: tage[tage.length - 1].saldo - start };
}

// Mindestbestand heute: so viel muss heute (nach den heutigen Buchungen) da sein, damit der
// gewählte Bestand in den nächsten 12 Monaten nie unter 0 € fällt. Rechnet über den Jahreswechsel.
function mindestbestand(konto, ansicht = "gesamt", d = S.daten, datum = heute()) {
  const h = datum, j = h.getFullYear();
  ansicht = ansichtNorm(ansicht);
  if (ansicht === "jahr") {
    const g = mindestbestand(konto, "gesamt", d, datum), m = mindestbestand(konto, "monat", d, datum);
    return g && m ? { betrag: Math.max(0, g.betrag - m.betrag), kritisch: g.kritisch } : null;
  }
  const wert = (t) => (ansicht === "monat" ? t.monatRoh : t.saldoRoh);
  const k1 = kalender(konto, j, d), k2 = kalender(konto, j + 1, d);
  const ende1 = wert(k1.tage[k1.tage.length - 1]);
  const serie = [...k1.tage.map((t) => ({ datum: t.datum, roh: wert(t) })), ...k2.tage.map((t) => ({ datum: t.datum, roh: ende1 + wert(t) }))];
  const i = serie.findIndex((t) => t.datum.getTime() === h.getTime());
  if (i < 0) return null;
  let min = Infinity, kritisch = null;
  for (let n = i; n <= Math.min(i + 365, serie.length - 1); n++) if (serie[n].roh < min - 1e-9) { min = serie[n].roh; kritisch = serie[n].datum; }
  return { betrag: Math.max(0, serie[i].roh - min), kritisch: serie[i].roh - min > 0.005 ? kritisch : null };
}
const langDatum = (dt) => dt.toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit", year: "numeric" });

// Kontenkalender: Tagessalden eines Kontos + benötigter Sockelbetrag
function kalender(konto, jahr, d = S.daten) {
  const b = buchungen(jahr, d).filter((x) => x.konto === konto);
  const tage = [];
  let saldo = 0, min = 0, minTag = null, i = 0, monat = 0, monatMin = 0;
  for (let t = new Date(jahr, 0, 1); t.getFullYear() === jahr; t.setDate(t.getDate() + 1)) {
    const tag = { datum: new Date(t), rein: 0, raus: 0, posten: [] };
    while (i < b.length && b[i].datum.getTime() === t.getTime()) {
      const x = b[i++];
      if (x.betrag > 0) tag.rein += x.betrag; else tag.raus -= x.betrag;
      tag.posten.push(x);
    }
    saldo += tag.rein - tag.raus;
    tag.saldoRoh = saldo;
    // nur laufende Bewegungen (ohne jährliche Abgänge): das absolute Minimum
    monat += tag.posten.filter((x) => !istJahresZahlung(x)).reduce((s, x) => s + x.betrag, 0);
    tag.monatRoh = monat;
    if (monat < monatMin - 1e-9) monatMin = monat;
    if (saldo < min - 1e-9) { min = saldo; minTag = tag.datum; }
    tage.push(tag);
  }
  const sockel = Math.max(0, -min);
  const manuell = d.einstellungen.anfangsbestand?.[konto];
  const start = typeof manuell === "number" ? manuell : sockel;
  let tief = Infinity, tiefTag = null;
  for (const t of tage) { t.saldo = t.saldoRoh + start; if (t.saldo < tief - 1e-9) { tief = t.saldo; tiefTag = t.datum; } }

  // Rücklage für Jahresausgaben: jeden Monatsersten fließt der Monatsanteil aller jährlichen
  // Abgänge dieses Kontos hinein, die Jahreszahlungen gehen daraus ab. Der Startwert ist so
  // bemessen, dass die Rücklage nie negativ wird. "Frei" = Kontostand minus Rücklage.
  const zufuehrung = d.posten.filter((p) => p.richtung === "Abgang" && p.rhythmus === "jährlich" && p.konto === konto)
    .reduce((s, p) => s + p.betrag / intervall(p) / 12, 0);
  let topf = 0, topfMin = 0;
  for (const t of tage) {
    t.zufuehrung = t.datum.getDate() === 1 ? zufuehrung : 0;
    t.jahresZahlung = t.posten.filter(istJahresZahlung).reduce((s, x) => s - x.betrag, 0);
    topf += t.zufuehrung - t.jahresZahlung;
    t.topfRoh = topf;
    if (topf < topfMin) topfMin = topf;
  }
  const topfStart = Math.max(0, -topfMin);
  const monatStart = Math.max(0, -monatMin);
  for (const t of tage) { t.topf = topfStart + t.topfRoh; t.frei = t.saldo - t.topf; t.monat = monatStart + t.monatRoh; }
  return { tage, sockel, minTag, start, manuell: typeof manuell === "number", tief, tiefTag, ende: saldo, zufuehrung, topfStart, monatStart };
}

/* ---------- Empfehlungen (werden nur lokal aus den Plandaten berechnet) ---------- */
const planJahr = () => { const h = new Date(); return h.getMonth() === 11 ? h.getFullYear() + 1 : h.getFullYear(); };
const hauptkonto = (d = S.daten) => d.einstellungen.kalenderKonto || d.listen.konten[0];
const istAb = (p) => p.richtung === "Abgang";
const hat = (p, re) => re.test(`${p.bezeichnung} ${p.notiz || ""}`);
const RE_ABO = /netflix|spotify|prime|disney|dazn|sky\b|microsoft 365|office 365|cookidoo|icloud|google one|youtube|audible|antivirus|fitness|lavita|\babo\b|-abo|streaming|zeitschrift|zeitung/i;
const RE_KREDIT = /kredit|darlehen|bauspar|tilgung|hypothek|finanzierung/i;
const RE_MEHRJAHR = /alle\s*(zwei|drei|vier|fünf|2|3|4|5)\s*(geraden?|ungeraden?)?\s*jahre/i;
const ZAHLWORT = { zwei: 2, drei: 3, vier: 4, "fünf": 5 };

function empfehlungen(d = S.daten) {
  const u = uebersicht(d), out = [];
  const add = (e) => out.push(e);
  const konto = hauptkonto(d), jahr = planJahr();
  const k = kalender(konto, jahr, d);

  // 1) Liquidität des Hauptkontos
  if (k.manuell && k.tief < 0) {
    add({ id: "minus", stufe: "wichtig", titel: `Konto rutscht am ${datumText(k.tiefTag)} ins Minus`,
      text: `Mit dem eingetragenen Anfangsbestand fällt ${kurzKonto(konto)} auf ${eur(k.tief)}. Nötig wären ${eur(k.sockel)} am 01.01.${jahr}.`,
      schluessel: Math.round(k.tief), aktionen: [["kalender", "", "Kalender ansehen"]] });
  } else if (!k.manuell && k.sockel > 0) {
    const tag = k.tage.find((t) => t.datum.getTime() === k.minTag?.getTime());
    const gross = (tag?.posten || []).filter((x) => x.betrag < 0).sort((a, b) => a.betrag - b.betrag).slice(0, 2).map((x) => x.p.bezeichnung);
    const ziel = d.einstellungen.ruecklagenZiel || 0;
    add({ id: "startbestand", stufe: ziel && ziel < k.sockel ? "wichtig" : "info",
      titel: `${eur0(k.sockel)} Startbestand am 01.01. einplanen`,
      text: `Damit ${kurzKonto(konto)} nie unter 0 € fällt. Der Tiefpunkt liegt am ${datumText(k.minTag)}${gross.length ? ` (u. a. ${gross.join(", ")})` : ""}.` +
        (ziel && ziel < k.sockel ? ` Euer Rücklagen-Ziel von ${eur0(ziel)} liegt ${eur0(k.sockel - ziel)} darunter.` : "") +
        ` Tipp: Im Kalender könnt ihr euren echten Kontostand eintragen – dann rechnet die App mit dem tatsächlichen Geld.`,
      schluessel: Math.round(k.sockel), aktionen: [["kalender", "", "Kontostand abgleichen"]] });
  }

  // 2) Wenig Luft im Monat → größte variable Kosten als Hebel
  const quote = u.zug ? u.rc / u.zug : 0;
  if (u.zug && quote < 0.05) {
    const hebel = d.posten.filter((p) => istAb(p) && p.fixVariabel === "variabel" && p.kostenSparen === "Kosten" && monatswert(p, d) > 0)
      .sort((a, b) => monatswert(b, d) - monatswert(a, d)).slice(0, 4);
    add({ id: "luft", stufe: u.rc < 0 ? "wichtig" : "tipp",
      titel: u.rc < 0 ? `Plan geht nicht auf: ${eur(u.rc)} pro Monat` : `Wenig Luft: nur ${eur(u.rc)} pro Monat frei`,
      text: `Das sind ${PROZ.format(quote)} der Einnahmen. Als Faustregel gelten 5–10 % freier Puffer für Unvorhergesehenes. Die größten variablen Kosten sind die stärksten Hebel:`,
      liste: hebel.map((p) => [p.bezeichnung, `${eur(monatswert(p, d))} / Monat`, p.id]),
      schluessel: Math.round(u.rc), aktionen: [] });
  }

  // 3) Kosten, die nur alle paar Jahre anfallen, aber jährlich voll eingeplant sind
  const mehr = d.posten.filter((p) => istAb(p) && p.rhythmus === "jährlich" && intervall(p) === 1 && p.betrag > 0 && hat(p, RE_MEHRJAHR));
  if (mehr.length) {
    const n = (p) => { const m = `${p.bezeichnung} ${p.notiz || ""}`.match(RE_MEHRJAHR); return ZAHLWORT[m[1].toLowerCase()] || Number(m[1]); };
    const ersparnis = mehr.reduce((s, p) => s + p.betrag / 12 - p.betrag / 12 / n(p), 0);
    add({ id: "mehrjahr", stufe: "tipp", wirkung: ersparnis,
      titel: `${mehr.length} Kosten fallen nur alle paar Jahre an`,
      text: `Sie sind jedes Jahr voll eingeplant. Mit der Wiederholung „alle 2/3 Jahre“ würde euer Real Cash um ${eur(ersparnis)} pro Monat steigen – der Kalender zeigt sie dann nur im richtigen Jahr. Wollt ihr den Puffer bewusst behalten, blendet diesen Hinweis einfach aus.`,
      liste: mehr.map((p) => [p.bezeichnung, `${eur0(p.betrag)} alle ${n(p)} J.`, p.id]),
      schluessel: Math.round(ersparnis), aktionen: [] });
  }

  // 4) Steuern auf Mieteinnahmen
  const miete = d.posten.filter((p) => p.richtung === "Zugang" && /miete|pacht/i.test(p.bezeichnung) && p.betrag > 0);
  const steuer = d.posten.filter((p) => istAb(p) && /\b(est|einkommensteuer|finanzamt|steuernachzahlung)\b/i.test(p.bezeichnung));
  if (miete.length && !steuer.some((p) => p.betrag > 0)) {
    const jm = miete.reduce((s, p) => s + jahreswert(p, d), 0);
    add({ id: "steuer", stufe: "tipp", titel: "Keine Steuer auf Mieteinnahmen eingeplant",
      text: `Ihr plant ${eur0(jm)} Mieteinnahmen im Jahr, aber keine Einkommensteuer-Vorauszahlungen oder Rücklage für eine Nachzahlung. Ein Betrag – z. B. aus dem letzten Steuerbescheid – schützt vor Überraschungen.`,
      liste: steuer.map((p) => [p.bezeichnung + (p.rhythmus === "jährlich" ? ` (${String(p.tag).padStart(2, "0")}.${String(p.monat).padStart(2, "0")}.)` : ""), "0 €", p.id]),
      schluessel: Math.round(jm), aktionen: [] });
  }

  // 5) Abos & Mitgliedschaften
  const abos = d.posten.filter((p) => istAb(p) && p.betrag > 0 && hat(p, RE_ABO));
  if (abos.length >= 2) {
    const sum = abos.reduce((s, p) => s + monatswert(p, d), 0);
    add({ id: "abos", stufe: "info", titel: `Abos & Mitgliedschaften: ${eur0(sum * 12)} im Jahr`,
      text: "Einmal im Jahr durchgehen lohnt sich: Was wird noch genutzt, was lässt sich teilen oder günstiger jährlich zahlen?",
      liste: abos.sort((a, b) => monatswert(b, d) - monatswert(a, d)).map((p) => [p.bezeichnung, `${eur(monatswert(p, d))} / Monat`, p.id]),
      schluessel: Math.round(sum), aktionen: [] });
  }

  // 6) Kreditlast
  const kred = d.posten.filter((p) => istAb(p) && hat(p, RE_KREDIT)).reduce((s, p) => s + monatswert(p, d), 0);
  if (u.zug && kred / u.zug > 0.35) {
    add({ id: "kredite", stufe: "info", titel: `${PROZ.format(kred / u.zug)} der Einnahmen gehen in Kredite & Bausparen`,
      text: `Das sind ${eur(kred)} pro Monat. Faustregel: Ab etwa 35–40 % wird es eng, wenn Einnahmen wegfallen. Bei Zinsbindungsende oder Sondertilgungsrechten lohnt ein Vergleich.`,
      schluessel: Math.round(kred), aktionen: [["filter", "kredit", "Kredite anzeigen"]] });
  }

  // 7) Ein Einkommen trägt fast alles
  const groesstes = d.posten.filter((p) => p.richtung === "Zugang").sort((a, b) => monatswert(b, d) - monatswert(a, d))[0];
  if (groesstes && u.zug && monatswert(groesstes, d) / u.zug > 0.5 && kred > 0) {
    add({ id: "absicherung", stufe: "tipp", titel: "Ein Einkommen trägt den Großteil",
      text: `„${groesstes.bezeichnung}“ macht ${PROZ.format(monatswert(groesstes, d) / u.zug)} der Einnahmen aus. Bei laufenden Krediten lohnt es sich zu prüfen, ob Berufsunfähigkeit und Todesfall ausreichend abgesichert sind.`,
      schluessel: Math.round(monatswert(groesstes, d)), aktionen: [] });
  }

  // 8) Platzhalter mit 0 €
  const null0 = d.posten.filter((p) => p.richtung !== "Übertrag" && !p.betrag);
  if (null0.length) {
    add({ id: "null", stufe: "info", titel: `${null0.length} Posten stehen auf 0 €`,
      text: "Sie zählen aktuell nicht mit. Passt das noch – oder fehlt ein Betrag?",
      liste: null0.map((p) => [p.bezeichnung, p.rhythmus === "jährlich" ? `${String(p.tag).padStart(2, "0")}.${String(p.monat).padStart(2, "0")}.` : "monatlich", p.id]),
      schluessel: null0.length, aktionen: [] });
  }

  // 9) Positives Feedback
  if (u.zug && u.sparen / u.zug >= 0.2) {
    add({ id: "sparquote", stufe: "gut", titel: `Starke Sparquote: ${PROZ.format(u.sparen / u.zug)}`,
      text: `${eur(u.sparen)} pro Monat fließen in Vermögensaufbau. Viele Ratgeber empfehlen mindestens 10–20 %.`,
      schluessel: Math.round(u.sparen / u.zug * 100), aktionen: [] });
  }

  // 10) Vermögen: Zinsbindungen, fehlende Angaben
  out.push(...vermoegenEmpfehlungen(d));
  const vs = vermoegenSumme(d);
  if (!vListe(d).length && d.posten.some((p) => istAb(p) && RE_KREDIT.test(p.bezeichnung))) {
    add({ id: "vermoegen-start", stufe: "tipp", titel: "Kredite & Immobilien im Vermögen erfassen",
      text: "Mit Restschuld und Zinssatz trennt die App jede Rate in Zins und Tilgung, zeigt die Restschuld am Ende der Zinsbindung und das Eigenkapital pro Objekt.",
      schluessel: 1, aktionen: [["vermoegen", "", "Vermögen öffnen"]] });
  } else if (vs.fehlt) {
    add({ id: "vermoegen-fehlt", stufe: "info", titel: `${vs.fehlt} Angaben im Vermögen fehlen`,
      text: "Restschulden, Zinssätze, Guthaben und Immobilienwerte – ohne sie bleiben Nettovermögen und Zins/Tilgung unvollständig.",
      schluessel: vs.fehlt, aktionen: [["vermoegen", "", "Vermögen öffnen"]] });
  }

  const rang = { wichtig: 0, tipp: 1, info: 2, gut: 3 };
  const aus = d.einstellungen.ausgeblendet || {};
  return out
    .map((e) => ({ ...e, aus: aus[e.id] === String(e.schluessel) }))
    .sort((a, b) => rang[a.stufe] - rang[b.stufe] || (b.wirkung || 0) - (a.wirkung || 0));
}

const STUFE = {
  wichtig: ["Wichtig", "M12 2 1 21h22L12 2Zm1 15h-2v2h2v-2Zm0-7h-2v5h2v-5Z"],
  tipp: ["Tipp", "M9 21h6v-1H9v1Zm3-19a7 7 0 0 0-4 12.7V17h8v-2.3A7 7 0 0 0 12 2Z"],
  info: ["Info", "M11 7h2v2h-2V7Zm0 4h2v6h-2v-6Zm1-9a10 10 0 1 0 0 20 10 10 0 0 0 0-20Z"],
  gut: ["Gut", "M9 16.2 4.8 12l-1.4 1.4L9 19 21 7l-1.4-1.4L9 16.2Z"],
};
function empfehlungHtml(e, offen = false) {
  const [label, pfad] = STUFE[e.stufe];
  return `<details class="empf stufe-${e.stufe}" ${offen ? "open" : ""}>
    <summary>
      <span class="empf-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="${pfad}"/></svg></span>
      <span class="empf-kopf"><span class="empf-titel">${esc(e.titel)}</span>
        <span class="empf-meta"><span class="stufe">${label}</span>${e.wirkung ? `<span class="num">+${eur(e.wirkung)} / Monat möglich</span>` : ""}</span></span>
    </summary>
    <div class="empf-body">
      <p>${esc(e.text)}</p>
      ${e.liste?.length ? `<ul class="empf-liste">${e.liste.map(([n, w, id]) => `<li><button class="link-zeile" data-edit="${id}"><span>${esc(n)}</span><span class="num">${esc(w)}</span></button></li>`).join("")}</ul>` : ""}
      <div class="empf-aktionen">
        ${(e.aktionen || []).map(([typ, wert, text]) => `<button class="mini-btn primaer" data-aktion="${typ}" data-wert="${esc(wert)}">${esc(text)}</button>`).join("")}
        <button class="mini-btn" data-ausblenden="${e.id}" data-schluessel="${esc(e.schluessel)}">${e.aus ? "Wieder einblenden" : "Ausblenden"}</button>
      </div>
    </div>
  </details>`;
}

/* ---------- Demo-Daten (fiktiv) ---------- */
function demoDaten() {
  const P = (richtung, bezeichnung, betrag, extra = {}) => ({
    id: uid(), richtung, bezeichnung, betrag, art: "Lastschrift", rhythmus: "monatlich", tag: 1,
    fixVariabel: richtung === "Zugang" ? "-" : "fix", kostenSparen: richtung === "Zugang" ? "-" : "Kosten",
    konto: "Girokonto", verursacher: "Gemeinschaft", notiz: "", ...extra,
  });
  const J = (bez, betrag, monat, tag, extra = {}) => P("Abgang", bez, betrag, { rhythmus: "jährlich", monat, tag, intervall: 1, art: "manuell", ...extra });
  return {
    schema: 1,
    einstellungen: { ruecklagenZiel: 3000, kalenderKonto: "Girokonto", anfangsbestand: {} },
    listen: { konten: ["Girokonto", "Haushaltskonto"], verursacher: ["Gemeinschaft", "Person A", "Person B"], arten: ["Lastschrift", "Dauerauftrag", "Überweisung", "manuell"] },
    posten: [
      P("Zugang", "Gehalt Person A", 3900, { tag: 28, art: "Überweisung", verursacher: "Person A" }),
      P("Zugang", "Gehalt Person B", 1400, { tag: 28, art: "Überweisung", verursacher: "Person B" }),
      P("Zugang", "Kindergeld", 259, { tag: 4, art: "Überweisung" }),
      P("Abgang", "Miete", 1250, { tag: 1, art: "Dauerauftrag" }),
      P("Abgang", "Strom", 85, { tag: 15 }),
      P("Abgang", "Internet", 40, { tag: 28 }),
      P("Abgang", "Mobilfunk", 25, { tag: 21 }),
      P("Abgang", "Kita", 210, { tag: 5 }),
      P("Abgang", "Lebensmittel", 900, { konto: "Haushaltskonto", art: "manuell" }),
      P("Abgang", "Tanken", 180, { konto: "Haushaltskonto", art: "manuell" }),
      P("Abgang", "Freizeit", 150, { konto: "Haushaltskonto", art: "manuell", fixVariabel: "variabel" }),
      P("Übertrag", "Haushaltskonto", 0, { zielkonto: "Haushaltskonto", betragAuto: true, art: "Dauerauftrag", fixVariabel: "-", kostenSparen: "-" }),
      P("Abgang", "Streaming", 18, { tag: 25, fixVariabel: "variabel" }),
      P("Abgang", "ETF-Sparplan", 300, { tag: 2, art: "Dauerauftrag", kostenSparen: "Sparen", fixVariabel: "variabel" }),
      P("Abgang", "Bausparvertrag", 150, { tag: 28, kostenSparen: "Sparen" }),
      P("Abgang", "Rücklagen", 150, { tag: 1, art: "Dauerauftrag", kostenSparen: "Sparen", fixVariabel: "variabel" }),
      J("Kfz-Versicherung", 480, 1, 2, { art: "Lastschrift" }),
      J("Kfz-Steuer", 160, 10, 15, { art: "Lastschrift" }),
      J("Haftpflicht + Hausrat", 190, 3, 1, { art: "Lastschrift" }),
      J("Urlaub", 2500, 5, 1, { fixVariabel: "variabel" }),
      J("Geburtstage & Geschenke", 600, 4, 1, { fixVariabel: "variabel" }),
      J("Weihnachten", 500, 12, 1, { fixVariabel: "variabel" }),
      J("TÜV", 150, 3, 15, { intervall: 2, bezugsjahr: 2026, notiz: "alle zwei Jahre" }),
      J("Reifen", 600, 11, 15, { intervall: 3, bezugsjahr: 2027 }),
      J("Rundfunkbeitrag", 55.08, 2, 15, { art: "Lastschrift" }),
      J("Rundfunkbeitrag", 55.08, 5, 15, { art: "Lastschrift" }),
      J("Rundfunkbeitrag", 55.08, 8, 15, { art: "Lastschrift" }),
      J("Rundfunkbeitrag", 55.08, 11, 15, { art: "Lastschrift" }),
    ],
  };
}

function normalisieren(d) {
  d.schema ||= 1;
  d.einstellungen ||= {};
  d.einstellungen.anfangsbestand ||= {};
  d.einstellungen.ruecklagenZiel ??= 0;
  d.listen ||= {};
  d.listen.konten ||= [];
  d.listen.verursacher ||= [];
  d.listen.arten ||= ["Lastschrift", "Dauerauftrag", "Überweisung", "manuell"];
  d.posten ||= [];
  d.vermoegen ||= [];
  for (const p of d.posten) {
    p.id ||= uid();
    p.betrag = Number(p.betrag) || 0;
    if (p.rhythmus !== "jährlich") p.rhythmus = "monatlich";
    for (const k of [p.konto, p.zielkonto]) if (k && !d.listen.konten.includes(k)) d.listen.konten.push(k);
    if (p.verursacher && !d.listen.verursacher.includes(p.verursacher)) d.listen.verursacher.push(p.verursacher);
  }
  return d;
}

// Name und E-Mail des angemeldeten Kontos aus dem ID-Token lesen
function jwtKonto(idToken) {
  try {
    let b = idToken.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    b += "=".repeat((4 - (b.length % 4)) % 4);
    const c = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(b), (x) => x.charCodeAt(0))));
    const mail = c.preferred_username || c.email || c.upn || "";
    return mail || c.name ? { name: c.name || "", mail } : null;
  } catch { return null; }
}
// Angemeldetes Konto; bei älteren Anmeldungen ohne gespeichertes Konto beim OneDrive-Besitzer nachfragen
async function kontoInfo() {
  const k = LS.get("konto", null);
  if (k) return k;
  const tok = await AUTH.token();
  if (!tok) return null;
  try {
    const res = await fetch("https://graph.microsoft.com/v1.0/me/drive?$select=owner", { headers: { Authorization: "Bearer " + tok } });
    if (!res.ok) return null;
    const u = (await res.json()).owner?.user || {};
    const konto = { name: u.displayName || "", mail: u.email || "" };
    if (konto.name || konto.mail) LS.set("konto", konto);
    return konto;
  } catch { return null; }
}

/* ---------- Anmeldung bei Microsoft (OAuth 2.0 mit PKCE, ohne Zusatzbibliothek) ---------- */
const AUTH = {
  scope: "openid profile offline_access Files.ReadWrite",
  basis() { return `https://login.microsoftonline.com/${CFG.tenantId || "organizations"}/oauth2/v2.0`; },
  redirect() { return location.origin + location.pathname; },
  b64url(buf) { return btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); },
  async anmelden() {
    const verifier = this.b64url(crypto.getRandomValues(new Uint8Array(48)));
    const challenge = this.b64url(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier)));
    const state = uid() + uid();
    LS.set("pkce", { verifier, state, hash: location.hash });
    const q = new URLSearchParams({
      client_id: CFG.clientId, response_type: "code", redirect_uri: this.redirect(), response_mode: "query",
      scope: this.scope, state, code_challenge: challenge, code_challenge_method: "S256", prompt: "select_account",
    });
    location.assign(`${this.basis()}/authorize?${q}`);
  },
  async tokenAnfragen(params) {
    const res = await fetch(`${this.basis()}/token`, {
      method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ client_id: CFG.clientId, scope: this.scope, ...params }),
    });
    const j = await res.json();
    if (!res.ok) throw new Error(j.error_description || j.error || "Anmeldung fehlgeschlagen");
    const t = { access: j.access_token, refresh: j.refresh_token, ablauf: Date.now() + (j.expires_in - 60) * 1000 };
    LS.set("token", t);
    const konto = jwtKonto(j.id_token);
    if (konto) LS.set("konto", konto);
    return t;
  },
  // Rückkehr von der Microsoft-Anmeldeseite verarbeiten
  async rueckkehr() {
    const q = new URLSearchParams(location.search);
    if (!q.has("code") && !q.has("error")) return false;
    const pk = LS.get("pkce", null);
    LS.del("pkce");
    history.replaceState(null, "", this.redirect() + (pk?.hash || "#uebersicht"));
    if (q.has("error")) throw new Error(q.get("error_description") || q.get("error"));
    if (!pk || pk.state !== q.get("state")) throw new Error("Anmeldung ungültig – bitte erneut versuchen.");
    await this.tokenAnfragen({ grant_type: "authorization_code", code: q.get("code"), redirect_uri: this.redirect(), code_verifier: pk.verifier });
    return true;
  },
  async token() {
    const t = LS.get("token", null);
    if (!t) return null;
    if (t.access && Date.now() < t.ablauf) return t.access;
    if (!t.refresh) return null;
    try { return (await this.tokenAnfragen({ grant_type: "refresh_token", refresh_token: t.refresh })).access; }
    catch { LS.del("token"); return null; }
  },
  abmelden() { LS.del("token"); LS.del("cache"); LS.del("konto"); location.hash = "#uebersicht"; location.reload(); },
};

/* ---------- Speicher: OneDrive (Graph) oder Demo (lokal) ---------- */
const dateipfad = () => LS.get("dateipfad", CFG.dateipfad || "Real Cash App/realcash-daten.json");
const graphPfad = () => "https://graph.microsoft.com/v1.0/me/drive/root:/" + dateipfad().split("/").map(encodeURIComponent).join("/");

class NichtAngemeldet extends Error {}
class KeineDatei extends Error {}
class Konflikt extends Error {}

const SPEICHER = {
  async laden() {
    if (DEMO) { S.daten = normalisieren(LS.get("demo", null) || demoDaten()); return; }
    const tok = await AUTH.token();
    if (!tok) throw new NichtAngemeldet();
    let meta = await fetch(graphPfad() + "?select=id,eTag,lastModifiedDateTime,@microsoft.graph.downloadUrl", { headers: { Authorization: "Bearer " + tok } });
    if (meta.status === 401) { LS.del("token"); throw new NichtAngemeldet(); }
    if (meta.status === 404) {
      // Datei nicht am erwarteten Ort: im OneDrive nach dem Dateinamen suchen und den Fundort merken
      const pfad = await this.suchen(tok);
      if (!pfad) throw new KeineDatei();
      LS.set("dateipfad", pfad);
      meta = await fetch(graphPfad() + "?select=id,eTag,lastModifiedDateTime,@microsoft.graph.downloadUrl", { headers: { Authorization: "Bearer " + tok } });
      if (meta.status === 404) throw new KeineDatei();
    }
    if (!meta.ok) throw new Error("OneDrive nicht erreichbar (" + meta.status + ")");
    const m = await meta.json();
    const res = await fetch(m["@microsoft.graph.downloadUrl"], { cache: "no-store" });
    if (!res.ok) throw new Error("Datei konnte nicht geladen werden (" + res.status + ")");
    S.daten = normalisieren(await res.json());
    S.etag = m.eTag;
    S.geladenUm = Date.now();
    LS.set("cache", { daten: S.daten, zeit: Date.now() });
  },
  async suchen(tok) {
    // Die OneDrive-Suche liefert den Ordnerpfad oft nicht mit – dann für jeden Treffer einzeln nachfragen.
    const name = dateipfad().split("/").pop() || "realcash-daten.json";
    const h = { headers: { Authorization: "Bearer " + tok } };
    try {
      const res = await fetch(`https://graph.microsoft.com/v1.0/me/drive/root/search(q='${encodeURIComponent(name.replace(/'/g, "''"))}')?select=id,name,parentReference,file,lastModifiedDateTime`, h);
      if (!res.ok) return null;
      const treffer = (await res.json()).value
        .filter((i) => i.file && i.name === name)
        .sort((x, y) => String(y.lastModifiedDateTime).localeCompare(String(x.lastModifiedDateTime)));
      for (const t of treffer) {
        let pfad = t.parentReference?.path;
        if (!pfad?.includes("root:")) {
          const r = await fetch(`https://graph.microsoft.com/v1.0/me/drive/items/${encodeURIComponent(t.id)}?select=parentReference`, h);
          if (!r.ok) continue;
          pfad = (await r.json()).parentReference?.path;
        }
        if (!pfad?.includes("root:")) continue;
        const ordner = decodeURIComponent(pfad.split("root:")[1] || "").replace(/^\/+/, "");
        return (ordner ? ordner + "/" : "") + name;
      }
      return null;
    } catch { return null; }
  },
  async schreiben(neu, nurWennUnveraendert = true) {
    if (DEMO) { LS.set("demo", neu); S.daten = neu; return; }
    const tok = await AUTH.token();
    if (!tok) throw new NichtAngemeldet();
    const h = { Authorization: "Bearer " + tok, "Content-Type": "application/json" };
    if (nurWennUnveraendert && S.etag) h["If-Match"] = S.etag;
    const res = await fetch(graphPfad() + ":/content", { method: "PUT", headers: h, body: JSON.stringify(neu, null, 1) });
    if (res.status === 412) throw new Konflikt();
    if (res.status === 401) { LS.del("token"); throw new NichtAngemeldet(); }
    if (!res.ok) throw new Error("Speichern fehlgeschlagen (" + res.status + ")");
    const m = await res.json();
    S.etag = m.eTag; S.daten = neu;
    LS.set("cache", { daten: neu, zeit: Date.now() });
  },
};

// Änderung anwenden und speichern. Hat das andere Handy inzwischen gespeichert,
// wird der neue Stand geladen und die Änderung darauf erneut angewendet.
async function aendern(mutator, meldung = "Gespeichert") {
  status("Speichern …");
  for (let versuch = 0; versuch < 3; versuch++) {
    const kopie = structuredClone(S.daten);
    mutator(kopie);
    try {
      await SPEICHER.schreiben(normalisieren(kopie));
      status(meldung + (DEMO ? " (Demo)" : ""));
      render();
      return true;
    } catch (e) {
      if (e instanceof Konflikt) { await SPEICHER.laden(); continue; }
      fehler(e);
      return false;
    }
  }
  fehler(new Error("Speichern nicht möglich – bitte neu laden."));
  return false;
}

function status(t, istFehler = false) {
  const el = $("#status");
  el.textContent = t; el.classList.toggle("fehler", istFehler);
  clearTimeout(status.t);
  if (!istFehler) status.t = setTimeout(() => { el.textContent = standardStatus(); }, 2500);
}
function standardStatus() {
  if (!S.daten) return DEMO ? "Demo-Modus · Beispieldaten" : "";
  const m = mindestbestand(hauptkonto());
  return (DEMO ? "Demo · " : "") + (m ? `Heute mind. auf ${kurzKonto(hauptkonto())}: ${eur0(m.betrag)}` : "");
}

// Sollbestand: Kontostand, den der Plan für heute erwartet (nach allen heutigen Buchungen)
function sollHeute(konto, d = S.daten) {
  const h = heute(), j = h.getFullYear();
  const k = kalender(konto, j, d);
  const i = k.tage.findIndex((t) => t.datum.getTime() === h.getTime());
  if (i < 0) return null;
  const rest = k.tage.slice(i + 1);
  let naechste = rest.find((t) => t.posten.length);
  let saldoDanach = naechste?.saldo;
  if (!naechste) { // Jahreswechsel: erste Buchung im neuen Jahr
    const k2 = kalender(konto, j + 1, d);
    naechste = k2.tage.find((t) => t.posten.length);
    if (naechste) saldoDanach = k.tage[k.tage.length - 1].saldo + (naechste.rein - naechste.raus);
  }
  const tief = rest.reduce((m, t) => (!m || t.saldo < m.saldo ? t : m), null);
  return { saldo: k.tage[i].saldo, manuell: k.manuell, naechste, saldoDanach, tief, heuteTag: k.tage[i] };
}
function fehler(e) {
  console.error(e);
  if (e instanceof NichtAngemeldet) { zeigeLogin(); return; }
  status(e.message || String(e), true);
}

/* ---------- Ansichten ---------- */
const VIEWS = { uebersicht: viewUebersicht, posten: viewPosten, kalender: viewKalender, vermoegen: viewVermoegen };
function aktuellerTab() { const t = location.hash.slice(1); return VIEWS[t] ? t : "uebersicht"; }
function render(nurInhalt = false) {
  if (!S.daten) return;
  const tab = aktuellerTab();
  $$(".tabs [data-tab]").forEach((a) => (a.dataset.tab === tab ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current")));
  $("#btn-neu").hidden = false;
  const main = $("#inhalt");
  const out = VIEWS[tab]();
  const html = typeof out === "string" ? out : out.html, wzHtml = typeof out === "string" ? "" : out.werkzeug || "";
  main.innerHTML = html;
  binde(main, tab);
  if (!nurInhalt) {
    const wz = $("#werkzeug");
    wz.innerHTML = wzHtml;
    wz.hidden = !wzHtml;
    if (wzHtml) bindeWerkzeug(wz, tab);
  }
  masse();
}
// Höhe von Menü und Werkzeugleiste für Abstände (Inhalt, Plus-Knopf) merken
function masse() {
  const r = document.documentElement.style, wz = $("#werkzeug");
  r.setProperty("--nav-h", $(".tabs").offsetHeight + "px");
  r.setProperty("--werkzeug-h", wz.hidden ? "0px" : wz.offsetHeight + "px");
}
addEventListener("resize", () => masse());

function viewUebersicht() {
  const d = S.daten, u = uebersicht();
  const konto = hauptkonto();
  const quote = u.zug ? u.rc / u.zug : 0;
  const ampel = u.rc < 0 ? ["wichtig", "Plan geht nicht auf"] : quote < 0.05 ? ["tipp", "Knapp kalkuliert"] : ["gut", "Solide"];
  const h = heute();
  // nächste Zahlungen (30 Tage)
  const bis = new Date(h); bis.setDate(bis.getDate() + 30);
  const next = [...buchungen(h.getFullYear()), ...buchungen(h.getFullYear() + 1)]
    .filter((b) => b.datum >= h && b.datum <= bis && b.p.richtung !== "Übertrag" && Math.abs(b.betrag) >= 0.01);
  const nextSum = next.reduce((s, b) => s + (b.konto === konto ? b.betrag : 0), 0);
  const soll = sollHeute(konto);
  const weitere = d.listen.konten.filter((x) => x !== konto).map((x) => [x, sollHeute(x)]).filter(([, v]) => v);
  const mGes = mindestbestand(konto)?.betrag ?? 0, mMon = mindestbestand(konto, "monat")?.betrag ?? 0;
  const variabel = u.vari + (u.ohne || 0);
  const zahl0 = (v) => new Intl.NumberFormat("de-DE", { maximumFractionDigits: 0 }).format(Math.round(Math.abs(v)));
  const mini = (titel, wert, zeichen, cls = "") => `<div class="mini-kachel ${cls}"><span>${titel}</span><b class="num ${wert < 0 ? "neg" : ""}">${zeichen}${zahl0(wert)}</b></div>`;
  const anteil = (v) => (u.zug ? Math.max(0, v) / u.zug * 100 : 0);
  return `
  ${DEMO ? `<div class="hinweis-box">Demo-Modus mit Beispieldaten.</div>` : ""}
  ${soll ? `<a class="karte soll" href="#kalender" aria-label="Heute mindestens auf dem Konto, zum Kalender">
    <div class="hero-zeile">
      <div class="hero-label">Heute mindestens auf ${esc(kurzKonto(konto))}</div>
      <span class="soll-datum num">${h.toLocaleDateString("de-DE", { weekday: "short", day: "2-digit", month: "2-digit" })}</span>
    </div>
    <div class="soll-wert num">${eur0(mGes)}</div>
    <div class="kacheln">
      <div class="kachel"><span>davon Monatsausgaben</span><b class="num">${eur0(mMon)}</b><small>absolutes Minimum</small></div>
      <div class="kachel"><span>davon Jahresausgaben</span><b class="num">${eur0(Math.max(0, mGes - mMon))}</b><small>Puffer</small></div>
    </div>
    <div class="soll-next num"><span>Laut Plan heute auf dem Konto</span><b class="${soll.saldo < 0 ? "neg" : ""}">${eur0(soll.saldo)}</b></div>
    ${weitere.length ? `<div class="soll-weitere num">${weitere.map(([x, v]) => `<span>${esc(kurzKonto(x))} laut Plan <b>${eur0(v.saldo)}</b></span>`).join("")}</div>` : ""}
  </a>` : ""}
  <section class="karte rc-karte">
    <div class="karte-kopf"><h2>Real Cash <small>€ pro Monat</small></h2><span class="ampel stufe-${ampel[0]}">${ampel[1]}</span></div>
    <div class="mini-kacheln">
      ${mini("Zugänge", u.zug, "+", "pos")}
      ${mini("Fix", -u.fix, "−")}
      ${mini("Variabel", -variabel, "−")}
      ${mini("Real Cash", u.rc, u.rc < 0 ? "−" : "", "rc")}
    </div>
    <div class="anteil-balken" aria-hidden="true"><span style="width:${anteil(u.fix)}%;background:var(--series-1)"></span><span style="width:${anteil(variabel)}%;background:var(--series-2)"></span><span style="width:${anteil(u.rc)}%;background:var(--series-3)"></span></div>
  </section>

  <section class="karte">
    <div class="karte-kopf"><h2>Nächste 30 Tage</h2><span class="mehr num">${nextSum >= 0 ? "+" : "−"}${eur0(Math.abs(nextSum))} auf ${esc(kurzKonto(konto))}</span></div>
    ${next.length ? `<ul class="liste">${next.slice(0, S.alleNext ? 99 : 6).map((b) => `
      <li><button class="zeile" data-edit="${b.p.id}">
        <div class="datum-badge"><b>${b.datum.getDate()}.</b>${MON_KURZ[b.datum.getMonth()]}</div>
        <div class="zeile-haupt"><div class="zeile-titel">${esc(b.p.bezeichnung)}</div><div class="zeile-sub">${esc(kurzKonto(b.konto))}</div></div>
        <div class="zeile-betrag"><div class="b1 num ${b.betrag > 0 ? "pos" : ""}">${b.betrag > 0 ? "+" : "−"}${eur(Math.abs(b.betrag))}</div></div>
      </button></li>`).join("")}</ul>
      ${next.length > 6 && !S.alleNext ? `<button class="mini-btn breit" data-alle-next>Alle ${next.length} anzeigen</button>` : ""}` : `<p class="leer">Keine Zahlungen in den nächsten 30 Tagen.</p>`}
  </section>
  ${analyseHtml(u)}`;
}

// kleiner Jahresverlauf ohne Achsen (Detail im Kalender)
function miniVerlauf(k) {
  const W = 320, H = 54, w = k.tage.map((t) => t.saldo);
  const lo = Math.min(0, ...w), hi = Math.max(1, ...w);
  const x = (i) => (i / (w.length - 1)) * W, y = (v) => 4 + (1 - (v - lo) / (hi - lo)) * (H - 8);
  const heuteI = k.tage.findIndex((t) => t.datum.getTime() === heute().getTime());
  return `<svg class="mini-verlauf" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true">
    <line x1="0" x2="${W}" y1="${y(0)}" y2="${y(0)}" stroke="var(--line)" stroke-width="1"/>
    <path d="${w.map((v, i) => (i ? "L" : "M") + x(i).toFixed(1) + " " + y(v).toFixed(1)).join("")}" fill="none" stroke="var(--series-1)" stroke-width="1.5" vector-effect="non-scaling-stroke"/>
    ${heuteI >= 0 ? `<line x1="${x(heuteI)}" x2="${x(heuteI)}" y1="0" y2="${H}" stroke="var(--text-2)" stroke-width="1" stroke-dasharray="2 3" vector-effect="non-scaling-stroke"/>` : ""}
  </svg>`;
}

function kurzKonto(k) { return String(k || "").replace(/\s*(Gemeinschaftskonto|Monatsausgaben)$/i, ""); }

function postenPasst(p, f) {
  if (f.richtung !== "alle" && p.richtung !== f.richtung) return false;
  if (f.merkmal) {
    const [feld, wert] = f.merkmal.split(":");
    if (feld === "ks" && p.kostenSparen !== wert) return false;
    if (feld === "fv" && p.fixVariabel !== wert) return false;
    if (feld === "rh" && p.rhythmus !== wert) return false;
    if (feld === "konto" && p.konto !== wert) return false;
    if (feld === "ver" && p.verursacher !== wert) return false;
  }
  if (f.text) {
    const t = f.text.toLowerCase();
    if (![p.bezeichnung, p.notiz, p.konto, p.art, p.verursacher].some((x) => String(x || "").toLowerCase().includes(t))) return false;
  }
  return true;
}
const sortKey = (p) => (p.rhythmus === "jährlich" ? 100 + (p.monat || 1) * 32 + (p.tag || 1) : p.tag || 1);

function postenZeile(p) {
  const mw = monatswert(p);
  const vorz = p.richtung === "Zugang" ? "+" : p.richtung === "Übertrag" ? "⇄ " : "−";
  const datum = p.rhythmus === "jährlich"
    ? `<div class="datum-badge"><b>${p.tag}.</b>${MON_KURZ[(p.monat || 1) - 1]}</div>`
    : `<div class="datum-badge"><b>${p.tag}.</b>mtl.</div>`;
  const chips = [];
  if (p.kostenSparen === "Kosten") chips.push(`<span class="chip kosten">Kosten</span>`);
  if (p.kostenSparen === "Sparen") chips.push(`<span class="chip sparen">Sparen</span>`);
  if (p.fixVariabel === "fix" || p.fixVariabel === "variabel") chips.push(`<span class="chip">${p.fixVariabel}</span>`);
  if (intervall(p) > 1) chips.push(`<span class="chip">alle ${intervall(p)} J.</span>`);
  if (!p.betrag && p.richtung !== "Übertrag") chips.push(`<span class="chip null">0 €</span>`);
  const haupt = p.rhythmus === "jährlich" ? eur(p.betrag) : eur(mw);
  const neben = p.rhythmus === "jährlich" ? `${eur(mw)} / Monat` : `${eur0(mw * 12)} / Jahr`;
  return `<li><button class="zeile" data-edit="${p.id}">
    ${datum}
    <div class="zeile-haupt">
      <div class="zeile-titel">${esc(p.bezeichnung)}</div>
      <div class="zeile-sub">${chips.join("")}<span>${esc(kurzKonto(p.richtung === "Übertrag" ? p.konto + " → " + kurzKonto(p.zielkonto) : p.konto))}</span></div>
    </div>
    <div class="zeile-betrag"><div class="b1 num ${p.richtung === "Zugang" ? "pos" : ""}">${vorz}${haupt}</div><div class="b2 num">${neben}</div></div>
  </button></li>`;
}

function viewPosten() {
  const f = S.filter, d = S.daten;
  const liste = d.posten.filter((p) => postenPasst(p, f)).sort((a, b) => sortKey(a) - sortKey(b));
  const mon = liste.filter((p) => p.rhythmus !== "jährlich"), jahr = liste.filter((p) => p.rhythmus === "jährlich");
  const summe = liste.filter((p) => p.richtung !== "Übertrag").reduce((s, p) => s + (p.richtung === "Zugang" ? 1 : -1) * monatswert(p), 0);
  const opt = (v, t) => `<option value="${esc(v)}" ${f.merkmal === v ? "selected" : ""}>${esc(t)}</option>`;
  const seg = (v, t) => `<button data-richtung="${v}" aria-pressed="${f.richtung === v}">${t}</button>`;
  const werkzeug = `
    <div class="segment" role="group" aria-label="Art">${seg("alle", "Alle")}${seg("Abgang", "Abgänge")}${seg("Zugang", "Zugänge")}${seg("Übertrag", "Überträge")}</div>
    <div class="werkzeug-zeile">
    <input class="suche" type="search" placeholder="Suchen …" value="${esc(f.text)}" id="suche" aria-label="Posten suchen" enterkeyhint="search">
    <select class="klein" id="merkmal" aria-label="Filter">
      ${opt("", "Alle Merkmale")}${opt("ks:Kosten", "Kosten")}${opt("ks:Sparen", "Sparen")}${opt("fv:fix", "fix")}${opt("fv:variabel", "variabel")}
      ${opt("rh:monatlich", "monatlich")}${opt("rh:jährlich", "jährlich")}
      ${d.listen.konten.map((k) => opt("konto:" + k, "Konto: " + k)).join("")}
      ${d.listen.verursacher.map((k) => opt("ver:" + k, "Verursacher: " + k)).join("")}
    </select>
    </div>`;
  const html = `
  <div class="summenzeile num"><span>${liste.length} Posten</span><span>${summe >= 0 ? "+" : "−"}${eur(Math.abs(summe))} / Monat · ${eur0(Math.abs(summe) * 12)} / Jahr</span></div>
  ${mon.length ? `<section class="karte"><h2>Monatlich</h2><ul class="liste">${mon.map(postenZeile).join("")}</ul></section>` : ""}
  ${jahr.length ? `<section class="karte"><h2>Jährlich</h2><ul class="liste">${jahr.map(postenZeile).join("")}</ul></section>` : ""}
  ${!liste.length ? `<p class="leer">Keine Posten gefunden.</p>` : ""}`;
  return { html, werkzeug };
}

function viewKalender() {
  const d = S.daten;
  const konto = S.kalKonto || d.einstellungen.kalenderKonto || d.listen.konten[0];
  S.kalKonto = konto;
  const tag = S.kalDatum || heute();
  const j = tag.getFullYear();
  S.kalJahr = j;
  const k0 = kalender(konto, j);
  const ansicht = LS.get("kalAnsicht", "gesamt");
  const k = kalenderAnsicht(k0, ansicht);
  const istHeuteTag = tag.getTime() === heute().getTime();
  const gewTag = k.tage.find((t) => t.datum.getTime() === tag.getTime());
  const planWert = gewTag?.saldo ?? 0;
  const mind = mindestbestand(konto, k.ansicht, d, tag);
  const mindMonat = k.ansicht === "gesamt" ? mindestbestand(konto, "monat", d, tag) : null;
  const istJetzt = true;
  const titel = { gesamt: "Kontostand", monat: "Bestand Monatsausgaben", jahr: "Puffer Jahresausgaben" }[k.ansicht];
  const datumLang = tag.toLocaleDateString("de-DE", { weekday: "short", day: "2-digit", month: "2-digit", year: "numeric" });
  const iso = `${j}-${String(tag.getMonth() + 1).padStart(2, "0")}-${String(tag.getDate()).padStart(2, "0")}`;
  const monate = MONATE.map((name, m) => {
    const tage = k.tage.filter((t) => t.datum.getMonth() === m);
    const rein = tage.reduce((s, t) => s + t.rein, 0), raus = tage.reduce((s, t) => s + t.raus, 0);
    const gew = (t) => t.datum.getTime() === tag.getTime();
    const mitB = tage.filter((t) => t.posten.length || gew(t));
    return `<details class="monat" ${m === tag.getMonth() ? "open" : ""}>
      <summary><span class="monat-name">${name}</span><span class="monat-summen num"><span class="pos">+${eur0(rein)}</span><span>−${eur0(raus)}</span></span></summary>
      ${mitB.map((t) => `<div class="tag-gruppe ${gew(t) ? "ist-heute" : ""}">
        <div class="tag-kopf num"><span>${gew(t) ? `<b>${istHeuteTag ? "Heute" : "Gewählt"}</b> · ` : ""}${t.datum.toLocaleDateString("de-DE", { weekday: "short", day: "2-digit", month: "2-digit" })}</span></div>
        ${t.posten.length ? t.posten.map((x) => `<div class="buchung"><span>${esc(x.p.bezeichnung)}</span><span class="num ${x.betrag > 0 ? "pos" : ""}">${x.betrag > 0 ? "+" : "−"}${eur(Math.abs(x.betrag))}</span></div>`).join("") : `<div class="buchung"><span class="hinweis">keine Buchungen</span></div>`}
      </div>`).join("")}
    </details>`;
  }).join("");
  const werkzeug = `
  <div class="segment ansicht" role="group" aria-label="Darstellung des Bestands">${ANSICHTEN.map(([w, t]) => `<button data-ansicht="${w}" aria-pressed="${k.ansicht === w}">${t}</button>`).join("")}</div>
  <div class="werkzeug-zeile">
    <select class="klein" id="kal-konto" aria-label="Konto">${d.listen.konten.map((x) => `<option ${x === konto ? "selected" : ""}>${esc(x)}</option>`).join("")}</select>
    <label class="datum-knopf klein"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 2v2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2h-2V2h-2v2H9V2H7zm-2 8h14v10H5V10z"/></svg><span class="num">${datumLang}</span><input type="date" id="kal-datum" value="${iso}" aria-label="Datum wählen"></label>
    ${istHeuteTag ? "" : `<button class="mini-btn" data-kal-heute>Heute</button>`}
  </div>`;
  const html = `
  ${mind ? `<section class="karte heute-karte">
    <div class="hero-zeile">
      <div class="hero-label">${{ gesamt: "mindestens auf dem Konto", jahr: "Puffer für Jahresausgaben", monat: "Minimum für Monatsausgaben" }[k.ansicht].replace(/^./, (c) => (istHeuteTag ? "Heute " + c : "Am " + tag.toLocaleDateString("de-DE") + " " + c))}</div>
    </div>
    <div class="hero-wert num">${eur0(mind.betrag)}</div>
    ${mindMonat ? `<div class="kacheln">
      <div class="kachel"><span>davon Monatsausgaben</span><b class="num">${eur0(mindMonat.betrag)}</b><small>absolutes Minimum</small></div>
      <div class="kachel"><span>davon Jahresausgaben</span><b class="num">${eur0(Math.max(0, mind.betrag - mindMonat.betrag))}</b><small>Puffer</small></div>
    </div>` : ""}
    <p class="hinweis" style="margin:10px 0 0">${{ gesamt: "So viel muss an diesem Tag mindestens auf dem Konto sein, damit alle geplanten Zahlungen der folgenden 12 Monate gedeckt sind.", monat: "Nur die laufenden Zahlungen ohne jährliche Abgänge – darunter reicht es nicht einmal für den normalen Monat.", jahr: "Was zusätzlich zum Minimum für die kommenden Jahresausgaben bereitliegen sollte." }[k.ansicht]}</p>
    <div class="heute-vergleich num">
      <div><span>Laut Plan an diesem Tag</span><b class="${planWert < 0 ? "neg" : ""}">${eur0(planWert)}</b></div>
      <div><span>Abstand zum Minimum</span><b class="${planWert - mind.betrag < -0.5 ? "neg" : "pos"}">${planWert - mind.betrag >= 0 ? "+" : "−"}${eur0(Math.abs(planWert - mind.betrag))}</b></div>
    </div>
    ${k.ansicht === "gesamt" && istHeuteTag ? `<div class="abgleich"><span class="hinweis">${k.manuell ? "Plan basiert auf eurem abgeglichenen Kontostand." : "Plan basiert auf dem nötigen Startbestand."}</span><button class="mini-btn primaer" data-abgleich>Mit echtem Kontostand abgleichen</button></div>
    ${k.manuell ? `<button class="mini-btn" data-auto-start style="margin-top:8px">Wieder automatisch berechnen</button>` : ""}` : ""}
  </section>` : ""}
  <section class="karte ${istJetzt ? "jahr-karte" : ""}">
    ${istJetzt ? `<h2>Jahr ${j}</h2>` : ""}
    ${k.ansicht === "gesamt" ? `
    <div class="hero-label">${k.manuell ? "Eingetragener Anfangsbestand" : "Nötiger Startbestand"} am 01.01.${j}</div>
    <div class="hero-wert num">${eur(k.start)}</div>
    <div class="hero-sub">${k.manuell
      ? (k.tief < 0 ? `<span class="neg">Achtung: Kontostand fällt am ${datumText(k.tiefTag)} auf ${eur(k.tief)}.</span> Benötigt wären ${eur(k.sockel)}.` : `Tiefster Stand: ${eur(k.tief)} am ${datumText(k.tiefTag)}.`)
      : "Mit diesem Bestand am Jahresanfang rutscht das Konto im ganzen Jahr nie ins Minus."}</div>
    <div class="aufteilung num"><span>davon Minimum Monatsausgaben <b>${eur0(k0.monatStart)}</b></span><span>Puffer Jahresausgaben <b class="${k.start - k0.monatStart < 0 ? "neg" : ""}">${eur0(k.start - k0.monatStart)}</b></span></div>`
    : k.ansicht === "jahr" ? `
    <div class="hero-label">Puffer für Jahresausgaben am 01.01.${j}</div>
    <div class="hero-wert num ${k.start < 0 ? "neg" : ""}">${eur(k.start)}</div>
    <div class="hero-sub">Der Teil des Kontostands über dem Minimum für die Monatsausgaben. Die jährlichen Zahlungen werden daraus bezahlt.</div>`
    : `
    <div class="hero-label">Minimum für Monatsausgaben am 01.01.${j}</div>
    <div class="hero-wert num">${eur(k.start)}</div>
    <div class="hero-sub">Absolutes Minimum: So viel braucht das Konto allein für die laufenden Zahlungen (ohne jährliche Abgänge).</div>`}
    <div class="hero-sub num" style="margin-top:4px">Stand Jahresende: ${eur(k.tage[k.tage.length - 1].saldo)} (${k.ende >= 0 ? "+" : "−"}${eur(Math.abs(k.ende))} im Jahr)</div>
  </section>
  <section class="karte">
    <h2>${titel} ${j}</h2>
    ${linienDiagramm(k)}
  </section>
  <section class="karte"><h2>Monate</h2>${monate}</section>`;
  return { html, werkzeug };
}

function linienDiagramm(k) {
  const W = 360, H = 190, L = 44, R = 8, T = 10, B = 22;
  const werte = k.tage.map((t) => t.saldo);
  let lo = Math.min(0, ...werte), hi = Math.max(0, ...werte);
  if (hi - lo < 1) hi = lo + 1;
  const schritt = schoeneSchritte(lo, hi);
  lo = Math.floor(lo / schritt) * schritt; hi = Math.ceil(hi / schritt) * schritt;
  const n = werte.length;
  const x = (i) => L + (i / (n - 1)) * (W - L - R);
  const y = (v) => T + (1 - (v - lo) / (hi - lo)) * (H - T - B);
  let pfad = "";
  werte.forEach((v, i) => { pfad += (i ? "L" : "M") + x(i).toFixed(1) + " " + y(v).toFixed(1); });
  const ticks = [];
  for (let v = lo; v <= hi + 1e-6; v += schritt) ticks.push(v);
  const minI = werte.indexOf(Math.min(...werte));
  const monatsStarts = k.tage.map((t, i) => (t.datum.getDate() === 1 ? i : -1)).filter((i) => i >= 0);
  return `<svg class="diagramm" id="linie" viewBox="0 0 ${W} ${H}" role="img" aria-label="Kontostand im Jahresverlauf, tiefster Stand ${eur(werte[minI])} am ${datumText(k.tage[minI].datum)}">
    ${ticks.map((v) => `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="var(--grid)" stroke-width="1" ${Math.abs(v) < 1e-6 ? 'stroke-dasharray="0"' : ""}/>
      <text x="${L - 6}" y="${y(v) + 4}" text-anchor="end">${kurzEuro(v)}</text>`).join("")}
    <line x1="${L}" x2="${W - R}" y1="${y(0)}" y2="${y(0)}" stroke="var(--text-2)" stroke-width="1"/>
    ${monatsStarts.filter((_, m) => m % 2 === 0).map((i) => `<text x="${x(i) + 2}" y="${H - 6}">${MON_KURZ[k.tage[i].datum.getMonth()]}</text>`).join("")}
    <path d="${pfad}" fill="none" stroke="var(--series-1)" stroke-width="2" stroke-linejoin="round"/>
    ${(() => { // Markierung "heute"
      const hi2 = k.tage.findIndex((t) => t.datum.getTime() === heute().getTime());
      if (hi2 < 0) return "";
      const tx = x(hi2), ty = y(werte[hi2]);
      return `<line x1="${tx}" x2="${tx}" y1="${T}" y2="${H - B}" stroke="var(--text)" stroke-width="1" stroke-dasharray="3 3"/>
        <circle cx="${tx}" cy="${ty}" r="5" fill="var(--text)" stroke="var(--surface)" stroke-width="2"/>
        <text x="${tx > W - 70 ? tx - 6 : tx + 6}" y="${T + 10}" text-anchor="${tx > W - 70 ? "end" : "start"}" style="fill:var(--text);font-weight:600">Heute ${kurzEuro(werte[hi2])}</text>`;
    })()}
    <circle cx="${x(minI)}" cy="${y(werte[minI])}" r="4.5" fill="var(--series-1)" stroke="var(--surface)" stroke-width="2"/>
    <text x="${Math.min(x(minI) + 8, W - 90)}" y="${Math.max(y(werte[minI]) - 8, T + 10)}" style="fill:var(--text)">Tief ${kurzEuro(werte[minI])}</text>
    <line id="linie-x" x1="0" x2="0" y1="${T}" y2="${H - B}" stroke="var(--text-2)" stroke-width="1" visibility="hidden"/>
    <circle id="linie-p" r="4" fill="var(--series-1)" stroke="var(--surface)" stroke-width="2" visibility="hidden"/>
    <rect id="linie-hit" x="${L}" y="${T}" width="${W - L - R}" height="${H - T - B}" fill="transparent"/>
  </svg>`;
}
function schoeneSchritte(lo, hi) {
  const roh = (hi - lo) / 4, p = Math.pow(10, Math.floor(Math.log10(roh)));
  for (const f of [1, 2, 2.5, 5, 10]) if (roh <= f * p) return f * p;
  return 10 * p;
}
function kurzEuro(v) { return Math.abs(v) >= 1000 ? (v / 1000).toLocaleString("de-DE", { maximumFractionDigits: 1 }) + " T€" : Math.round(v) + " €"; }

// Analyse (früher eigenes Menü): Empfehlungen und aufklappbare Auswertungen
function analyseHtml(u) {
  const rc = u.rc;
  const blau = "var(--series-1)", orange = "var(--series-2)", gruen = "var(--series-3)";
  const blocks = [
    ["Kosten / Sparen", u.zug, [["Kosten", u.kosten, blau], ["Sparen", u.sparen, orange], ["Real Cash", rc, gruen]], "Anteil an den Zugängen"],
    ["fix / variabel", u.zug, [["fix", u.fix, blau], ["variabel", u.vari, orange], ["Real Cash", rc, gruen]], "Anteil an den Zugängen"],
    ["Kosten fix / variabel", u.kostenFix + u.kostenVar + rc, [["fix", u.kostenFix, blau], ["variabel", u.kostenVar, orange], ["Real Cash", rc, gruen]], ""],
    ["Sparen fix / variabel", u.sparenFix + u.sparenVar + rc, [["fix", u.sparenFix, blau], ["variabel", u.sparenVar, orange], ["Real Cash", rc, gruen]], ""],
  ];
  const top = S.daten.posten.filter((p) => p.richtung === "Abgang").sort((a, b) => monatswert(b) - monatswert(a)).slice(0, 10);
  const maxTop = monatswert(top[0] || { betrag: 1 }) || 1;
  const ver = {};
  for (const p of S.daten.posten) if (p.richtung === "Abgang") ver[p.verursacher || "–"] = (ver[p.verursacher || "–"] || 0) + monatswert(p);
  const emp = empfehlungen(), sichtbar = emp.filter((e) => !e.aus), aus = emp.filter((e) => e.aus);
  const erste = sichtbar.slice(0, 3), rest = sichtbar.slice(3);
  const klapp = (titel, inhalt, sub = "") => `<details class="karte klapp"><summary><h2>${titel}</h2>${sub ? `<span class="mehr">${sub}</span>` : ""}</summary><div class="klapp-inhalt">${inhalt}</div></details>`;
  return `
  <section class="karte" id="empfehlungen">
    <div class="karte-kopf"><h2>Empfehlungen</h2><span class="mehr leise">${sichtbar.length} offen</span></div>
    ${erste.length ? erste.map((e) => empfehlungHtml(e)).join("") : `<p class="leer">Keine offenen Empfehlungen.</p>`}
    ${rest.length ? `<details class="ausgeblendet"><summary>${rest.length} weitere</summary>${rest.map((e) => empfehlungHtml(e)).join("")}</details>` : ""}
    ${aus.length ? `<details class="ausgeblendet"><summary>${aus.length} ausgeblendet</summary>${aus.map((e) => empfehlungHtml(e)).join("")}</details>` : ""}
  </section>
  ${klapp("Aufteilung der Zugänge", `<div class="donut-raster">${blocks.map(([titel, basis, teile, sub]) => `
    <div class="donut-block">
      <h3>${titel}</h3>
      <div class="donut-wrap">${donut(teile, basis, titel)}
        <table class="donut-tab num"><tbody>${teile.map(([n, v, c]) => `<tr><td><span class="farbe" style="background:${c}"></span>${n}</td><td>${basis ? PROZ.format(v / basis) : "–"}</td><td>${eur0(v)}</td></tr>`).join("")}</tbody></table>
      </div>
      ${sub ? `<div class="hinweis" style="margin-top:6px">${sub} (${eur0(basis)} / Monat)</div>` : ""}
    </div>`).join("")}
  </div><p class="hinweis" style="margin:10px 0 0">Jährliche Kosten sind anteilig auf den Monat umgelegt. Sparraten zählen zu den Abgängen.</p>`)}
  ${klapp("Größte Abgänge", `<ul class="liste">${top.map((p) => `<li><button class="zeile" data-edit="${p.id}"><div class="zeile-haupt">
      <div class="zeile-titel">${esc(p.bezeichnung)}</div>
      <div class="balken"><span style="width:${(monatswert(p) / maxTop) * 100}%"></span></div></div>
      <div class="zeile-betrag"><div class="b1 num">${eur(monatswert(p))}</div></div></button></li>`).join("")}</ul>`, "pro Monat")}
  ${klapp("Abgänge nach Verursacher", `<table class="rechnung num"><tbody>${Object.entries(ver).sort((a, b) => b[1] - a[1]).map(([n, v]) => `<tr><td>${esc(n)}</td><td>${eur(v)}</td><td>${eur0(v * 12)}</td></tr>`).join("")}</tbody></table>`, "Monat · Jahr")}
  <p class="hinweis fuss">Berechnet direkt auf diesem Gerät aus euren Plandaten. Keine Anlage- oder Steuerberatung.</p>`;
}

function donut(teile, basis, titel) {
  const R = 50, r = 32, C = 60;
  const pos = teile.map(([n, v, c]) => [n, Math.max(0, v), c]);
  const total = pos.reduce((s, t) => s + t[1], 0) || 1;
  let a = -Math.PI / 2, segs = "";
  const gap = pos.filter((t) => t[1] > 0).length > 1 ? 0.025 : 0;
  for (const [n, v, c] of pos) {
    if (v <= 0) continue;
    const w = (v / total) * Math.PI * 2;
    const a0 = a + gap / 2, a1 = a + w - gap / 2;
    a += w;
    if (w >= Math.PI * 2 - 1e-6) { segs += `<circle cx="${C}" cy="${C}" r="${(R + r) / 2}" fill="none" stroke="${c}" stroke-width="${R - r}"/>`; continue; }
    const big = a1 - a0 > Math.PI ? 1 : 0;
    const p = (rad, ang) => `${(C + rad * Math.cos(ang)).toFixed(2)} ${(C + rad * Math.sin(ang)).toFixed(2)}`;
    segs += `<path d="M${p(R, a0)} A${R} ${R} 0 ${big} 1 ${p(R, a1)} L${p(r, a1)} A${r} ${r} 0 ${big} 0 ${p(r, a0)} Z" fill="${c}" data-tip="${esc(n)}: ${eur(v)} (${PROZ.format(v / (basis || total))})"/>`;
  }
  return `<svg viewBox="0 0 120 120" role="img" aria-label="${esc(titel)}">${segs}</svg>`;
}

/* ---------- Interaktion ---------- */
function bindeWerkzeug(wz, tab) {
  if (tab === "posten") {
    const suche = $("#suche", wz);
    suche.addEventListener("input", () => { S.filter.text = suche.value; LS.set("filter", S.filter); render(true); });
    $$("[data-richtung]", wz).forEach((b) => b.addEventListener("click", () => { S.filter.richtung = b.dataset.richtung; LS.set("filter", S.filter); render(); }));
    $("#merkmal", wz).addEventListener("change", (e) => { S.filter.merkmal = e.target.value; LS.set("filter", S.filter); render(); });
  }
  if (tab === "kalender") {
    $("#kal-konto").addEventListener("change", (e) => { S.kalKonto = e.target.value; render(); });
    $("#kal-datum").addEventListener("change", (e) => {
      const [y, mo, da] = String(e.target.value || "").split("-").map(Number);
      if (y) { S.kalDatum = new Date(y, mo - 1, da); render(); }
    });
    $("[data-kal-heute]", wz)?.addEventListener("click", () => { S.kalDatum = null; render(); });
    $$("[data-ansicht]", wz).forEach((b) => b.addEventListener("click", () => { LS.set("kalAnsicht", b.dataset.ansicht); render(); }));
  }
}
function binde(main, tab) {
  $$("[data-edit]", main).forEach((b) => b.addEventListener("click", () => formular(S.daten.posten.find((p) => p.id === b.dataset.edit))));
  if (tab === "posten") {
  }
  if (tab === "kalender") {
    const svg = $("#linie");
    if (svg) linienHover(svg, kalenderAnsicht(kalender(S.kalKonto, S.kalJahr), LS.get("kalAnsicht", "gesamt")));
    $("[data-abgleich]", main)?.addEventListener("click", async () => {
      const k = kalender(S.kalKonto, S.kalJahr);
      const t = k.tage.find((x) => x.datum.getTime() === heute().getTime());
      const ein = prompt(`Aktueller Kontostand von ${S.kalKonto} laut Banking-App (heute, nach allen heutigen Buchungen):`, "");
      if (ein == null || !ein.trim()) return;
      const ist = zahl(ein);
      if (Number.isNaN(ist) || !t) { status("Betrag ungültig", true); return; }
      const start = Math.round((ist - t.saldoRoh) * 100) / 100;
      const konto = S.kalKonto;
      await aendern((x) => { x.einstellungen.anfangsbestand = { ...(x.einstellungen.anfangsbestand || {}), [konto]: start }; }, "Abgeglichen");
    });
    $("[data-auto-start]", main)?.addEventListener("click", async () => {
      const konto = S.kalKonto;
      await aendern((x) => { const a = { ...(x.einstellungen.anfangsbestand || {}) }; delete a[konto]; x.einstellungen.anfangsbestand = a; }, "Automatisch");
    });
  }
  if (tab === "vermoegen") bindeVermoegen(main);
  // Empfehlungen
  $$("[data-ausblenden]", main).forEach((b) => b.addEventListener("click", async () => {
    const id = b.dataset.ausblenden, key = b.dataset.schluessel;
    await aendern((x) => {
      const a = { ...(x.einstellungen.ausgeblendet || {}) };
      if (a[id] === key) delete a[id]; else a[id] = key;
      x.einstellungen.ausgeblendet = a;
    }, "Gespeichert");
  }));
  $$("[data-aktion]", main).forEach((b) => b.addEventListener("click", () => {
    const typ = b.dataset.aktion, wert = b.dataset.wert;
    if (typ === "kalender") { S.kalKonto = hauptkonto(); location.hash = "#kalender"; }
    if (typ === "vermoegen") location.hash = "#vermoegen";
    if (typ === "filter") { S.filter = { text: wert, richtung: "alle", merkmal: "" }; LS.set("filter", S.filter); location.hash = "#posten"; }
  }));
  $("[data-alle-next]", main)?.addEventListener("click", () => { S.alleNext = true; render(); });
  $$("[data-tip]", main).forEach((el) => {
    const zeigen = (ev) => tip(el.dataset.tip, ev.clientX, ev.clientY);
    el.addEventListener("pointerenter", zeigen); el.addEventListener("pointermove", zeigen);
    el.addEventListener("pointerleave", () => tip(null));
  });
}
function tip(text, x, y) {
  const t = $("#tooltip");
  if (!text) { t.hidden = true; return; }
  t.textContent = text; t.hidden = false;
  const w = t.offsetWidth;
  t.style.left = Math.max(8, Math.min(innerWidth - w - 8, x - w / 2)) + "px";
  t.style.top = Math.max(8, y - t.offsetHeight - 14) + "px";
}
function linienHover(svg, k) {
  const hit = $("#linie-hit", svg), lx = $("#linie-x", svg), pt = $("#linie-p", svg);
  const vb = svg.viewBox.baseVal, L = Number(hit.getAttribute("x")), Wd = Number(hit.getAttribute("width"));
  const ys = k.tage.map((t) => t.saldo);
  let lo = Math.min(0, ...ys), hi = Math.max(0, ...ys); if (hi - lo < 1) hi = lo + 1;
  const st = schoeneSchritte(lo, hi); lo = Math.floor(lo / st) * st; hi = Math.ceil(hi / st) * st;
  const T = Number(hit.getAttribute("y")), Hh = Number(hit.getAttribute("height"));
  const bewegen = (ev) => {
    const r = svg.getBoundingClientRect();
    const sx = ((ev.clientX - r.left) / r.width) * vb.width;
    const i = Math.max(0, Math.min(ys.length - 1, Math.round(((sx - L) / Wd) * (ys.length - 1))));
    const cx = L + (i / (ys.length - 1)) * Wd, cy = T + (1 - (ys[i] - lo) / (hi - lo)) * Hh;
    lx.setAttribute("x1", cx); lx.setAttribute("x2", cx); lx.setAttribute("visibility", "visible");
    pt.setAttribute("cx", cx); pt.setAttribute("cy", cy); pt.setAttribute("visibility", "visible");
    const t = k.tage[i];
    const zeilen = t.posten.slice(0, 4).map((x) => `${x.betrag > 0 ? "+" : "−"}${eur(Math.abs(x.betrag))} ${x.p.bezeichnung}`);
    if (t.posten.length > 4) zeilen.push(`… und ${t.posten.length - 4} weitere`);
    tip(`${t.datum.toLocaleDateString("de-DE")}: ${eur(t.saldo)}${zeilen.length ? "\n" + zeilen.join("\n") : ""}`, ev.clientX, r.top + (cy / vb.height) * r.height);
    $("#tooltip").style.whiteSpace = "pre-line";
  };
  hit.addEventListener("pointermove", bewegen);
  hit.addEventListener("pointerdown", bewegen);
  hit.addEventListener("pointerleave", () => { tip(null); lx.setAttribute("visibility", "hidden"); pt.setAttribute("visibility", "hidden"); });
}

/* ---------- Eingabemaske ---------- */
function formular(p) {
  const d = S.daten, neu = !p || !!p._neu;
  const v = p ? structuredClone(p) : {
    id: uid(), richtung: "Abgang", bezeichnung: "", art: "Lastschrift", rhythmus: "monatlich", tag: 1, monat: 1, intervall: 1,
    betrag: 0, fixVariabel: "fix", kostenSparen: "Kosten", konto: d.einstellungen.kalenderKonto || d.listen.konten[0] || "",
    verursacher: d.listen.verursacher[0] || "Gemeinschaft", notiz: "",
  };
  const dlg = $("#dlg");
  const seg = (name, wert, opts) => `<div class="segment" role="group">${opts.map(([w, t]) => `<button type="button" data-seg="${name}" data-wert="${esc(w)}" aria-pressed="${wert === w}">${t}</button>`).join("")}</div>`;
  const sel = (name, wert, opts, frei = true) => `<select name="${name}">${[...new Set([...(opts || []), ...(wert && !opts.includes(wert) ? [wert] : [])])].map((o) => `<option ${o === wert ? "selected" : ""}>${esc(o)}</option>`).join("")}${frei ? `<option value="__neu">+ Neu …</option>` : ""}</select>`;
  const zeichne = () => {
    const ub = v.richtung === "Übertrag", jr = v.rhythmus === "jährlich";
    const tage = Array.from({ length: 31 }, (_, i) => i + 1);
    dlg.innerHTML = `
    <form method="dialog" id="pform" novalidate>
      <div class="blatt-kopf">
        <button type="button" class="text-btn" data-zu>Abbrechen</button>
        <h2 id="dlg-titel">${neu ? "Neuer Posten" : "Posten bearbeiten"}</h2>
        <button type="submit" class="text-btn">Sichern</button>
      </div>
      <div class="blatt-inhalt">
        <div class="feldgruppe">
          <div class="seg-feld">${seg("richtung", v.richtung, [["Abgang", "Abgang"], ["Zugang", "Zugang"], ["Übertrag", "Übertrag"]])}</div>
          <div class="feld"><label for="f-bez">Bezeichnung</label><input id="f-bez" name="bezeichnung" value="${esc(v.bezeichnung)}" placeholder="z. B. Strom" autocomplete="off" required></div>
          <div class="feld"><label>Zahlungsart</label>${sel("art", v.art, d.listen.arten)}</div>
        </div>
        <div class="gruppen-titel">Betrag & Termin</div>
        <div class="feldgruppe">
          <div class="seg-feld">${seg("rhythmus", v.rhythmus, [["monatlich", "Monatlich"], ["jährlich", "Jährlich"]])}</div>
          ${ub ? `<div class="seg-feld">${seg("betragAuto", v.betragAuto ? "1" : "0", [["1", "Automatisch (Summe Zielkonto)"], ["0", "Fester Betrag"]])}</div>` : ""}
          ${ub && v.betragAuto ? `<div class="feld"><span class="lbl">Betrag</span><span class="num">${eur(uebertragBetrag(v))}</span></div>` :
            `<div class="feld"><label for="f-betrag">${jr ? "Betrag pro Zahlung" : "Betrag pro Monat"}</label><input id="f-betrag" name="betrag" inputmode="decimal" value="${v.betrag ? String(v.betrag).replace(".", ",") : ""}" placeholder="0,00 €"></div>`}
          ${jr ? `<div class="feld"><label>Monat</label><select name="monat">${MONATE.map((m, i) => `<option value="${i + 1}" ${v.monat === i + 1 ? "selected" : ""}>${m}</option>`).join("")}</select></div>` : ""}
          <div class="feld"><label>${jr ? "Tag" : "Zahltag im Monat"}</label><select name="tag">${tage.map((t) => `<option ${v.tag === t ? "selected" : ""}>${t}</option>`).join("")}</select></div>
          ${jr ? `<div class="feld"><label>Wiederholung</label><select name="intervall">${[1, 2, 3, 4, 5].map((i) => `<option value="${i}" ${intervall(v) === i ? "selected" : ""}>${i === 1 ? "jedes Jahr" : `alle ${i} Jahre`}</option>`).join("")}</select></div>
            ${intervall(v) > 1 ? `<div class="feld"><label for="f-bj">Nächstes Mal im Jahr</label><input id="f-bj" name="bezugsjahr" inputmode="numeric" value="${v.bezugsjahr || new Date().getFullYear()}"></div>` : ""}` : ""}
        </div>
        <div class="vorschau num" id="vorschau"></div>
        <div class="gruppen-titel">Zuordnung</div>
        <div class="feldgruppe">
          ${!ub && v.richtung === "Abgang" ? `
          <div class="seg-feld"><span class="lbl">fix / variabel</span>${seg("fixVariabel", v.fixVariabel, [["fix", "fix"], ["variabel", "variabel"]])}</div>
          <div class="seg-feld"><span class="lbl">Kosten / Sparen</span>${seg("kostenSparen", v.kostenSparen, [["Kosten", "Kosten"], ["Sparen", "Sparen"]])}</div>` : ""}
          <div class="feld"><label>${ub ? "Von Konto" : "Konto"}</label>${sel("konto", v.konto, d.listen.konten)}</div>
          ${ub ? `<div class="feld"><label>Auf Konto</label>${sel("zielkonto", v.zielkonto || "", d.listen.konten)}</div>` : ""}
          <div class="feld"><label>Verursacher</label>${sel("verursacher", v.verursacher, d.listen.verursacher)}</div>
          ${vListe(d).length ? `<div class="feld"><label>Gehört zu</label><select name="verknuepft"><option value="">– nichts –</option>${vListe(d).map((x) => `<option value="${x.id}" ${v.verknuepft === x.id ? "selected" : ""}>${esc(x.name)} · ${VTYP[x.typ].name}</option>`).join("")}</select></div>` : ""}
          <div class="feld block"><label for="f-notiz">Notiz</label><textarea id="f-notiz" name="notiz" rows="2">${esc(v.notiz)}</textarea></div>
        </div>
        <button type="submit" class="knopf primaer">Sichern</button>
        ${neu ? "" : `<button type="button" class="knopf sekundaer" data-dupl>Duplizieren</button><button type="button" class="knopf gefahr" data-loeschen>Löschen</button>`}
      </div>
    </form>`;
    vorschau();
    const f = $("#pform");
    f.addEventListener("input", (e) => { lesen(); if (["intervall"].includes(e.target.name)) { zeichne(); return; } vorschau(); });
    f.addEventListener("change", async (e) => {
      if (e.target.tagName === "SELECT" && e.target.value === "__neu") {
        const name = prompt("Neuer Eintrag:");
        const listeName = { konto: "konten", zielkonto: "konten", verursacher: "verursacher", art: "arten" }[e.target.name];
        if (name && name.trim()) { if (!d.listen[listeName].includes(name.trim())) d.listen[listeName].push(name.trim()); v[e.target.name] = name.trim(); }
        lesen(true); zeichne(); return;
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
        if (w === "Übertrag") { v.betragAuto ??= true; v.rhythmus = "monatlich"; v.zielkonto ||= d.listen.konten.find((k) => k !== v.konto) || ""; }
      }
      zeichne();
    }));
    $("[data-zu]", f).addEventListener("click", () => dlg.close());
    f.addEventListener("submit", async (e) => {
      e.preventDefault(); lesen();
      if (!v.bezeichnung.trim()) { $("#f-bez").focus(); status("Bitte eine Bezeichnung eingeben", true); return; }
      if (Number.isNaN(v.betrag)) { $("#f-betrag").focus(); status("Betrag ungültig", true); return; }
      if (v.richtung === "Übertrag" && !v.zielkonto) { status("Bitte ein Zielkonto wählen", true); return; }
      const listen = structuredClone(d.listen);
      dlg.close();
      await aendern((x) => {
        x.listen = { ...x.listen, konten: [...new Set([...x.listen.konten, ...listen.konten])], verursacher: [...new Set([...x.listen.verursacher, ...listen.verursacher])], arten: [...new Set([...x.listen.arten, ...listen.arten])] };
        const i = x.posten.findIndex((q) => q.id === v.id);
        const sauber = bereinigen(v);
        if (i >= 0) x.posten[i] = sauber; else x.posten.push(sauber);
      }, neu ? "Posten angelegt" : "Gespeichert");
    });
    $("[data-loeschen]", f)?.addEventListener("click", async () => {
      if (!confirm(`„${v.bezeichnung}“ wirklich löschen?`)) return;
      dlg.close();
      await aendern((x) => { x.posten = x.posten.filter((q) => q.id !== v.id); }, "Gelöscht");
    });
    $("[data-dupl]", f)?.addEventListener("click", () => { dlg.close(); formular({ ...structuredClone(v), id: uid(), bezeichnung: v.bezeichnung + " (Kopie)", _neu: true }); });
  };
  const lesen = (ohneBetrag) => {
    const f = $("#pform"); if (!f) return;
    const fd = new FormData(f);
    for (const [k, val] of fd.entries()) {
      if (val === "__neu") continue;
      if (k === "betrag") { if (!ohneBetrag) v.betrag = zahl(val); }
      else if (["tag", "monat", "intervall", "bezugsjahr"].includes(k)) v[k] = Number(val) || undefined;
      else v[k] = val;
    }
  };
  const vorschau = () => {
    const el = $("#vorschau"); if (!el) return;
    if (Number.isNaN(v.betrag)) { el.textContent = "Bitte einen gültigen Betrag eingeben, z. B. 49,90"; return; }
    const mw = monatswert(v);
    el.textContent = v.rhythmus === "jährlich" ? `entspricht ${eur(mw)} pro Monat` : `entspricht ${eur(mw * 12)} pro Jahr`;
  };
  if (p && p._neu) { delete v._neu; }
  zeichne();
  dlg.showModal();
  if (neu) setTimeout(() => $("#f-bez")?.focus(), 50);
}
// eine Kopie nur mit den Feldern, die zur gewählten Art gehören
function bereinigen(v) {
  const p = { id: v.id, richtung: v.richtung, bezeichnung: v.bezeichnung.trim(), art: v.art, rhythmus: v.rhythmus, tag: v.tag || 1,
    betrag: Math.round((v.betrag || 0) * 100) / 100, fixVariabel: v.fixVariabel, kostenSparen: v.kostenSparen,
    konto: v.konto, verursacher: v.verursacher, notiz: v.notiz || "" };
  if (v.rhythmus === "jährlich") { p.monat = v.monat || 1; p.intervall = v.intervall || 1; if (p.intervall > 1) p.bezugsjahr = v.bezugsjahr || new Date().getFullYear(); }
  if (v.richtung === "Übertrag") { p.zielkonto = v.zielkonto; p.betragAuto = !!v.betragAuto; p.fixVariabel = "-"; p.kostenSparen = "-"; }
  if (v.richtung === "Zugang") { p.fixVariabel = "-"; p.kostenSparen = "-"; }
  if (v.verknuepft) p.verknuepft = v.verknuepft;
  return p;
}

/* ---------- Einstellungen ---------- */
function einstellungen() {
  const d = S.daten, dlg = $("#dlg");
  const konto = d.einstellungen.kalenderKonto || d.listen.konten[0];
  const ab = d.einstellungen.anfangsbestand || {};
  dlg.innerHTML = `
  <form method="dialog" id="eform">
    <div class="blatt-kopf"><button type="button" class="text-btn" data-zu>Schließen</button><h2 id="dlg-titel">Einstellungen</h2><button type="submit" class="text-btn">Sichern</button></div>
    <div class="blatt-inhalt">
      <div class="gruppen-titel">Darstellung</div>
      <div class="feldgruppe">
        <div class="seg-feld"><div class="segment" role="group" aria-label="Darstellung">${[["dunkel", "Dunkel"], ["hell", "Hell"], ["automatisch", "Wie System"]].map(([w, t]) => `<button type="button" data-design="${w}" aria-pressed="${LS.get("design", "dunkel") === w}">${t}</button>`).join("")}</div></div>
      </div>
      <div class="gruppen-titel">Planung</div>
      <div class="feldgruppe">
        <div class="feld"><label for="e-ziel">Rücklagen-Ziel</label><input id="e-ziel" name="ziel" inputmode="decimal" value="${String(d.einstellungen.ruecklagenZiel || "").replace(".", ",")}"></div>
        <div class="feld"><label>Hauptkonto</label><select name="konto">${d.listen.konten.map((k) => `<option ${k === konto ? "selected" : ""}>${esc(k)}</option>`).join("")}</select></div>
        ${d.listen.konten.map((k, i) => `<div class="feld"><label for="e-ab${i}">Anfangsbestand ${esc(kurzKonto(k))}</label><input id="e-ab${i}" data-konto="${esc(k)}" name="ab" inputmode="decimal" placeholder="automatisch" value="${typeof ab[k] === "number" ? String(ab[k]).replace(".", ",") : ""}"></div>`).join("")}
      </div>
      <p class="vorschau">Ohne Anfangsbestand berechnet der Kalender automatisch den nötigen Startbestand am 01.01., damit das Konto nie unter 0 € fällt.</p>
      <div class="gruppen-titel">Export</div>
      ${DEMO ? "" : `<button type="button" class="knopf primaer" data-excel-onedrive>Excel in OneDrive speichern</button>`}
      <button type="button" class="knopf sekundaer" data-excel>Excel herunterladen</button>
      <p class="vorschau">Gleicher Aufbau wie eure ursprüngliche Excel: Übersicht, Einzelaufstellung, Kontenkalender, Diagramme – mit allen aktuellen Posten.</p>
      <div class="gruppen-titel">Selbstauskunft</div>
      <button type="button" class="knopf sekundaer" data-selbstauskunft>Selbstauskunft erstellen …</button>
      <p class="vorschau">Für Bank oder Vermieter: Einnahmen, Ausgaben, Immobilien, Kredite und Vermögen aus der App – ergänzt um eure persönlichen Angaben. Als PDF druckbar.</p>
      <div class="gruppen-titel">Daten</div>
      <button type="button" class="knopf sekundaer" data-export-json>Sicherung herunterladen (JSON)</button>
      <button type="button" class="knopf sekundaer" data-import>Daten importieren (JSON) …</button>
      <input type="file" accept="application/json,.json" id="e-datei" hidden>
      ${DEMO ? "" : `
      <div class="gruppen-titel" style="margin-top:14px">OneDrive</div>
      <p class="konto-zeile">Angemeldet als <b id="e-konto">…</b></p>
      <div class="feldgruppe"><div class="feld block"><label for="e-pfad">Speicherort der Datei</label><input id="e-pfad" name="pfad" style="text-align:left" value="${esc(dateipfad())}"></div></div>
      <button type="button" class="knopf sekundaer" data-neu-laden>Neu laden (Daten &amp; App)</button>
      <button type="button" class="knopf gefahr" data-abmelden>Abmelden</button>`}
      ${DEMO ? `<button type="button" class="knopf gefahr" data-demo-reset>Beispieldaten zurücksetzen</button>` : ""}
      <p class="vorschau">${DEMO ? "Demo-Modus: Daten liegen nur in diesem Browser." : "Daten liegen ausschließlich in eurem OneDrive."} · Version 2.6</p>
    </div>
  </form>`;
  const f = $("#eform");
  if (!DEMO) kontoInfo().then((k) => {
    const el = $("#e-konto", f);
    if (el) el.textContent = k ? [k.name, k.mail && `(${k.mail})`].filter(Boolean).join(" ") : "unbekannt";
  });
  $("[data-zu]", f).addEventListener("click", () => dlg.close());
  $$("[data-design]", f).forEach((b) => b.addEventListener("click", () => {
    LS.set("design", b.dataset.design);
    design();
    $$("[data-design]", f).forEach((x) => x.setAttribute("aria-pressed", x === b));
  }));
  f.addEventListener("submit", async (e) => {
    e.preventDefault();
    const fd = new FormData(f);
    const ziel = zahl(fd.get("ziel")), hk = fd.get("konto");
    const abn = {};
    $$("[name=ab]", f).forEach((i) => { const n = zahl(i.value); if (i.value.trim() && !Number.isNaN(n)) abn[i.dataset.konto] = n; });
    if (!DEMO) { const pf = String(fd.get("pfad") || "").trim().replace(/^\/+/, ""); if (pf && pf !== dateipfad()) { LS.set("dateipfad", pf); dlg.close(); start(); return; } }
    dlg.close();
    await aendern((x) => { x.einstellungen.ruecklagenZiel = Number.isNaN(ziel) ? 0 : ziel; x.einstellungen.kalenderKonto = hk; x.einstellungen.anfangsbestand = abn; });
  });
  $("[data-export-json]", f).addEventListener("click", () => herunterladen(`realcash-sicherung-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(S.daten, null, 1), "application/json"));
  $("[data-excel]", f).addEventListener("click", async (e) => {
    const b = e.currentTarget; b.disabled = true; b.textContent = "Excel wird erstellt …";
    try { const blob = await excelErzeugen(); await teilenOderLaden(excelName(), blob); status("Excel erstellt"); }
    catch (err) { fehler(new Error("Excel-Export fehlgeschlagen: " + err.message)); }
    finally { b.disabled = false; b.textContent = "Excel herunterladen"; }
  });
  $("[data-excel-onedrive]", f)?.addEventListener("click", async (e) => {
    const b = e.currentTarget; b.disabled = true; b.textContent = "Wird gespeichert …";
    try { const name = await excelNachOneDrive(); b.textContent = "Gespeichert ✓"; status("Gespeichert: " + name); }
    catch (err) { b.textContent = "Excel in OneDrive speichern"; fehler(err instanceof NichtAngemeldet ? err : new Error("Speichern fehlgeschlagen: " + err.message)); }
    finally { b.disabled = false; }
  });
  $("[data-selbstauskunft]", f).addEventListener("click", async (e) => {
    const b = e.currentTarget;
    try {
      // falls das Handy noch eine alte index.html ohne das Modul hat: Modul nachladen
      if (typeof saDialog !== "function") { b.textContent = "Wird geladen …"; await skriptLaden("selbstauskunft.js?v=" + Date.now()); }
      saDialog();
    } catch (err) { b.textContent = "Selbstauskunft erstellen …"; fehler(new Error("Selbstauskunft: " + err.message)); }
  });
  $("[data-import]", f).addEventListener("click", () => $("#e-datei").click());
  $("#e-datei").addEventListener("change", async (e) => {
    const file = e.target.files[0]; if (!file) return;
    try {
      const neu = normalisieren(JSON.parse(await file.text()));
      if (!confirm(`${neu.posten.length} Posten importieren? Die aktuellen Daten werden ersetzt.`)) return;
      dlg.close();
      await aendern((x) => { Object.keys(x).forEach((k) => delete x[k]); Object.assign(x, neu); }, "Importiert");
    } catch (err) { fehler(new Error("Datei konnte nicht gelesen werden: " + err.message)); }
  });
  // lädt Daten UND App neu – holt dabei auch eine neue App-Version
  $("[data-neu-laden]", f)?.addEventListener("click", async () => {
    dlg.close();
    try { await (await navigator.serviceWorker?.getRegistration())?.update(); } catch {}
    location.reload();
  });
  $("[data-abmelden]", f)?.addEventListener("click", () => { if (confirm("Auf diesem Gerät abmelden?")) AUTH.abmelden(); });
  $("[data-demo-reset]", f)?.addEventListener("click", () => { LS.del("demo"); dlg.close(); start(); });
  dlg.showModal();
}
/* ---------- Excel-Export (Aufbau wie die ursprüngliche Excel) ---------- */
const XLSX_TYP = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
const excelName = () => `Real Cash ${new Date().toISOString().slice(0, 10)}.xlsx`;
function skriptLaden(src) {
  return new Promise((ok, nein) => {
    if (document.querySelector(`script[src="${src}"]`)) return ok();
    const s = document.createElement("script");
    s.src = src; s.onload = ok; s.onerror = () => nein(new Error("Bibliothek nicht erreichbar – Internetverbindung prüfen"));
    document.head.append(s);
  });
}
async function excelErzeugen(d = S.daten) {
  if (!window.JSZip) await skriptLaden("lib/jszip.min.js");
  const res = await fetch("vorlage/realcash-vorlage.xlsx?v=10");
  if (!res.ok) throw new Error("Vorlage nicht gefunden");
  const zip = await JSZip.loadAsync(await res.arrayBuffer());
  const x = (t) => String(t ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c])).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "");
  const zahlXml = (n) => String(Math.round((Number(n) || 0) * 100) / 100);
  const T = (r, s, t) => `<c r="${r}"${s ? ` s="${s}"` : ""} t="inlineStr"><is><t xml:space="preserve">${x(t)}</t></is></c>`;
  const N = (r, s, n) => `<c r="${r}"${s ? ` s="${s}"` : ""}><v>${zahlXml(n)}</v></c>`;
  const F = (r, s, f) => `<c r="${r}"${s ? ` s="${s}"` : ""}><f>${x(f)}</f></c>`;
  const TE = "Tabelle_Einzelaufstellung";
  const SUMME_UEBERTRAG = `SUMIFS(${TE}[Monatsbetrag],${TE}[Abgang/Zugang],"Abgang",${TE}[Zahl-/Zielkonto],${TE}[[#This Row],[Bezeichnung]])`;

  // Zeilen wie in der Excel: erst monatlich nach Zahltag, dann jährlich nach Datum
  const zeilen = [];
  for (const p of [...d.posten].sort((a, b) => sortKey(a) - sortKey(b))) {
    const jr = p.rhythmus === "jährlich", iv = intervall(p);
    let notiz = p.notiz || "";
    if (jr && iv > 1) notiz = [`Fällig alle ${iv} Jahre${p.bezugsjahr ? ` (nächstes Mal ${p.bezugsjahr})` : ""}, Betrag je Fälligkeit ${eur(p.betrag)} – hier als Jahresdurchschnitt`, notiz].filter(Boolean).join(" | ");
    const basis = { p, jr, notiz, betrag: jr ? p.betrag / iv : p.betrag };
    if (p.richtung === "Übertrag") {
      zeilen.push({ ...basis, typ: "Zugang (Übertrag)", bez: p.zielkonto, auto: p.betragAuto });
      zeilen.push({ ...basis, typ: "Abgang (Übertrag)", bez: p.zielkonto, auto: p.betragAuto });
    } else zeilen.push({ ...basis, typ: p.richtung, bez: p.bezeichnung });
  }
  let xml = "";
  zeilen.forEach((z, i) => {
    const r = i + 2, p = z.p, zu = z.typ !== "Abgang";
    const tag = String(p.tag || 1), datum = `${String(p.monat || 1).padStart(2, "0")}-${tag.padStart(2, "0")}`;
    const gehoert = p.verknuepft && vFind(p.verknuepft, d);
    xml += `<row r="${r}" spans="1:13">` +
      T(`A${r}`, 0, z.typ) + T(`B${r}`, 0, z.bez) + T(`C${r}`, 2, p.art || "") +
      (z.jr ? T(`D${r}`, 10, datum) : N(`D${r}`, 2, Number(tag))) +
      (z.auto ? F(`E${r}`, 14, SUMME_UEBERTRAG) : z.jr ? F(`E${r}`, 14, `${TE}[[#This Row],[Jahresbetrag]]/12`) : N(`E${r}`, 4, z.betrag)) +
      (z.jr ? N(`F${r}`, 4, z.betrag) : F(`F${r}`, 14, `${TE}[[#This Row],[Monatsbetrag]]*12`)) +
      T(`G${r}`, 2, zu ? "-" : p.fixVariabel) + T(`H${r}`, 2, zu ? "-" : p.kostenSparen) + T(`I${r}`, 2, zu ? "-" : z.jr ? "Jahr" : "Monat") +
      T(`J${r}`, 0, p.konto || "") + T(`K${r}`, 0, p.verursacher || "") + (z.notiz ? T(`L${r}`, 0, z.notiz) : "") +
      (gehoert ? T(`M${r}`, 0, gehoert.name) : "") +
      `</row>`;
  });
  const letzte = Math.max(2, zeilen.length + 1);
  if (!zeilen.length) xml = `<row r="2" spans="1:13"></row>`;

  const blatt = async (pfad, fn) => zip.file(pfad, fn(await zip.file(pfad).async("string")));
  await blatt("xl/worksheets/sheet2.xml", (s) => s
    .replace("</row></sheetData>", "</row>" + xml + "</sheetData>")
    .replace(/<dimension ref="[^"]*"\/>/, `<dimension ref="A1:M${letzte}"/>`)
    .replace(/<conditionalFormatting sqref="[^"]*">/g, `<conditionalFormatting sqref="H2:H${letzte}">`));
  await blatt("xl/tables/table2.xml", (s) => s.replace(/ref="A1:M\d+"/g, `ref="A1:M${letzte}"`));
  await blatt("xl/worksheets/sheet5.xml", (s) => s.replace("<sheetData/>", `<sheetData>${vermoegenBlatt(d, { T, N, F })}</sheetData>`));
  // Kontenkalender: Hauptkonto und Startbestand (abgeglichen oder automatisch berechnet)
  const konto = hauptkonto(d), start = kalender(konto, new Date().getFullYear(), d).start;
  await blatt("xl/worksheets/sheet3.xml", (s) => s
    .replace(/(<c r="A1"[^>]*><is><t[^>]*>)[^<]*(<\/t>)/, `$1${x(konto)}$2`)
    .replace(/(<c r="E3"[^>]*><f>[^<]*?)\+0(<\/f>)/, `$1+${zahlXml(start)}$2`));
  await blatt("xl/worksheets/sheet1.xml", (s) => s.replace(/(<c r="B11"[^>]*>)<v>[^<]*<\/v>/, `$1<v>${zahlXml(d.einstellungen.ruecklagenZiel || 0)}</v>`));
  return zip.generateAsync({ type: "blob", mimeType: XLSX_TYP, compression: "DEFLATE" });
}
async function teilenOderLaden(name, blob, typ = XLSX_TYP) {
  const datei = new File([blob], name, { type: typ });
  if (navigator.canShare?.({ files: [datei] }) && /iPhone|iPad|Android/i.test(navigator.userAgent)) {
    try { await navigator.share({ files: [datei], title: name }); return; }
    catch (e) { if (e.name === "AbortError") return; }
  }
  herunterladen(name, blob, typ);
}
// Speichert die Excel neben der Datendatei im OneDrive
async function excelNachOneDrive() {
  const blob = await excelErzeugen();
  const tok = await AUTH.token();
  if (!tok) throw new NichtAngemeldet();
  const ordner = dateipfad().split("/").slice(0, -1);
  const pfad = [...ordner, excelName()].map(encodeURIComponent).join("/");
  const res = await fetch(`https://graph.microsoft.com/v1.0/me/drive/root:/${pfad}:/content`, {
    method: "PUT", headers: { Authorization: "Bearer " + tok, "Content-Type": XLSX_TYP }, body: blob,
  });
  if (res.status === 401) { LS.del("token"); throw new NichtAngemeldet(); }
  if (!res.ok) throw new Error("OneDrive meldet " + res.status);
  return excelName();
}

function herunterladen(name, inhalt, typ) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL((inhalt instanceof Blob ? inhalt : new Blob([inhalt], { type: typ + ";charset=utf-8" })));
  a.download = name; document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}
function csv() {
  const k = ["Abgang/Zugang", "Bezeichnung", "Art", "Zahldatum", "Monatsbetrag", "Jahresbetrag", "fix/variabel", "Kosten/Sparen", "Monat/Jahr", "Zahl-/Zielkonto", "Verursacher", "Wiederholung", "Notiz"];
  const z = (n) => (Math.round(n * 100) / 100).toFixed(2).replace(".", ",");
  const q = (s) => `"${String(s ?? "").replace(/"/g, '""')}"`;
  const zeilen = [...S.daten.posten].sort((a, b) => sortKey(a) - sortKey(b)).map((p) => [
    p.richtung === "Übertrag" ? "Abgang (Übertrag)" : p.richtung, p.bezeichnung, p.art,
    p.rhythmus === "jährlich" ? `${String(p.monat).padStart(2, "0")}-${String(p.tag).padStart(2, "0")}` : p.tag,
    z(monatswert(p)), z(jahreswert(p)), p.fixVariabel, p.kostenSparen, p.rhythmus === "jährlich" ? "Jahr" : "Monat",
    p.richtung === "Übertrag" ? `${p.konto} → ${p.zielkonto}` : p.konto, p.verursacher, intervall(p) > 1 ? `alle ${intervall(p)} Jahre ab ${p.bezugsjahr}` : "", p.notiz,
  ].map(q).join(";"));
  return "﻿" + [k.map(q).join(";"), ...zeilen].join("\r\n");
}

/* ---------- Darstellung (pro Gerät, Standard: dunkel) ---------- */
function design() {
  const d = LS.get("design", "dunkel");
  const root = document.documentElement;
  if (d === "dunkel") root.setAttribute("data-theme", "dark");
  else if (d === "hell") root.setAttribute("data-theme", "light");
  else root.removeAttribute("data-theme");
  const dunkel = d === "dunkel" || (d === "automatisch" && matchMedia("(prefers-color-scheme: dark)").matches);
  $('meta[name="theme-color"]').setAttribute("content", dunkel ? "#111214" : "#f4f5f7");
}
design();
matchMedia("(prefers-color-scheme: dark)").addEventListener?.("change", design);

/* ---------- Start ---------- */
function zeigeLogin(text) {
  $("#btn-neu").hidden = true;
  $("#inhalt").innerHTML = `<div class="login">
    <h2>Anmelden</h2>
    <p>${esc(text || "Meldet euch mit eurem Microsoft-Konto an. Die Daten werden direkt aus eurem OneDrive geladen.")}</p>
    <button class="knopf primaer" id="btn-login">Mit Microsoft anmelden</button>
  </div>`;
  $("#btn-login").addEventListener("click", () => AUTH.anmelden());
}
function zeigeKeineDatei() {
  $("#btn-neu").hidden = true;
  $("#inhalt").innerHTML = `<div class="login">
    <h2>Noch keine Daten</h2>
    <p>Im OneDrive wurde unter „${esc(dateipfad())}“ keine Datei gefunden.</p>
    <button class="knopf primaer" id="btn-imp">Datei importieren …</button>
    <button class="knopf sekundaer" id="btn-leer">Mit leerer Liste beginnen</button>
    <button class="knopf sekundaer" id="btn-einst">Speicherort ändern</button>
    <input type="file" accept="application/json,.json" id="imp-datei" hidden>
  </div>`;
  $("#btn-imp").addEventListener("click", () => $("#imp-datei").click());
  $("#imp-datei").addEventListener("change", async (e) => {
    const file = e.target.files[0]; if (!file) return;
    try { await SPEICHER.schreiben(normalisieren(JSON.parse(await file.text())), false); status("Importiert"); render(); }
    catch (err) { fehler(err); }
  });
  $("#btn-leer").addEventListener("click", async () => {
    try { await SPEICHER.schreiben(normalisieren({ posten: [], listen: { konten: ["Girokonto"], verursacher: ["Gemeinschaft"] } }), false); render(); } catch (err) { fehler(err); }
  });
  $("#btn-einst").addEventListener("click", () => {
    const p = prompt("Speicherort im OneDrive (Ordner/Datei.json):", dateipfad());
    if (p) { LS.set("dateipfad", p.trim().replace(/^\/+/, "")); start(); }
  });
}

async function start() {
  status(DEMO ? "Demo-Modus · Beispieldaten" : "Laden …");
  try {
    if (!DEMO) await AUTH.rueckkehr();
    // zuerst den letzten Stand anzeigen, dann frisch laden
    const cache = !DEMO && LS.get("cache", null);
    if (cache && !S.daten && LS.get("token", null)) { S.daten = normalisieren(cache.daten); render(); }
    await SPEICHER.laden();
    render();
    status(DEMO ? "Demo-Modus · Beispieldaten" : "Aktuell");
    clearTimeout(status.t); status.t = setTimeout(() => { $("#status").textContent = standardStatus(); }, 1500);
  } catch (e) {
    if (e instanceof NichtAngemeldet) zeigeLogin();
    else if (e instanceof KeineDatei) zeigeKeineDatei();
    else if (S.daten) status("Offline – letzter Stand wird angezeigt", true);
    else { zeigeLogin("Fehler: " + (e.message || e)); }
  }
}

window.addEventListener("hashchange", () => {
  render(); window.scrollTo(0, 0);
  const main = $("#inhalt"), r = S.wischRichtung;
  S.wischRichtung = null;
  main.classList.remove("rein-links", "rein-rechts");
  if (r && !matchMedia("(prefers-reduced-motion: reduce)").matches) { void main.offsetWidth; main.classList.add("rein-" + r); }
});
/* ---------- Wischen zwischen den Menüs ----------
   Waagerecht über den Inhalt wischen: nach links = nächstes Menü, nach rechts = vorheriges.
   Nicht am Bildschirmrand (Zurück-Geste des Handys), nicht auf Diagrammen und Eingabefeldern. */
const TAB_REIHE = ["uebersicht", "posten", "kalender", "vermoegen"];
(function wischen() {
  const main = $("#inhalt");
  let x0 = 0, y0 = 0, t0 = 0, aktiv = false;
  main.addEventListener("touchstart", (e) => {
    aktiv = false;
    if (e.touches.length !== 1 || $("#dlg").open) return;
    const t = e.touches[0];
    if (t.clientX < 24 || t.clientX > innerWidth - 24) return;
    if (e.target.closest("input, select, textarea, #linie, .donut-wrap, .tabelle-scroll")) return;
    x0 = t.clientX; y0 = t.clientY; t0 = Date.now(); aktiv = true;
  }, { passive: true });
  main.addEventListener("touchend", (e) => {
    if (!aktiv) return;
    aktiv = false;
    const t = e.changedTouches[0], dx = t.clientX - x0, dy = t.clientY - y0;
    if (Math.abs(dx) < 70 || Math.abs(dx) < Math.abs(dy) * 2 || Date.now() - t0 > 700) return;
    const j = TAB_REIHE.indexOf(aktuellerTab()) + (dx < 0 ? 1 : -1);
    if (j < 0 || j >= TAB_REIHE.length) return;
    S.wischRichtung = dx < 0 ? "links" : "rechts";
    location.hash = "#" + TAB_REIHE[j];
  }, { passive: true });
  main.addEventListener("touchcancel", () => { aktiv = false; }, { passive: true });
})();

$("#btn-neu").addEventListener("click", () => S.daten && (aktuellerTab() === "vermoegen" ? vTypWaehlen() : formular(null)));
$("#btn-einstellungen").addEventListener("click", () => S.daten && einstellungen());
if (location.hash === "#auswertung") history.replaceState(null, "", "#uebersicht");
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible" && !DEMO && S.daten && !$("#dlg").open) SPEICHER.laden().then(render).catch(() => {}); });
if (!location.hash) history.replaceState(null, "", "#uebersicht");
if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("sw.js").catch(() => {});

/* ---------- Automatisch aktuell halten ----------
   Beim Zurückkehren in die App und alle 15 Minuten, solange sie offen ist:
   Daten frisch aus OneDrive holen, nach Mitternacht neu rechnen und nach
   einer neuen App-Version schauen. Nicht während ein Formular offen ist. */
let rechenTag = heute().getTime();
async function auffrischen(erzwingen = false) {
  if (document.hidden || $("#dlg").open || !S.daten) return;
  const neuerTag = heute().getTime() !== rechenTag;
  rechenTag = heute().getTime();
  try { (await navigator.serviceWorker?.getRegistration())?.update(); } catch {}
  if (DEMO) { if (neuerTag) render(); return; }
  if (!erzwingen && !neuerTag && Date.now() - (S.geladenUm || 0) < 5 * 60 * 1000) return;
  const vorher = JSON.stringify(S.daten);
  try {
    await SPEICHER.laden();
    if (!neuerTag && JSON.stringify(S.daten) === vorher) return; // nichts Neues: Ansicht (aufgeklappte Karten, Scrollstand) bleibt
    render(); status("Aktualisiert"); clearTimeout(status.t); status.t = setTimeout(() => { $("#status").textContent = standardStatus(); }, 1500); }
  catch (e) { if (e instanceof NichtAngemeldet) zeigeLogin(); else if (neuerTag) render(); }
}
document.addEventListener("visibilitychange", () => { if (!document.hidden) auffrischen(); });
addEventListener("focus", () => auffrischen());
setInterval(() => { if (Date.now() - (S.geladenUm || 0) > 15 * 60 * 1000 || heute().getTime() !== rechenTag) auffrischen(true); }, 60 * 1000);
// Neue App-Version übernommen → einmal neu laden (nicht beim allerersten Installieren)
if ("serviceWorker" in navigator && navigator.serviceWorker.controller) {
  let neuGeladen = false;
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (neuGeladen) return;
    const los = () => { if ($("#dlg").open) { setTimeout(los, 5000); return; } neuGeladen = true; location.reload(); };
    los();
  });
}
start();

// für Tests
window.__rc = { uebersicht, kalender, buchungen, normalisieren, S, vermoegenSumme, objektRechnung, kreditProjektion, bausparProjektion, empfehlungen };
