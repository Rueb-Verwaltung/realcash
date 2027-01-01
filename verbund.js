/* Real Cash – Verbund mit der Rüb-Startseite und der monatlichen Sicherung.
   Eigenständig: Ohne diese Datei läuft Real Cash unverändert weiter.
   1. Täglich und nach jedem Speichern: „Rüb Cockpit/realcash.json“ (Format „rueb-cockpit“ 1) mit den
      jährlichen Zahlungen der nächsten 14 Tage und wichtigen Hinweisen. Monatliche Zahlungen bleiben
      draußen, sie sind Routine und würden die Tagesansicht überfluten.
   2. Einmal im Monat: Excel unter festem Namen „Export/Real Cash aktuell.xlsx“ neben der Datendatei,
      damit Power Automate sie sichern kann. */
"use strict";

const VERBUND = {
  cockpitPfad: "Rüb Cockpit/realcash.json",
  tage: 14,
  kontoTage: 400,   // so viele Tage voraus stehen Mindestbestand und Kontostand im Hauptkalender
  iso(d) { return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; },
  async put(pfad, body, typ) {
    const tok = await AUTH.token();
    if (!tok) return;
    const url = `https://graph.microsoft.com/v1.0/me/drive/root:/${op(pfad).split("/").filter(Boolean).map(encodeURIComponent).join("/")}:/content`;
    const res = await fetch(url, { method: "PUT", headers: { Authorization: "Bearer " + tok, "Content-Type": typ }, body });
    if (!res.ok) throw new Error("OneDrive meldet " + res.status);
  },
  cockpit(d = S.daten) {
    const h = heute(), bis = new Date(h); bis.setDate(bis.getDate() + this.tage);
    const e = zahlungenZwischen(h, bis, d).filter((b) => b.p.rhythmus !== "monatlich").map((b) => ({
      id: `${b.p.id || b.p.bezeichnung}@${this.iso(b.datum)}`, art: "zahlung", titel: b.p.bezeichnung, datum: this.iso(b.datum),
      betragText: eur(b.betrag), bereich: kurzKonto(b.konto), person: "",
    }));
    for (const x of empfehlungen(d).filter((x) => x.stufe === "wichtig")) {
      e.push({ id: "hinweis-" + x.id, art: "hinweis", titel: x.titel, datum: this.iso(h), person: "" });
    }
    try { for (const x of mietHinweise()) e.push({ id: "miete-" + x.id, art: "hinweis", titel: x.text, datum: this.iso(h), person: "" }); } catch (err) { /* ohne Abgleich keine Hinweise */ }
    e.sort((a, b) => a.datum.localeCompare(b.datum));
    // Kennzahlen für die Sprachfrage „Wie viel muss heute aufs Konto?“ (zusätzliches Feld, ältere Leser ignorieren es)
    let kennzahlen;
    try {
      const konto = hauptkonto(d), pg = konto && pegel(konto, h, d), ist = konto && istStand(konto, d);
      if (pg) kennzahlen = { konto: kurzKonto(konto), marke: Math.round(pg.marke), stand: Math.round(pg.stand), abstand: Math.round(pg.abstand), einmal: Math.round(pg.einmal || 0),
        ist: ist ? { betrag: ist.betrag, datum: ist.datum } : undefined };
    } catch (err) { kennzahlen = undefined; }
    // Mindestbestand und Kontostand laut Plan je Tag für den Hauptkalender (C193, zusätzliches Feld)
    let kontoTage;
    try { kontoTage = this.tageswerte(d); } catch (err) { console.warn("Tageswerte", err); }
    return { format: "rueb-cockpit", version: 1, modul: "realcash", name: "Finanzen", link: "https://rueb-verwaltung.github.io/realcash/",
      stand: new Date().toISOString(), tage: this.tage, eintraege: e, kennzahlen, kontoTage };
  },
  // Hauptkonto ab heute: werte[n] = [mindestens, Kontostand laut Plan, davon Monatsausgaben,
  // davon Jahresausgaben] am Tag „ab“ + n, ganze Euro (Anteile seit C199, gerechnet wie im Real-Cash-Kalender)
  tageswerte(d = S.daten) {
    const konto = hauptkonto(d), h = heute(), werte = [];
    if (!konto) return undefined;
    for (let n = 0; n <= this.kontoTage; n++) {
      const pg = pegel(konto, new Date(h.getFullYear(), h.getMonth(), h.getDate() + n), d);
      if (!pg) break;
      werte.push([pg.marke, pg.stand, pg.minimum, Math.max(0, pg.marke - pg.einmal - pg.minimum)].map(Math.round));
    }
    return werte.length ? { konto: kurzKonto(konto), ab: this.iso(h), werte } : undefined;
  },
  async cockpitSchreiben() {
    await this.put(this.cockpitPfad, JSON.stringify(this.cockpit(), null, 1), "application/json");
    LS.set("verbundTag", this.iso(heute()) + "|3");
  },
  async excelSchreiben() {
    const monat = this.iso(heute()).slice(0, 7);
    if (LS.get("excelMonat", "") === monat) return false;
    if (privatSummen().luecke) return false;   // lieber beim nächsten Start als einen Monat lang ohne private Darlehen
    const ordner = dateipfad().split("/").slice(0, -1);
    await this.put([...ordner, "Export", "Real Cash aktuell.xlsx"].join("/"), await excelErzeugen(), XLSX_TYP);
    LS.set("excelMonat", monat);
    return true;
  },
  // Beim Start: Cockpit einmal am Tag, Excel einmal im Monat. Fehler stören die App nicht.
  async start() {
    if (DEMO || !S.daten) return;
    try { if (LS.get("verbundTag", "") !== this.iso(heute()) + "|3") await this.cockpitSchreiben(); } catch (e) { console.warn("Cockpit", e); }
    try { await this.excelSchreiben(); } catch (e) { console.warn("Excel-Export", e); }
  },
  // Nach dem Speichern: Cockpit kurz danach neu schreiben
  bald() {
    if (DEMO) return;
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.cockpitSchreiben().catch((e) => console.warn("Cockpit", e)), 4000);
  },
};
