/* Real Cash – Selbstauskunft
   Persönliche Angaben liegen nur in der Datendatei (d.selbstauskunft) im eigenen OneDrive.
   Einnahmen, Ausgaben, Vermögen und Verbindlichkeiten werden aus Posten und Vermögen berechnet.
   Die Auskunft wird im Gerät als druckfertige HTML-Seite erzeugt (Drucken / als PDF sichern). */

const SA_PERSON = [
  ["anrede", "Anrede", "auswahl", ["", "Herr", "Frau"]],
  ["vorname", "Vorname"], ["nachname", "Nachname"], ["geburtsname", "Geburtsname"],
  ["geburtsdatum", "Geburtsdatum", "date"], ["geburtsort", "Geburtsort"],
  ["staatsangehoerigkeit", "Staatsangehörigkeit"],
  ["familienstand", "Familienstand", "auswahl", ["", "verheiratet", "ledig", "geschieden", "getrennt lebend", "verwitwet", "Lebenspartnerschaft"]],
  ["beschaeftigung", "Art der Beschäftigung", "auswahl", ["", "Angestellte/r", "Beamtin/Beamter", "Arbeiter/in", "Selbstständig", "Freiberuflich", "Rentner/in", "Hausfrau/-mann", "ohne Beschäftigung"]],
  ["beruf", "Beruf"], ["arbeitgeber", "Arbeitgeber"], ["beschaeftigtSeit", "Beschäftigt seit", "date"],
  ["befristet", "Befristet / Probezeit", "auswahl", ["nein", "befristet", "Probezeit"]],
  ["gehaelter", "Gehälter pro Jahr", "zahl"],
  ["telefon", "Telefon"], ["email", "E-Mail"],
];
const SA_ZAHL = (v) => (v == null || v === "" ? "" : String(v).replace(".", ","));

function saDaten(d = S.daten) {
  const sa = structuredClone(d.selbstauskunft || {});
  sa.personen ||= [];
  while (sa.personen.length < 2) sa.personen.push({});
  sa.adresse ||= {};
  sa.kinder ||= [];
  sa.guthaben ||= [];
  sa.sonstVermoegen ||= [];
  sa.sonstSchulden ||= [];
  return sa;
}
const saName = (p) => [p.vorname, p.nachname].filter(Boolean).join(" ");

/* ---------- Berechnung aus den App-Daten ---------- */
const RE_SA_GEHALT = /gehalt|lohn|bezüge|rente\b|pension/i;
const RE_SA_KINDERGELD = /familienkasse|kindergeld/i;
const RE_SA_UNTERHALT = /unterhalt/i;
const RE_SA_VERS = /versicherung|haftpflicht|rechtsschutz|krankenvers|lebensvers|berufsunfähig|risikoleben|kfz-vers/i;
const RE_SA_MIETE = /\bmiete\b|kaltmiete|warmmiete/i;

