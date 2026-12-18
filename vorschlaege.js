/* Vorschläge für Posten, von Claude neben der Datendatei abgelegt („posten-vorschlaege.json“, nie in der Datendatei selbst).
   Real Cash öffnet beim Tippen das ausgefüllte Formular; gespeichert wird erst nach Bestätigung.
   Format: { vorschlaege: [ { id, art: "neu", grund, posten: {…} } | { id, art: "aendern", postenId, grund, felder: {…} } ] }
   Ein Vorschlag verschwindet von selbst, sobald er umgesetzt ist (neu: Posten mit seiner id existiert; aendern: Felder stimmen). */
const PV = {
  liste: null, laedt: false,
  pfad() { const o = dateipfad().split("/").slice(0, -1).join("/"); return (o ? o + "/" : "") + "posten-vorschlaege.json"; },
  async laden() {
    if (PV.laedt || PV.liste || typeof DEMO !== "undefined" && DEMO) return;
    PV.laedt = true;
    try {
      const meta = await REG.api(`/root:/${PV.pfad().split("/").map(encodeURIComponent).join("/")}?select=id,@microsoft.graph.downloadUrl`);
      const j = await (await fetch(meta["@microsoft.graph.downloadUrl"], { cache: "no-store" })).json();
      PV.liste = Array.isArray(j?.vorschlaege) ? j.vorschlaege.filter(PV.gueltig) : [];
    } catch { PV.liste = []; }
    PV.laedt = false;
    if (PV.offen(S.daten).length) render(true);
  },
  gueltig(v) {
    return v && v.id && (v.art === "neu" ? v.posten && v.posten.bezeichnung : v.art === "aendern" ? v.postenId && v.felder && typeof v.felder === "object" : false);
  },
  gleich(a, b) { return JSON.stringify(a ?? null) === JSON.stringify(b ?? null); },
  offen(d) {
    if (!d || !PV.liste) return [];
    return PV.liste.filter((v) => {
      if (v.art === "neu") return !d.posten.some((p) => p.id === v.id);
      const p = d.posten.find((q) => q.id === v.postenId);
      return p && Object.entries(v.felder).some(([k, w]) => !PV.gleich(p[k], w));
    });
  },
  text(v, d) {
    if (v.art === "neu") return { titel: `Neu: ${v.posten.bezeichnung}`, sub: v.grund || "" };
    const p = d.posten.find((q) => q.id === v.postenId);
    return { titel: `Ändern: ${p ? p.bezeichnung : "Posten"}`, sub: v.grund || "" };
  },
  oeffnen(id) {
    const d = S.daten, v = PV.offen(d).find((x) => x.id === id);
    if (!v) return;
    if (v.art === "neu") {
      const basis = { richtung: "Abgang", art: "Lastschrift", rhythmus: "monatlich", tag: 1, monat: 1, intervall: 1, betrag: 0,
        fixVariabel: "fix", kostenSparen: "Kosten", konto: hauptkonto(d) || "", verursacher: d.listen.verursacher[0] || "Gemeinschaft", notiz: "" };
      formular({ ...basis, ...structuredClone(v.posten), id: v.id, _neu: true });
    } else {
      const p = d.posten.find((q) => q.id === v.postenId);
      if (p) formular({ ...structuredClone(p), ...structuredClone(v.felder) });
    }
    status("Vorschlag: bitte prüfen und speichern");
  },
  karte(d) {
    const l = PV.offen(d);
    if (!l.length) return "";
    return `<section class="karte">
    <div class="karte-kopf"><h2>Vorschläge von Claude</h2><span class="neben num">${l.length}</span></div>
    <ul class="liste">${l.map((v) => { const t = PV.text(v, d); return `<li><button type="button" class="zeile" data-pv="${esc(v.id)}"><span class="zeile-haupt"><span class="zeile-titel">${esc(t.titel)}</span>${t.sub ? `<span class="zeile-sub"><span>${esc(t.sub)}</span></span>` : ""}</span><span class="neben">Prüfen</span></button></li>`; }).join("")}</ul>
    <p class="hinweis">Tippen öffnet den ausgefüllten Posten. Gespeichert wird erst mit „Sichern“.</p>
  </section>`;
  },
};
