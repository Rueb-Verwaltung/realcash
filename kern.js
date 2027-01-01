/* Real Cash – Rechenkern.
   Reine Berechnungen ohne Oberfläche: Posten, Kontenkalender, Mindestbestand, Real Cash,
   Hinweise und Vermögen. Die Funktionen sind wörtlich aus Version 2.6 übernommen
   (automatischer Vergleich alt/neu); neu sind nur die Helfer am Ende.
   Wird als erstes Skript geladen. */
"use strict";

/* ---------- Gemeinsamer Zustand ---------- */
const S = { daten: null, etag: null };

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

/* ---------- Berechnungen (entsprechen der Excel-Logik) ---------- */
function intervall(p) { return p.rhythmus === "jährlich" ? Math.max(1, p.intervall || 1) : 1; }
// Enddatum (C242): p.ende = "JJJJ-MM-TT", optional – Zahlungen nach diesem Tag gibt es nicht mehr, z. B. nach einer Kündigung
const hatEnde = (p) => p.rhythmus !== "einmalig" && /^\d{4}-\d{2}-\d{2}$/.test(p.ende || "");
const beendet = (p, datum = heute()) => hatEnde(p) && isoDatum(datum) > p.ende;
// Letzte Zahlung bis zum Enddatum; null = es kommt keine mehr zustande
function letzteZahlung(p) {
  const [j, m] = p.ende.split("-").map(Number), jr = p.rhythmus === "jährlich";
  for (let n = 0; n <= (jr ? intervall(p) : 1); n++) {
    const jahr = jr ? j - n : j, monat = jr ? p.monat || 1 : m - n;
    if (jr && intervall(p) > 1 && p.bezugsjahr && (jahr - p.bezugsjahr) % intervall(p) !== 0) continue;
    const erster = new Date(jahr, monat - 1, 1);
    const t = new Date(erster.getFullYear(), erster.getMonth(), Math.min(p.tag || 1, tageImMonat(erster.getFullYear(), erster.getMonth() + 1)));
    if (isoDatum(t) <= p.ende) return t;
  }
  return null;
}
// Durchschnittlicher Monatsbetrag eines Postens (wie Spalte "Monatsbetrag"); beendete Posten zählen nicht mehr
function monatswert(p, d = S.daten, datum = heute()) {
  if (beendet(p, datum)) return 0;
  if (p.richtung === "Übertrag") return uebertragBetrag(p, d, datum);
  if (p.rhythmus === "einmalig") return 0;
  return p.rhythmus === "jährlich" ? p.betrag / 12 / intervall(p) : staffelBetrag(p, heute());
}
// Staffel (C74): p.staffel = [{ ab: "JJJJ-MM-TT", betrag }] – ab diesem Tag gilt der neue Betrag; davor p.betrag. Optional.
function staffelBetrag(p, datum) {
  if (!Array.isArray(p.staffel) || !p.staffel.length || p.rhythmus !== "monatlich" || p.richtung === "Übertrag") return p.betrag;
  const iso = `${datum.getFullYear()}-${String(datum.getMonth() + 1).padStart(2, "0")}-${String(datum.getDate()).padStart(2, "0")}`;
  let b = p.betrag;
  for (const s of [...p.staffel].sort((x, y) => String(x.ab).localeCompare(String(y.ab)))) if (s.ab <= iso && Number.isFinite(s.betrag)) b = s.betrag;
  return b;
}
// Einmalzahlung (C42): fester Tag im Format JJJJ-MM-TT
const einmalDatum = (p) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(p.datum || ""); return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null; };
const jahreswert = (p, d) => monatswert(p, d) * 12;
// Übertrag mit "automatisch": Summe aller Abgänge des Zielkontos (wie C24-Formel in Excel)
function uebertragBetrag(p, d = S.daten, datum = heute()) {
  if (!p.betragAuto) return p.betrag || 0;
  return d.posten.filter((q) => q.richtung === "Abgang" && q.konto === p.zielkonto).reduce((s, q) => s + monatswert(q, d, datum), 0);
}
// Betrag pro Zahlung (für Kalender)
function zahlbetrag(p, d = S.daten, datum = heute()) { return p.richtung === "Übertrag" && p.rhythmus !== "einmalig" ? uebertragBetrag(p, d, datum) : p.betrag; }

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
    const termine = [];
    if (p.rhythmus === "einmalig") {
      const t = einmalDatum(p);
      if (t && t.getFullYear() === jahr) termine.push(t);
    } else if (p.rhythmus === "jährlich") {
      const iv = intervall(p);
      if (iv > 1 && p.bezugsjahr && ((jahr - p.bezugsjahr) % iv + iv) % iv !== 0) continue;
      const m = p.monat || 1;
      termine.push(new Date(jahr, m - 1, Math.min(p.tag || 1, tageImMonat(jahr, m))));
    } else {
      for (let m = 1; m <= 12; m++) termine.push(new Date(jahr, m - 1, Math.min(p.tag || 1, tageImMonat(jahr, m))));
    }
    for (const t of termine) {
      if (beendet(p, t)) continue;
      const wert = zahlbetrag(p, d, t), w = p.staffel ? staffelBetrag(p, t) : wert;
      if (p.richtung === "Zugang") add(t, p, p.konto, w);
      else if (p.richtung === "Abgang") add(t, p, p.konto, -w);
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
// Einmalzahlungen (C42, ab 3.8): jede geplante, noch nicht vergangene einmalige Ausgabe zählt
// ab heute voll – auch ohne Termin („Termin offen“), weil das Geld jederzeit fällig werden kann.
// Einmalige Eingänge zählen erst an ihrem Datum als Plus (ohne Datum gar nicht); ein einmaliger
// Übertrag gilt beim Zielkonto als Eingang an seinem Datum.
const _ohneEinmalCache = new WeakMap();
function ohneEinmal(d) {
  if (!d.posten.some((p) => p.rhythmus === "einmalig")) return d;
  let o = _ohneEinmalCache.get(d);
  if (!o) {
    const posten = [];
    for (const p of d.posten) {
      if (p.rhythmus !== "einmalig" || p.richtung === "Zugang") posten.push(p);
      else if (p.richtung === "Übertrag" && p.zielkonto) posten.push({ ...p, richtung: "Zugang", konto: p.zielkonto });
    }
    o = { ...d, posten }; _ohneEinmalCache.set(d, o);
  }
  return o;
}
// Was ändert ein Posten am Plan? Stand am Zahltag und Marke heute, mit und ohne ihn.
function wirkung(p, d = S.daten) {
  const t = einmalDatum(p); if (!t || !p.konto) return null;
  const ohne = { ...d, posten: d.posten.filter((q) => q.id !== p.id) }, mit = { ...ohne, posten: [...ohne.posten, p] };
  const stand = (dd) => kalender(p.konto, t.getFullYear(), dd).tage.find((x) => x.datum.getTime() === t.getTime())?.saldo ?? 0;
  const marke = (dd) => mindestbestand(p.konto, "gesamt", dd)?.betrag ?? 0;
  return { datum: t, standOhne: stand(ohne), standMit: stand(mit), markeOhne: marke(ohne), markeMit: marke(mit) };
}
const einmalOffen = (p, datum) => { const t = einmalDatum(p); return !t || t >= datum; };
function einmalReserve(konto, d = S.daten, datum = heute()) {
  return d.posten.filter((p) => p.rhythmus === "einmalig" && p.konto === konto && (p.richtung === "Abgang" || p.richtung === "Übertrag") && einmalOffen(p, datum))
    .reduce((s, p) => s + Math.max(0, Number(p.betrag) || 0), 0);
}
function mindestbestand(konto, ansicht = "gesamt", d = S.daten, datum = heute()) {
  const h = datum, j = h.getFullYear();
  ansicht = ansichtNorm(ansicht);
  if (ansicht === "jahr") {
    const g = mindestbestand(konto, "gesamt", d, datum), m = mindestbestand(konto, "monat", d, datum);
    return g && m ? { betrag: Math.max(0, g.betrag - g.einmal - m.betrag), kritisch: g.kritisch } : null;
  }
  const einmal = ansicht === "gesamt" ? einmalReserve(konto, d, datum) : 0;
  d = ohneEinmal(d);
  const wert = (t) => (ansicht === "monat" ? t.monatRoh : t.saldoRoh);
  const k1 = kalender(konto, j, d), k2 = kalender(konto, j + 1, d);
  const ende1 = wert(k1.tage[k1.tage.length - 1]);
  const serie = [...k1.tage.map((t) => ({ datum: t.datum, roh: wert(t) })), ...k2.tage.map((t) => ({ datum: t.datum, roh: ende1 + wert(t) }))];
  const i = serie.findIndex((t) => t.datum.getTime() === h.getTime());
  if (i < 0) return null;
  let min = Infinity, kritisch = null;
  for (let n = i; n <= Math.min(i + 365, serie.length - 1); n++) if (serie[n].roh < min - 1e-9) { min = serie[n].roh; kritisch = serie[n].datum; }
  const basis = Math.max(0, serie[i].roh - min);
  return { betrag: basis + einmal, einmal, kritisch: basis > 0.005 ? kritisch : null };
}
const langDatum = (dt) => dt.toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit", year: "numeric" });

// Kontenkalender (ab Version 3.1 jahresübergreifend).
// kalenderRoh: Bewegungen eines Jahres, jede Reihe beginnt am 01.01. bei 0.
//   saldoRoh = alle Zahlungen, monatRoh = ohne jährliche Abgänge,
//   topfRoh  = Rücklage für Jahresausgaben: an jedem Monatsersten fließt der Monatsanteil
//              aller jährlichen Abgänge hinein, die Jahreszahlungen gehen daraus ab.
const PLAN_JAHRE = 5;           // so weit voraus darf weder Konto noch Rücklage ins Minus rutschen
const _rohCache = new WeakMap(), _startCache = new WeakMap();
function cacheFuer(map, d) { let c = map.get(d); if (!c) { c = new Map(); map.set(d, c); } return c; }

function kalenderRoh(konto, jahr, d = S.daten) {
  const c = cacheFuer(_rohCache, d), key = konto + "|" + jahr;
  if (c.has(key)) return c.get(key);
  const b = buchungen(jahr, d).filter((x) => x.konto === konto);
  // Monatsanteil der Rücklage; für beendete Posten nur bis zur letzten Zahlung (C242)
  const jahresPosten = d.posten.filter((p) => p.richtung === "Abgang" && p.rhythmus === "jährlich" && p.konto === konto)
    .map((p) => ({ anteil: p.betrag / intervall(p) / 12, bis: hatEnde(p) ? letzteZahlung(p) || new Date(0) : null }));
  const zufuehrungAm = (t) => jahresPosten.reduce((s, x) => s + (x.bis && x.bis < t ? 0 : x.anteil), 0);
  const zufuehrung = zufuehrungAm(new Date(Math.max(heute(), new Date(jahr, 0, 1))));
  const tage = [];
  let saldo = 0, min = 0, minTag = null, i = 0, monat = 0, monatMin = 0, topf = 0, topfMin = 0;
  for (let t = new Date(jahr, 0, 1); t.getFullYear() === jahr; t.setDate(t.getDate() + 1)) {
    const tag = { datum: new Date(t), rein: 0, raus: 0, posten: [] };
    while (i < b.length && b[i].datum.getTime() === t.getTime()) {
      const x = b[i++];
      if (x.betrag > 0) tag.rein += x.betrag; else tag.raus -= x.betrag;
      tag.posten.push(x);
    }
    saldo += tag.rein - tag.raus;
    tag.saldoRoh = saldo;
    monat += tag.posten.filter((x) => !istJahresZahlung(x)).reduce((s, x) => s + x.betrag, 0);
    tag.monatRoh = monat;
    tag.zufuehrung = tag.datum.getDate() === 1 ? zufuehrungAm(tag.datum) : 0;
    tag.jahresZahlung = tag.posten.filter(istJahresZahlung).reduce((s, x) => s - x.betrag, 0);
    topf += tag.zufuehrung - tag.jahresZahlung;
    tag.topfRoh = topf;
    if (monat < monatMin - 1e-9) monatMin = monat;
    if (saldo < min - 1e-9) { min = saldo; minTag = tag.datum; }
    if (topf < topfMin - 1e-9) topfMin = topf;
    tage.push(tag);
  }
  const r = { tage, min, minTag, monatMin, topfMin, ende: saldo, topfEnde: topf, zufuehrung };
  c.set(key, r);
  return r;
}

// Startwerte des laufenden Jahres: so bemessen, dass Kontostand und Rücklage in den
// nächsten PLAN_JAHRE Jahren nie unter 0 € fallen (die Reihen laufen über den 31.12. weiter).
function planStart(konto, d = S.daten) {
  const c = cacheFuer(_startCache, d), R = heute().getFullYear(), key = konto + "|" + R;
  if (c.has(key)) return c.get(key);
  let off = 0, min = 0, topfOff = 0, topfMin = 0;
  for (let j = R; j < R + PLAN_JAHRE; j++) {
    const r = kalenderRoh(konto, j, d);
    min = Math.min(min, off + r.min); off += r.ende;
    topfMin = Math.min(topfMin, topfOff + r.topfMin); topfOff += r.topfEnde;
  }
  const s = { R, saldo: Math.max(0, -min), topf: Math.max(0, -topfMin) };
  c.set(key, s);
  return s;
}
// Plan-Wert am 01.01. eines Jahres: Startwert des laufenden Jahres, fortgeschrieben bzw. zurückgerechnet
function startImJahr(konto, jahr, d, feld) {
  const p = planStart(konto, d), endeFeld = feld === "topf" ? "topfEnde" : "ende";
  let s = p[feld];
  if (jahr >= p.R) for (let j = p.R; j < jahr; j++) s += kalenderRoh(konto, j, d)[endeFeld];
  else for (let j = jahr; j < p.R; j++) s -= kalenderRoh(konto, j, d)[endeFeld];
  return s;
}

function kalender(konto, jahr, d = S.daten) {
  const r = kalenderRoh(konto, jahr, d);
  const sockel = Math.max(0, -r.min);               // nötig am 01.01., wenn nur dieses Jahr zählt
  const start = startImJahr(konto, jahr, d, "saldo"); // laut Plan am 01.01. (jahresübergreifend)
  const topfStart = startImJahr(konto, jahr, d, "topf");
  const monatStart = Math.max(0, -r.monatMin);
  let tief = Infinity, tiefTag = null;
  for (const t of r.tage) {
    t.saldo = t.saldoRoh + start;
    t.monat = monatStart + t.monatRoh;
    t.topf = topfStart + t.topfRoh;
    t.frei = t.saldo - t.topf;
    if (t.saldo < tief - 1e-9) { tief = t.saldo; tiefTag = t.datum; }
  }
  return { tage: r.tage, sockel, minTag: r.minTag, start, manuell: false, tief, tiefTag, ende: r.ende, zufuehrung: r.zufuehrung, topfStart, monatStart };
}

// Echter Kontostand (nur zum Vergleich, verändert den Plan nicht): {betrag, datum}
function istStand(konto, d = S.daten) {
  const x = d.einstellungen.istStand?.[konto];
  return x && typeof x.betrag === "number" && x.datum ? { ...x, tag: new Date(x.datum + "T00:00:00") } : null;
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
  const ist = istStand(konto, d);
  const istMarke = ist && mindestbestand(konto, "gesamt", d, ist.tag);
  if (ist && istMarke && ist.betrag < istMarke.betrag - 0.5) {
    add({ id: "ist-unter", stufe: "wichtig", titel: `Konto liegt ${eur0(istMarke.betrag - ist.betrag)} unter der Marke`,
      text: `Am ${datumText(ist.tag)} standen ${eur(ist.betrag)} auf ${kurzKonto(konto)}. Für die geplanten Zahlungen der folgenden zwölf Monate wären an diesem Tag ${eur0(istMarke.betrag)} nötig gewesen.`,
      schluessel: `${ist.datum}:${Math.round(ist.betrag)}`, aktionen: [["kalender", "", "Kalender ansehen"]] });
  }
  if (k.sockel > 0) {
    const tag = k.tage.find((t) => t.datum.getTime() === k.minTag?.getTime());
    const gross = (tag?.posten || []).filter((x) => x.betrag < 0).sort((a, b) => a.betrag - b.betrag).slice(0, 2).map((x) => x.p.bezeichnung);
    const ziel = d.einstellungen.ruecklagenZiel || 0;
    add({ id: "startbestand", stufe: ziel && ziel < k.sockel ? "wichtig" : "info",
      titel: `${eur0(k.sockel)} Startbestand am 01.01. einplanen`,
      text: `Damit ${kurzKonto(konto)} nie unter 0 € fällt. Der Tiefpunkt liegt am ${datumText(k.minTag)}${gross.length ? ` (u. a. ${gross.join(", ")})` : ""}.` +
        (ziel && ziel < k.sockel ? ` Euer Rücklagen-Ziel von ${eur0(ziel)} liegt ${eur0(k.sockel - ziel)} darunter.` : "") +
        (k.zufuehrung > 0.5 ? ` Für die Jahresausgaben dazu jeden Monat ${eur0(k.zufuehrung)} zurücklegen.` : ""),
      schluessel: Math.round(k.sockel), aktionen: [["kalender", "", "Kalender ansehen"]] });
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
  const mehr = d.posten.filter((p) => istAb(p) && p.rhythmus === "jährlich" && intervall(p) === 1 && monatswert(p, d) > 0 && hat(p, RE_MEHRJAHR));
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
  const abos = d.posten.filter((p) => istAb(p) && monatswert(p, d) > 0 && hat(p, RE_ABO));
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
    if (p.rhythmus !== "jährlich" && p.rhythmus !== "einmalig") p.rhythmus = "monatlich";
    for (const k of [p.konto, p.zielkonto]) if (k && !d.listen.konten.includes(k)) d.listen.konten.push(k);
    if (p.verursacher && !d.listen.verursacher.includes(p.verursacher)) d.listen.verursacher.push(p.verursacher);
  }
  // Datenformat 2 nur, wenn es Einmalzahlungen gibt; ältere Apps (Format 1) speichern dann nicht
  if (d.posten.some((p) => p.rhythmus === "einmalig")) d.schema = Math.max(Number(d.schema) || 1, 2);
  return d;
}

// Name und E-Mail des angemeldeten Kontos aus dem ID-Token lesen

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
const sortKey = (p) => (p.rhythmus === "einmalig" ? (einmalDatum(p) ? 1000 + einmalDatum(p).getTime() / 864e5 : 999) : p.rhythmus === "jährlich" ? 100 + (p.monat || 1) * 32 + (p.tag || 1) : p.tag || 1);

/* ---------- Vermögen ---------- */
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

/* ---------- Private Darlehen (C257, Ansicht in darlehen.js) ---------- */
// Alte Beträge aus Familie sind freier Text („5000 Euro“, „20.000,-“): die erste Zahl gilt; ohne Zahl null („unlesbar“), nie still 0
function betragLesen(b) {
  const n = zahl(typeof b === "number" ? b : String(b ?? "").replace(/−/g, "-"));
  if (Number.isFinite(n)) return n;
  const m = String(b).replace(/−/g, "-").replace(/\s/g, "").match(/-?\d[\d.]*(?:,\d+)?/), z = m ? zahl(m[0].replace(/\.$/, "")) : NaN;
  return Number.isFinite(z) ? z : null;
}
const zahlAus = (b) => betragLesen(b) ?? 0;
// Buchungen, die noch nur in der Familie-Datei stehen
function privatOffen(d = S.daten) {
  const da = new Set([...(d.darlehen || []).map((x) => x.id), ...(d.einstellungen?.darlehenAusFamilie || [])]);
  return (S.familieDarlehen?.liste || []).filter((x) => !da.has(x.id));
}
const privatListe = (d = S.daten) => [...(d.darlehen || []), ...privatOffen(d)];
// Ohne „nur“ alle offenen Buchungen, sonst nur diese eine. Eine einzelne Änderung kopiert nie fremde Buchungen mit:
// Offline würden die Kopien sonst Änderungen des anderen Geräts überschreiben und dort Gelöschtes zurückholen.
function privatUebernehmen(d, nur = null) {
  const neu = privatOffen(d).filter((x) => nur == null || x.id === nur);
  d.darlehen = [...(d.darlehen || []), ...neu.map((x) => ({ ...x }))];
  if (neu.length) d.einstellungen.darlehenAusFamilie = [...(d.einstellungen.darlehenAusFamilie || []), ...neu.map((x) => x.id)];
}
// Je Richtung und Person: Saldo und Buchungen, neueste zuerst
function privatSummen(d = S.daten) {
  const g = new Map();
  for (const x of privatListe(d)) {
    const richtung = x.richtung === "verliehen" ? "verliehen" : "geliehen", person = String(x.person || "").trim() || "?", k = richtung + "|" + person;
    if (!g.has(k)) g.set(k, { richtung, person, saldo: 0, buchungen: [] });
    const e = g.get(k); e.saldo += zahlAus(x.betrag); e.buchungen.push(x);
  }
  const gruppen = [...g.values()];
  for (const e of gruppen) { e.saldo = Math.round(e.saldo * 100) / 100; e.buchungen.sort((a, b) => String(b.datum || "").localeCompare(String(a.datum || ""))); }
  const summe = (r) => gruppen.filter((e) => e.richtung === r).reduce((s, e) => s + e.saldo, 0);
  // „luecke“: Text, wenn die Summe unvollständig ist. Nie still zu wenig Schulden zeigen.
  const unlesbar = privatListe(d).filter((x) => betragLesen(x.betrag) == null).length;
  const fehlt = !DEMO && !d.einstellungen?.darlehenVollstaendig && (!S.familieDarlehen || S.familieDarlehen.fehler);
  const luecke = fehlt ? "Die privaten Darlehen aus Familie sind gerade nicht lesbar." : unlesbar ? `Bei ${unlesbar} privaten ${unlesbar === 1 ? "Buchung" : "Buchungen"} ist der Betrag nicht lesbar.` : "";
  return { gruppen, schuld: summe("geliehen"), forderung: summe("verliehen"), luecke };
}

function vermoegenSumme(d = S.daten) {
  let immo = 0, bauspar = 0, depots = 0, schulden = 0, tilgung = 0, sparen = 0, fehlt = 0;
  for (const v of vListe(d)) {
    if (v.typ === "immobilie") { if (zahlOderNull(v.wert) == null) fehlt++; else immo += v.wert; }
    if (v.typ === "kredit") { const k = kreditProjektion(v, d); if (k.Rheute == null) fehlt++; else { schulden += k.Rheute; tilgung += k.tilgJetzt; } if (v.zins == null) fehlt++; }
    if (v.typ === "bauspar") { const b = bausparProjektion(v, d); if (b.Gheute == null) fehlt++; else bauspar += b.Gheute; sparen += b.rate; }
    if (v.typ === "depot") { const p = depotProjektion(v, d); if (p.Wheute == null) fehlt++; else depots += p.Wheute; sparen += p.rate; }
  }
  const { schuld: privatSchuld, forderung: privatForderung, luecke } = privatSummen(d);
  return { immo, bauspar, depots, schulden, privatSchuld, privatForderung, luecke, netto: immo + bauspar + depots + privatForderung - schulden - privatSchuld, aufbau: tilgung + sparen, tilgung, sparen, fehlt };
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

/* ---------- Neu in Version 3 (nur Lesen, keine geänderte Rechnung) ---------- */
const langDatumJ = (d) => d.toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit", year: "numeric" });
const isoDatum = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
// Zahl für ein Eingabefeld: "150.000" oder "1,85" (zahl() liest beides wieder ein)
const zahlFeld = (n) => (n == null || n === "" || !Number.isFinite(Number(n)) ? "" : Number(n).toLocaleString("de-DE", { maximumFractionDigits: 2 }));

// Herkunft eines Vermögenswerts: "beleg" (aus Auszug/Vertrag) oder "schaetzung" (gelb markiert).
// Ältere Daten kennen nur schaetzung: true – beides wird gelesen.
const herkunft = (v) => (v.quelle?.art === "schaetzung" || v.schaetzung ? "schaetzung" : v.quelle?.art === "beleg" ? "beleg" : null);

// Pegel eines Kontos an einem Tag: Plan-Stand gegen die Marke (Mindestbestand)
function pegel(konto, datum = heute(), d = S.daten) {
  const ges = mindestbestand(konto, "gesamt", d, datum);
  const mon = mindestbestand(konto, "monat", d, datum);
  const k = kalender(konto, datum.getFullYear(), d);
  const tag = k.tage.find((t) => t.datum.getTime() === datum.getTime());
  if (!ges || !tag) return null;
  return {
    marke: ges.betrag, minimum: mon ? mon.betrag : 0, stand: tag.saldo, abstand: tag.saldo - ges.betrag,
    kritisch: ges.kritisch, einmal: ges.einmal || 0, tag, zufuehrung: k.zufuehrung, ruecklage: tag.topf,
  };
}

// Zahlungen in einem Zeitraum (ohne Überträge), auch über den Jahreswechsel
function zahlungenZwischen(von, bis, d = S.daten) {
  const alle = [];
  for (let j = von.getFullYear(); j <= bis.getFullYear(); j++) alle.push(...buchungen(j, d));
  return alle.filter((b) => b.datum >= von && b.datum <= bis && b.p.richtung !== "Übertrag" && Math.abs(b.betrag) >= 0.01);
}
const zahl0 = (n) => new Intl.NumberFormat("de-DE", { maximumFractionDigits: 0 }).format(Math.round(Math.abs(n)));