function saRechnung(d = S.daten) {
  const sa = saDaten(d);
  const mw = (p) => monatswert(p, d);
  const zug = d.posten.filter((p) => p.richtung === "Zugang" && mw(p) > 0.005);
  const ab = d.posten.filter((p) => p.richtung === "Abgang" && mw(p) > 0.005);
  const vl = vListe(d), vById = Object.fromEntries(vl.map((v) => [v.id, v]));
  const imm = vl.filter((v) => v.typ === "immobilie");
  const immIds = new Set(imm.map((v) => v.id));
  const objektVon = (p) => (p.verknuepft && immIds.has(p.verknuepft) ? p.verknuepft : null);

  // Einnahmen
  const verbucht = new Set();
  const personen = sa.personen.map((pers) => {
    const posten = zug.filter((p) => pers.zuordnung && p.verursacher === pers.zuordnung && RE_SA_GEHALT.test(p.bezeichnung));
    posten.forEach((p) => verbucht.add(p));
    return { pers, netto: posten.reduce((s, p) => s + mw(p), 0), posten };
  });
  const kindergeld = zug.filter((p) => !verbucht.has(p) && RE_SA_KINDERGELD.test(p.bezeichnung));
  kindergeld.forEach((p) => verbucht.add(p));
  const mieten = zug.filter((p) => !verbucht.has(p) && (objektVon(p) || RE_SA_MIETE.test(p.bezeichnung)));
  mieten.forEach((p) => verbucht.add(p));
  const weitereEin = zug.filter((p) => !verbucht.has(p));

  // Ausgaben
  const kat = { kredite: [], bauspar: [], sparen: [], versicherung: [], unterhalt: [], wohnkosten: [], leben: [] };
  for (const p of ab) {
    const v = p.verknuepft ? vById[p.verknuepft] : null;
    if (v?.typ === "kredit") kat.kredite.push(p);
    else if (v?.typ === "bauspar") kat.bauspar.push(p);
    else if (v?.typ === "depot" || (!v && p.kostenSparen === "Sparen" && !RE_SA_VERS.test(p.bezeichnung))) kat.sparen.push(p);
    else if (RE_SA_UNTERHALT.test(p.bezeichnung)) kat.unterhalt.push(p);
    else if (RE_SA_VERS.test(p.bezeichnung)) kat.versicherung.push(p);
    else if (v?.typ === "immobilie") kat.wohnkosten.push(p);
    else kat.leben.push(p);
  }
  const summe = (l) => l.reduce((s, p) => s + mw(p), 0);

  // Vermögen und Verbindlichkeiten
  const immo = imm.map((v) => {
    const o = objektRechnung(v, d);
    const kredite = vl.filter((k) => k.typ === "kredit" && k.objekt === v.id).map((k) => ({ v: k, k: kreditProjektion(k, d) }));
    const miete = mieten.filter((p) => objektVon(p) === v.id).reduce((s, p) => s + mw(p), 0);
    return { v, o, kredite, miete };
  });
  const bauspar = vl.filter((v) => v.typ === "bauspar").map((v) => ({ v, b: bausparProjektion(v, d) }));
  const depots = vl.filter((v) => v.typ === "depot").map((v) => ({ v, p: depotProjektion(v, d) }));
  const kredOhne = vl.filter((v) => v.typ === "kredit" && !immIds.has(v.objekt)).map((v) => ({ v, k: kreditProjektion(v, d) }));
  const n = (x) => Number(x) || 0;
  const privat = privatSummen(d);   // C257: private Darlehen gehören in die Auskunft
  const aktiva = {
    immobilien: immo.reduce((s, x) => s + n(x.v.wert), 0),
    bauspar: bauspar.reduce((s, x) => s + n(x.b.Gheute), 0),
    depots: depots.reduce((s, x) => s + n(x.p.Wheute), 0),
    guthaben: sa.guthaben.reduce((s, x) => s + n(x.betrag), 0),
    privat: privat.forderung,
    sonst: sa.sonstVermoegen.reduce((s, x) => s + n(x.betrag), 0),
  };
  const passiva = {
    immo: immo.reduce((s, x) => s + x.kredite.reduce((t, k) => t + n(k.k.Rheute ?? k.v.restschuld), 0), 0),
    raten: kredOhne.reduce((s, x) => s + n(x.k.Rheute ?? x.v.restschuld), 0),
    privat: privat.schuld,
    sonst: sa.sonstSchulden.reduce((s, x) => s + n(x.betrag), 0),
  };
  const sum = (o) => Object.values(o).reduce((s, x) => s + x, 0);
  const einnahmen = personen.reduce((s, x) => s + x.netto, 0) + summe(kindergeld) + summe(mieten) + summe(weitereEin);
  const ausgaben = summe(ab);
  const fehlt = [];
  sa.personen.forEach((p, i) => { if (!p.vorname || !p.nachname) fehlt.push(`Name Person ${i + 1}`); if (!p.zuordnung) fehlt.push(`Einkommens-Zuordnung Person ${i + 1}`); });
  if (!sa.adresse.strasse) fehlt.push("Anschrift");
  if (!sa.guthaben.length) fehlt.push("Bank- und Sparguthaben");
  immo.forEach((x) => { if (x.v.wert == null) fehlt.push(`Wert ${x.v.name}`); });
  depots.forEach((x) => { if (x.p.Wheute == null) fehlt.push(`Wert ${x.v.name}`); });
  if (privat.luecke) fehlt.push(privat.luecke.replace(/\.$/, ""));
  // Früher stand ein Privatdarlehen hier von Hand; jetzt zählt es schon über Finanzen › Darlehen
  const doppelt = (l, gruppen) => l.filter((x) => gruppen.length && (/privat|darlehen/i.test(x.text || "") || gruppen.some((g) => String(x.text || "").toLowerCase().includes(g.person.toLowerCase()))));
  for (const x of [...doppelt(sa.sonstSchulden, privat.gruppen.filter((g) => g.richtung === "geliehen")), ...doppelt(sa.sonstVermoegen, privat.gruppen.filter((g) => g.richtung === "verliehen"))])
    fehlt.push(`„${x.text}“ unter Weitere prüfen: Private Darlehen sind schon enthalten, sonst zählt es doppelt`);
  const tilgung = [...immo.flatMap((x) => x.kredite), ...kredOhne].reduce((s, x) => s + (x.k.tilgJetzt || 0), 0);
  return { sa, personen, tilgung, kindergeld, mieten, weitereEin, kat, summe, immo, bauspar, depots, kredOhne, privat, aktiva, passiva,
    aktivaSumme: sum(aktiva), passivaSumme: sum(passiva), einnahmen, ausgaben, fehlt };
}

