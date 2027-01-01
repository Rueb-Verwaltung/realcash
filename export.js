/* Real Cash – Export: Excel im Aufbau der ursprünglichen Tabelle (Vorlage in vorlage/),
   Teilen bzw. Herunterladen. Übernommen aus Version 2.6. */
"use strict";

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
  // Einmalzahlungen kennt die Excel-Vorlage nicht (nur Monat/Jahr) – sie bleiben in der App
  for (const p of [...d.posten].filter((q) => q.rhythmus !== "einmalig" && !beendet(q)).sort((a, b) => sortKey(a) - sortKey(b))) {
    const jr = p.rhythmus === "jährlich", iv = intervall(p);
    let notiz = p.notiz || "";
    if (jr && iv > 1) notiz = [`Fällig alle ${iv} Jahre${p.bezugsjahr ? ` (nächstes Mal ${p.bezugsjahr})` : ""}, Betrag je Fälligkeit ${eur(p.betrag)} – hier als Jahresdurchschnitt`, notiz].filter(Boolean).join(" | ");
    if (hatEnde(p)) notiz = [`Endet am ${langDatum(vDatum(p.ende))}`, notiz].filter(Boolean).join(" | ");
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
  const privat = privatSummen(d);
  reihe.push(...privat.gruppen.map((g) => ({ typ: "privat", name: `${g.richtung === "verliehen" ? "Verliehen an" : "Geliehen von"} ${g.person}`, g })));

  const START = 13, ende = START + reihe.length - 1;
  const bereich = (sp) => `$${sp}$${START}:$${sp}$${ende}`;
  zeile(4, [T("A4", FETT, "Immobilien"), F("B4", EURO, `SUMIF(${bereich("A")},"Immobilie",${bereich("D")})`)]);
  zeile(5, [T("A5", FETT, "Bausparguthaben"), F("B5", EURO, `SUMIF(${bereich("A")},"Bausparvertrag",${bereich("D")})`)]);
  zeile(6, [T("A6", FETT, "Depots & Konten"), F("B6", EURO, `SUMIF(${bereich("A")},"Depot / Konto",${bereich("D")})`)]);
  zeile(7, [T("A7", FETT, "Restschulden"), F("B7", EURO, `-SUM(${bereich("E")})`)]);
  zeile(8, [T("A8", FETT, "Nettovermögen"), F("B8", EURO_FETT, privat.forderung ? "SUM(B4:B7)+B10" : "SUM(B4:B7)")]);
  zeile(9, [T("A9", FETT, "Vermögensaufbau / Monat"), F("B9", EURO, `SUM(${bereich("K")})+SUMIF(${bereich("A")},"Bausparvertrag",${bereich("I")})+SUMIF(${bereich("A")},"Depot / Konto",${bereich("I")})`),
    T("C9", HINWEIS, "Tilgung + Spar- und Bausparraten")]);
  if (privat.forderung) zeile(10, [T("A10", FETT, "Privat verliehen"), F("B10", EURO, `SUMIF(${bereich("A")},"Privat-Darlehen",${bereich("D")})`)]);
  const kopf = ["Typ", "Bezeichnung", "Objekt", "Wert / Guthaben heute", "Restschuld heute", "Stand vom", "Zins % p. a.", "Zinsbindung bis",
    "Rate / Sparrate mtl.", "davon Zins mtl.", "davon Tilgung mtl.", "Restschuld Ende Zinsbindung", "Bausparsumme", "Notiz"];
  const SP = "ABCDEFGHIJKLMN";
  zeile(12, kopf.map((k, i) => T(`${SP[i]}12`, KOPF, k)));
  reihe.forEach((v, n) => {
    const r = START + n, z = [];
    const obj = v.objekt && vFind(v.objekt, d);
    z.push(T(`A${r}`, 0, v.g ? "Privat-Darlehen" : VTYP[v.typ].name), T(`B${r}`, 0, v.name), T(`C${r}`, 0, obj ? obj.name : ""));
    if (v.g) z.push(N(`${v.g.richtung === "verliehen" ? "D" : "E"}${r}`, EURO, v.g.saldo));
    else if (v.typ === "immobilie") {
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