/* ---------- Formular für die persönlichen Angaben ---------- */
function saFormular() {
  const d = S.daten, sa = saDaten(d), dlg = $("#dlg");
  const feld = (pre, [k, label, typ, opts], wert) => {
    const id = `sa-${pre}-${k}`;
    if (typ === "auswahl") return `<div class="feld"><label for="${id}">${label}</label><select id="${id}" name="${pre}.${k}">${opts.map((o) => `<option ${o === (wert ?? "") ? "selected" : ""}>${esc(o)}</option>`).join("")}</select></div>`;
    return `<div class="feld"><label for="${id}">${label}</label><input id="${id}" name="${pre}.${k}" ${typ === "date" ? 'type="date"' : typ === "zahl" ? 'inputmode="decimal"' : ""} value="${esc(typ === "zahl" ? SA_ZAHL(wert) : wert ?? "")}"></div>`;
  };
  const liste = (name, eintraege, kopf, ph) => `
    <div class="feldgruppe sa-liste" data-liste="${name}">
      ${[...eintraege, {}].map((e, i) => `<div class="feld sa-zeile"><input name="${name}.${i}.text" placeholder="${esc(ph)}" value="${esc(e.text ?? "")}" aria-label="${esc(kopf)}"><input name="${name}.${i}.betrag" inputmode="decimal" placeholder="0 €" value="${esc(SA_ZAHL(e.betrag))}" aria-label="Betrag"></div>`).join("")}
    </div>`;
  const zuordnung = (i, wert) => `<div class="feld"><label for="sa-p${i}-z">Einkommen aus Posten von</label><select id="sa-p${i}-z" name="p${i}.zuordnung"><option value="">wählen</option>${d.listen.verursacher.filter((v) => v !== "Gemeinschaft").map((v) => `<option ${v === wert ? "selected" : ""}>${esc(v)}</option>`).join("")}</select></div>`;
  blattOeffnen(blattHtml("Persönliche Angaben", `
      <p class="vorschau" style="margin-top:0">Einnahmen, Ausgaben, Immobilien, Kredite, Bausparverträge und Depots kommen automatisch aus der App. Hier ergänzt ihr nur, was die App nicht kennt. Gespeichert wird ausschließlich in eurer OneDrive-Datei.</p>
      ${sa.personen.map((p, i) => `
      <div class="gruppen-titel">Antragsteller ${i + 1}${saName(p) ? ` · ${esc(saName(p))}` : ""}</div>
      <div class="feldgruppe">${SA_PERSON.map((f) => feld(`p${i}`, f, p[f[0]])).join("")}${zuordnung(i, p.zuordnung)}</div>`).join("")}
      <div class="gruppen-titel">Gemeinsame Anschrift</div>
      <div class="feldgruppe">
        ${feld("a", ["strasse", "Straße, Nr."], sa.adresse.strasse)}${feld("a", ["plz", "PLZ"], sa.adresse.plz)}${feld("a", ["ort", "Ort"], sa.adresse.ort)}
        ${feld("a", ["seit", "Dort wohnhaft seit", "date"], sa.adresse.seit)}
        ${feld("a", ["wohnsituation", "Wohnsituation", "auswahl", ["", "im eigenen Haus / eigener Wohnung", "zur Miete", "bei den Eltern"]], sa.adresse.wohnsituation)}
      </div>
      <div class="gruppen-titel">Kinder im Haushalt</div>
      <div class="feldgruppe sa-liste" data-liste="kinder">
        ${[...sa.kinder, {}].map((k, i) => `<div class="feld sa-zeile"><input name="kinder.${i}.name" placeholder="Vorname" value="${esc(k.name ?? "")}" aria-label="Name Kind"><input name="kinder.${i}.geburtsdatum" type="date" value="${esc(k.geburtsdatum ?? "")}" aria-label="Geburtsdatum"></div>`).join("")}
      </div>
      <div class="gruppen-titel">Bank- und Sparguthaben</div>
      ${liste("guthaben", sa.guthaben, "Konto", "z. B. ING Girokonto")}
      ${feld("s", ["guthabenStand", "Stand vom", "date"], sa.guthabenStand)}
      <div class="gruppen-titel">Weiteres Vermögen</div>
      ${liste("sonstVermoegen", sa.sonstVermoegen, "Vermögenswert", "z. B. Auto, Rückkaufswert LV")}
      <div class="gruppen-titel">Weitere Verbindlichkeiten</div>
      ${liste("sonstSchulden", sa.sonstSchulden, "Verbindlichkeit", "z. B. Leasing")}
      <p class="vorschau">Leere Zeilen werden ignoriert. Nach dem Sichern erscheint jeweils eine neue leere Zeile.</p>
      <div class="gruppen-titel">Unterschrift</div>
      <div class="feldgruppe">${feld("s", ["ort", "Ort für Ort, Datum"], sa.ort ?? sa.adresse.ort)}</div>
    `, LEISTE_SICHERN, "saform"));
  const f = $("#saform");
  f.addEventListener("submit", async (e) => {
    e.preventDefault();
    const falsch = [...f.elements].find((x) => x.inputMode === "decimal" && x.value.trim() && Number.isNaN(zahl(x.value)));   // sonst ginge die Eingabe still verloren
    if (falsch) { falsch.focus(); status(`${falsch.labels?.[0]?.textContent.trim() || "Betrag"}: Zahl ungültig`, true); return; }
    const neu = saDaten(d);
    const fd = new FormData(f);
    const zahlOder = (s) => { const x = zahl(s); return String(s || "").trim() && !Number.isNaN(x) ? x : null; };
    neu.personen = [0, 1].map((i) => {
      const p = { ...neu.personen[i] };
      for (const [k, , typ] of SA_PERSON) { const w = String(fd.get(`p${i}.${k}`) ?? "").trim(); p[k] = typ === "zahl" ? zahlOder(w) : w; }
      p.zuordnung = String(fd.get(`p${i}.zuordnung`) || "");
      return p;
    });
    for (const k of ["strasse", "plz", "ort", "seit", "wohnsituation"]) neu.adresse[k] = String(fd.get(`a.${k}`) ?? "").trim();
    neu.guthabenStand = String(fd.get("s.guthabenStand") || "");
    neu.ort = String(fd.get("s.ort") || "").trim();
    const zeilen = (name) => {
      const out = [];
      for (let i = 0; fd.has(`${name}.${i}.text`); i++) {
        const text = String(fd.get(`${name}.${i}.text`)).trim(), betrag = zahlOder(fd.get(`${name}.${i}.betrag`));
        if (text || betrag != null) out.push({ text, betrag });
      }
      return out;
    };
    neu.guthaben = zeilen("guthaben"); neu.sonstVermoegen = zeilen("sonstVermoegen"); neu.sonstSchulden = zeilen("sonstSchulden");
    neu.kinder = [];
    for (let i = 0; fd.has(`kinder.${i}.name`); i++) {
      const name = String(fd.get(`kinder.${i}.name`)).trim(), gd = String(fd.get(`kinder.${i}.geburtsdatum`) || "");
      if (name || gd) neu.kinder.push({ name, geburtsdatum: gd });
    }
    dlg.close();
    await aendern((x) => { x.selbstauskunft = neu; });
    saDialog();
  });
}

/* ---------- Übersicht & Erzeugen ---------- */
function saDialog() {
  const r = saRechnung(), dlg = $("#dlg");
  blattOeffnen(blattHtml("Selbstauskunft", `
      <section class="karte">
        <span class="pegel-label">Vermögen netto laut App</span>
        <div class="pegel-wert num">${eur0(r.aktivaSumme - r.passivaSumme)}</div>
        <p class="hinweis num">Einnahmen ${eur0(r.einnahmen)} · Ausgaben ${eur0(r.ausgaben)} im Monat</p>
      </section>
      ${r.fehlt.length ? `<p class="vorschau"><b>Noch offen:</b> ${r.fehlt.map(esc).join(" · ")}</p>` : `<p class="vorschau">Alle Angaben vorhanden.</p>`}
      <div class="hw-aktionen" style="margin:12px 0 0"><button type="button" class="knopf-klein" data-sa-bearbeiten>Persönliche Angaben</button><button type="button" class="knopf-klein" data-sa-teilen>Als Datei teilen</button></div>
      <p class="vorschau">Stichtag heute. Restschulden und Guthaben werden ab eurem letzten Stand mit Rate und Zins fortgeschrieben. Vor der Abgabe bitte mit aktuellen Auszügen abgleichen.</p>
      <iframe class="sa-vorschau" title="Vorschau Selbstauskunft"></iframe>
`, `<button type="button" class="knopf" data-zu>Schließen</button><button type="button" class="knopf primaer" data-sa-drucken>Drucken / PDF</button>`, "saansicht"));
  const html = saHtml(r);
  $(".sa-vorschau", dlg).srcdoc = html;
  $("[data-sa-bearbeiten]", dlg).addEventListener("click", () => saFormular());
  $("[data-sa-drucken]", dlg).addEventListener("click", () => {
    const fr = $(".sa-vorschau", dlg);
    try { fr.contentWindow.focus(); fr.contentWindow.print(); }
    catch { const w = window.open("", "_blank"); w.document.write(html); w.document.close(); w.print(); }
  });
  $("[data-sa-teilen]", dlg).addEventListener("click", () => teilenOderLaden(`Selbstauskunft ${isoHeute()}.html`, new Blob([html], { type: "text/html" }), "text/html"));
}

/* ---------- Die Auskunft als druckfertige Seite ---------- */
function saHtml(r) {
  const { sa } = r;
  const dt = (s) => (s ? new Date(s + "T00:00").toLocaleDateString("de-DE") : "");
  const mj = (s) => (s ? new Date(s + "T00:00").toLocaleDateString("de-DE", { month: "2-digit", year: "numeric" }) : "");
  const e2 = (n) => (n == null || Number.isNaN(n) ? "–" : eur(n));
  const prz = (z) => (z == null || z === "" ? "–" : `${String(z).replace(".", ",")} %`);
  const P = sa.personen;
  const zeile = (label, a, b) => `<tr><th>${label}</th><td>${a ?? ""}</td><td>${b ?? ""}</td></tr>`;
  const pz = (k, fn = (x) => esc(x ?? "")) => zeile(SA_PERSON.find((f) => f[0] === k)[1], fn(P[0][k]), fn(P[1][k]));
  const posten = (l) => l.map((p) => `${esc(p.bezeichnung)} (${eur(monatswert(p))})`).join(", ");
  const geld = (label, wert, hinweis = "") => `<tr><th>${label}</th><td class="b">${eur(wert)}</td><td class="h">${hinweis}</td></tr>`;
  const kopf = `${esc(saName(P[0]) || "Antragsteller 1")}${saName(P[1]) ? ` und ${esc(saName(P[1]))}` : ""}`;
  const k = r.kat, S_ = r.summe;
  const datum = new Date().toLocaleDateString("de-DE");
  const unterschrift = P.filter((p) => saName(p) || P.indexOf(p) === 0).map((p) => `<div class="u"><div class="linie"></div>${esc(sa.ort || sa.adresse.ort || "Ort")}, ${datum} · ${esc(saName(p) || "Unterschrift")}</div>`).join("");
  return `<!doctype html><html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Selbstauskunft ${esc(kopf)}</title>
<style>
  @page { size: A4; margin: 16mm 14mm; }
  * { box-sizing: border-box; }
  body { font: 10.5pt/1.4 -apple-system, "Segoe UI", Roboto, Arial, sans-serif; color: #111; margin: 0; padding: 16px; background: #fff; }
  h1 { font-size: 18pt; margin: 0 0 2px; } .sub { color: #555; margin: 0 0 14px; }
  h2 { font-size: 11.5pt; margin: 18px 0 6px; padding: 4px 8px; background: #eef1f5; border-left: 3px solid #2c5282; break-after: avoid; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 4px; break-inside: auto; }
  tr { break-inside: avoid; }
  th, td { text-align: left; padding: 3px 6px; border-bottom: 1px solid #e3e6ea; vertical-align: top; }
  th { font-weight: 500; color: #333; width: 34%; }
  td.b, td.r, th.r { text-align: right; white-space: nowrap; font-variant-numeric: tabular-nums; }
  td.h { color: #666; font-size: 9pt; }
  .sz { background: #fff3c4; } .sz-l { display: inline-block; width: 10px; height: 10px; background: #fff3c4; border: 1px solid #e0c060; vertical-align: -1px; margin-right: 4px; }
  @media print { .sz, .sz-l { -webkit-print-color-adjust: exact; print-color-adjust: exact; } }
  table.liste th { width: auto; background: #f7f8fa; font-weight: 600; font-size: 9pt; }
  tr.summe td, tr.summe th { font-weight: 700; border-top: 1.5px solid #111; border-bottom: none; }
  .kasten { display: flex; gap: 8px; margin: 10px 0 4px; }
  .kasten div { flex: 1; border: 1px solid #d5dae1; border-radius: 6px; padding: 6px 8px; }
  .kasten span { display: block; font-size: 8.5pt; color: #555; } .kasten b { font-size: 12.5pt; font-variant-numeric: tabular-nums; }
  .erkl { font-size: 9pt; color: #333; }
  .unterschriften { display: flex; gap: 24px; margin-top: 34px; break-inside: avoid; }
  .u { flex: 1; font-size: 9pt; color: #444; } .linie { border-bottom: 1px solid #111; height: 34px; margin-bottom: 4px; }
  .fuss { margin-top: 16px; font-size: 8pt; color: #777; }
  td, th { overflow-wrap: anywhere; }
  @media screen and (max-width: 640px) { body { padding: 10px; font-size: 9.5pt; } .kasten { flex-wrap: wrap; } .kasten div { min-width: 45%; } th { width: auto; } }
</style></head><body>
<h1>Selbstauskunft</h1>
<p class="sub">${kopf} · Stand ${datum}</p>
<div class="kasten">
  <div><span>Nettoeinkommen Haushalt / Monat</span><b>${eur0(r.einnahmen)}</b></div>
  <div><span>Ausgaben / Monat</span><b>${eur0(r.ausgaben)}</b></div>
  <div><span>Vermögen</span><b>${eur0(r.aktivaSumme)}</b></div>
  <div><span>Verbindlichkeiten</span><b>${eur0(r.passivaSumme)}</b></div>
</div>

<h2>1. Persönliche Angaben</h2>
<table>
  <tr><th></th><td><b>Antragsteller 1</b></td><td><b>Antragsteller 2</b></td></tr>
  ${pz("anrede")}${pz("vorname")}${pz("nachname")}${pz("geburtsname")}${pz("geburtsdatum", dt)}${pz("geburtsort")}${pz("staatsangehoerigkeit")}${pz("familienstand")}
  ${zeile("Anschrift", `${esc(sa.adresse.strasse || "")}, ${esc(sa.adresse.plz || "")} ${esc(sa.adresse.ort || "")}`, "gemeinsam")}
  ${zeile("Dort wohnhaft seit", mj(sa.adresse.seit), "")}
  ${zeile("Wohnsituation", esc(sa.adresse.wohnsituation || ""), "")}
  ${pz("telefon")}${pz("email")}
  ${zeile("Kinder im Haushalt", sa.kinder.length ? sa.kinder.map((c) => `${esc(c.name)}${c.geburtsdatum ? ` (geb. ${dt(c.geburtsdatum)})` : ""}`).join(", ") : "keine", "")}
</table>

<h2>2. Beschäftigung und Einkommen</h2>
<table>
  <tr><th></th><td><b>Antragsteller 1</b></td><td><b>Antragsteller 2</b></td></tr>
  ${pz("beschaeftigung")}${pz("beruf")}${pz("arbeitgeber")}${pz("beschaeftigtSeit", mj)}${pz("befristet")}${pz("gehaelter", (x) => (x ? String(x).replace(".", ",") : ""))}
  ${zeile("Nettoeinkommen / Monat", `<b>${eur(r.personen[0].netto)}</b>`, `<b>${eur(r.personen[1].netto)}</b>`)}
</table>

<h2>3. Monatliche Einnahmen und Ausgaben</h2>
<table>
  <tr><th colspan="3"><b>Einnahmen</b></th></tr>
  ${r.personen.map((x, i) => geld(`Nettoeinkommen ${esc(saName(x.pers) || `Antragsteller ${i + 1}`)}`, x.netto)).join("")}
  ${geld("Kindergeld", S_(r.kindergeld))}
  ${geld("Mieteinnahmen (kalt, laut Plan)", S_(r.mieten), r.immo.filter((x) => x.miete > 0).map((x) => `${esc(x.v.name)}: ${eur0(x.miete)}`).join(" · "))}
  ${r.weitereEin.length ? geld("Weitere Einnahmen", S_(r.weitereEin), posten(r.weitereEin)) : ""}
  <tr class="summe"><th>Summe Einnahmen</th><td class="b">${eur(r.einnahmen)}</td><td></td></tr>
  <tr><th colspan="3" style="padding-top:10px"><b>Ausgaben</b></th></tr>
  ${geld("Kreditraten", S_(k.kredite))}
  ${geld("Bausparraten", S_(k.bauspar))}
  ${geld("Sparraten (Depots u. a.)", S_(k.sparen))}
  ${geld("Versicherungen", S_(k.versicherung))}
  ${k.unterhalt.length ? geld("Unterhaltsverpflichtungen", S_(k.unterhalt), posten(k.unterhalt)) : ""}
  ${geld("Kosten der Immobilien (Nebenkosten, Grundsteuer)", S_(k.wohnkosten))}
  ${geld("Lebenshaltung und sonstige Ausgaben", S_(k.leben), "Jahresbeträge anteilig auf den Monat umgelegt")}
  <tr class="summe"><th>Summe Ausgaben</th><td class="b">${eur(r.ausgaben)}</td><td></td></tr>
  <tr class="summe"><th>Überschuss / Monat</th><td class="b">${eur(r.einnahmen - r.ausgaben)}</td><td class="h">In den Ausgaben stecken bereits ${eur0(r.tilgung)} Tilgung und ${eur0(S_(k.bauspar) + S_(k.sparen))} Sparraten – also Vermögensaufbau.</td></tr>
</table>

<h2>4. Immobilienvermögen</h2>
${r.immo.length ? r.immo.map((x) => `
<table class="liste">
  <tr><th colspan="2">${esc(x.v.name)} – ${x.v.nutzung === "vermietet" ? "vermietet" : "selbst genutzt"}</th><th class="r${x.v.schaetzung ? " sz" : ""}">Wert ${x.v.wert != null ? eur(x.v.wert) : "–"}</th><th class="r">Miete/M ${eur(x.miete)}</th><th class="r"></th></tr>
  <tr><td><i>Darlehen</i></td><td><i>Zins · Zinsbindung</i></td><td class="r"><i>Rate/M</i></td><td class="r"><i>Restschuld</i></td><td class="r"><i>Stand</i></td></tr>
  ${x.kredite.map((y) => `<tr><td>${esc(y.v.name)}</td><td>${prz(y.v.zins)} · ${dt(y.v.zinsbindungBis) || "–"}</td><td class="b">${eur(y.k.rate)}</td><td class="b${y.v.schaetzung ? " sz" : ""}">${e2(y.k.Rheute ?? y.v.restschuld)}</td><td class="r">heute*</td></tr>`).join("") || `<tr><td colspan="5">keine Darlehen</td></tr>`}
  ${x.v.notiz ? `<tr><td colspan="5" class="h">Wertansatz: ${esc(x.v.notiz)}</td></tr>` : ""}
</table>`).join("") : "<p>Keine Immobilien erfasst.</p>"}

<h2>5. Vermögen</h2>
<table class="liste">
  <tr><th>Art</th><th>Bezeichnung</th><th class="r">Sparrate/M</th><th class="r">Wert</th></tr>
  ${r.immo.map((x) => `<tr><td>Immobilie</td><td>${esc(x.v.name)}</td><td></td><td class="b${x.v.schaetzung ? " sz" : ""}">${e2(x.v.wert)}</td></tr>`).join("")}
  ${r.bauspar.map((x) => `<tr><td>Bausparvertrag</td><td>${esc(x.v.name)}${x.v.bausparsumme ? ` · Summe ${eur0(x.v.bausparsumme)}` : ""}</td><td class="b">${eur(x.b.rate)}</td><td class="b${x.v.schaetzung ? " sz" : ""}">${e2(x.b.Gheute)}</td></tr>`).join("")}
  ${r.depots.map((x) => `<tr><td>Wertpapiere</td><td>${esc(x.v.name)}</td><td class="b">${eur(x.p.rate)}</td><td class="b${x.v.schaetzung ? " sz" : ""}">${e2(x.p.Wheute)}</td></tr>`).join("")}
  ${sa.guthaben.map((g) => `<tr><td>Bank-/Sparguthaben</td><td>${esc(g.text)}${sa.guthabenStand ? ` · Stand ${dt(sa.guthabenStand)}` : ""}</td><td></td><td class="b">${e2(g.betrag)}</td></tr>`).join("")}
  ${r.privat.gruppen.filter((g) => g.richtung === "verliehen" && g.saldo).map((g) => `<tr><td>Forderung privat</td><td>verliehen an ${esc(g.person)}</td><td></td><td class="b">${e2(g.saldo)}</td></tr>`).join("")}
  ${sa.sonstVermoegen.map((g) => `<tr><td>Weiteres Vermögen</td><td>${esc(g.text)}</td><td></td><td class="b">${e2(g.betrag)}</td></tr>`).join("")}
  <tr class="summe"><td colspan="3">Summe Vermögen</td><td class="b">${eur(r.aktivaSumme)}</td></tr>
</table>

<h2>6. Verbindlichkeiten</h2>
<table class="liste">
  <tr><th>Art</th><th>Bezeichnung</th><th class="r">Rate/M</th><th class="r">Restschuld</th></tr>
  ${r.immo.flatMap((x) => x.kredite.map((y) => `<tr><td>Immobiliendarlehen</td><td>${esc(y.v.name)}</td><td class="b">${eur(y.k.rate)}</td><td class="b${y.v.schaetzung ? " sz" : ""}">${e2(y.k.Rheute ?? y.v.restschuld)}</td></tr>`)).join("")}
  ${r.kredOhne.map((y) => `<tr><td>Ratenkredit</td><td>${esc(y.v.name)}</td><td class="b">${eur(y.k.rate)}</td><td class="b${y.v.schaetzung ? " sz" : ""}">${e2(y.k.Rheute ?? y.v.restschuld)}</td></tr>`).join("")}
  ${r.privat.gruppen.filter((g) => g.richtung === "geliehen" && g.saldo).map((g) => `<tr><td>Privatdarlehen</td><td>von ${esc(g.person)}</td><td></td><td class="b">${e2(g.saldo)}</td></tr>`).join("")}
  ${sa.sonstSchulden.map((g) => `<tr><td>Weitere</td><td>${esc(g.text)}</td><td></td><td class="b">${e2(g.betrag)}</td></tr>`).join("")}
  <tr class="summe"><td colspan="3">Summe Verbindlichkeiten</td><td class="b">${eur(r.passivaSumme)}</td></tr>
  <tr class="summe"><td colspan="3">Vermögen abzüglich Verbindlichkeiten</td><td class="b">${eur(r.aktivaSumme - r.passivaSumme)}</td></tr>
</table>

<h2>7. Erklärung</h2>
<p class="erkl">Ich/Wir versichere(n), alle vorstehenden Angaben nach bestem Wissen vollständig und wahrheitsgemäß gemacht zu haben. Gegen mich/uns wurden bisher keine Zwangsmaßnahmen (z. B. Gehaltspfändung, Zwangsversteigerung, Insolvenzverfahren) eingeleitet. Ich/Wir bin/sind meinen/unseren Zahlungsverpflichtungen bisher stets ordnungsgemäß nachgekommen.</p>
<div class="unterschriften">${unterschrift}</div>
<p class="fuss"><span class="sz-l"></span>Gelb hinterlegt = geschätzter Wert (z. B. Kaufpreis bzw. Baukosten statt Gutachten, Depot nach Einzahlungen statt Kurswert).<br>* Restschulden zum heutigen Tag, fortgeschrieben ab dem letzten Kontoauszug mit vereinbarter Rate und Sollzins. Einnahmen und Ausgaben laut Haushaltsplanung (Real Cash), jährliche Beträge anteilig je Monat.</p>
</body></html>`;
}
