/* Finanzen – Darlehen (C257).
   Ein Bereich für alle Darlehen: Kredite der Banken (Einträge „kredit“ unter Vermögen, hier nur anders gruppiert)
   und private Darlehen (Feld „darlehen“ der Datendatei, Buchungen je Person; Auszahlung plus, Rückzahlung oder Erlass minus).
   Die privaten Buchungen standen bis C256 in der Familie-Datei. Sie wird nur gelesen; übernommen wird per Knopf,
   eine einzelne Buchung auch mit ihrer ersten Änderung. „einstellungen.darlehenAusFamilie“ merkt die übernommenen Kennungen, damit nichts doppelt zählt
   und hier Gelöschtes nicht zurückkommt. Gerechnet wird in kern.js (privatSummen). */
"use strict";

const pdText = (richtung, person) => `${richtung === "verliehen" ? "Verliehen an" : "Geliehen von"} ${person}`;
const pdDatum = (s) => (vDatum(s) ? langDatum(vDatum(s)) : "ohne Datum");

function viewDarlehen() {
  const d = S.daten;
  const bank = vListe(d).filter((v) => v.typ === "kredit").map((v) => ({ v, k: kreditProjektion(v, d) }))
    .sort((a, b) => (b.k.Rheute || 0) - (a.k.Rheute || 0));
  const privat = privatSummen(d), offen = privatOffen(d);
  const summe = (l, f) => l.reduce((s, x) => s + (x.k[f] || 0), 0);
  const bankSchuld = summe(bank, "Rheute"), gesamt = bankSchuld + privat.schuld, fehlt = bank.filter((x) => x.k.Rheute == null).length;
  const gruppen = [...vListe(d).filter((v) => v.typ === "immobilie").map((o) => [o.name, bank.filter((x) => x.v.objekt === o.id)]),
    ["Ohne Objekt", bank.filter((x) => !(x.v.objekt && vFind(x.v.objekt, d)))]].filter(([, l]) => l.length);
  const kopf = `<section class="karte">
    <span class="pegel-label">Restschuld heute</span>
    <div class="pegel-wert num">${eur0(gesamt)}</div>
    <div class="bilanz num">
      ${bank.length ? `<span>Banken (${bank.length})</span><b>${eur0(bankSchuld)}</b>` : ""}
      ${Math.abs(privat.schuld) >= 0.005 ? `<span>Privat geliehen</span><b>${eur0(privat.schuld)}</b>` : ""}
      ${summe(bank, "rate") > 0.005 ? `<span>Raten im Monat</span><b>${eur0(summe(bank, "rate"))}</b><span>davon Zinsen</span><b>${eur0(summe(bank, "zinsJetzt"))}</b><span>davon Tilgung</span><b>${eur0(summe(bank, "tilgJetzt"))}</b>` : ""}
      ${Math.abs(privat.forderung) >= 0.005 ? `<span>Privat verliehen (Forderung)</span><b>${eur0(privat.forderung)}</b>` : ""}
    </div>
    ${fehlt ? `<p class="hinweis"><span class="wert-fehlt">Bei ${fehlt} ${fehlt === 1 ? "Kredit" : "Krediten"} fehlt die Restschuld.</span> Bis dahin ist die Summe zu niedrig.</p>` : ""}
    ${privat.luecke ? `<p class="hinweis"><span class="wert-fehlt">${esc(privat.luecke)}</span> Die Summe ist unvollständig.</p>` : ""}
  </section>`;
  const uebernahme = offen.length ? `<section class="karte"><h2>Aus Familie übernehmen</h2>
    <p class="hinweis" style="margin-top:0">${offen.length} private ${offen.length === 1 ? "Buchung steht" : "Buchungen stehen"} noch in der Familie-Datei. ${offen.length === 1 ? "Sie ist" : "Sie sind"} hier schon mitgerechnet. Nach dem Übernehmen pflegt ihr sie nur noch hier.</p>
    <button type="button" class="knopf primaer" data-pd-uebernehmen>Übernehmen</button></section>` : "";
  const bankKarten = gruppen.map(([name, l]) => `<section class="karte"><div class="karte-kopf"><h2>${esc(name)}</h2><span class="neben num">${eur0(summe(l, "Rheute"))}</span></div>
    <ul class="liste">${l.map((x) => vZeile(x.v, d)).join("")}</ul></section>`).join("");
  const privatKarten = privat.gruppen.map((g) => `<section class="karte"><div class="karte-kopf"><h2>${esc(pdText(g.richtung, g.person))}</h2><span class="neben num">${eur0(g.saldo)}</span></div>
    <ul class="liste">${g.buchungen.map((x) => `<li><button class="zeile" data-pd="${esc(x.id)}">
      <span class="zeile-haupt"><span class="zeile-titel" style="display:block">${esc(x.bemerkung || (zahlAus(x.betrag) < 0 ? "Rückzahlung" : "Auszahlung"))}</span><span class="zeile-sub"><span>${pdDatum(x.datum)}</span></span></span>
      <span class="zeile-betrag"><span class="b1 num">${zahlAus(x.betrag) > 0 ? "+" : ""}${eur(zahlAus(x.betrag))}</span></span></button></li>`).join("")}</ul></section>`).join("");
  return { plus: "Darlehen anlegen", html: `${kopf}${uebernahme}${bankKarten}${privatKarten}
    ${bank.length || privat.gruppen.length ? "" : `<section class="karte"><p class="leise" style="margin:0">Noch kein Darlehen erfasst. Mit Plus einen Kredit oder ein privates Darlehen anlegen.</p></section>`}
    <p class="hinweis" style="margin:12px 4px">Kredite werden ab dem Stand-Datum mit Rate und Zins fortgeschrieben. Private Darlehen sind die Summe ihrer Buchungen, ohne Zins. Alles zählt im Nettovermögen mit.</p>` };
}

function darlehenWaehlen() {
  blattOeffnen(blattHtml("Neues Darlehen", `<div class="typ-wahl"><button type="button" data-dl="bank"><span class="v-icon">${ic("kredit")}</span>Kredit einer Bank</button>
    <button type="button" data-dl="privat"><span class="v-icon">${ic("darlehen")}</span>Privates Darlehen oder Zahlung darauf</button></div>`,
    `<button type="button" class="knopf" data-zu style="flex:1">Abbrechen</button>`, "dlform"), { klein: true });
  $$("[data-dl]", $("#dlg")).forEach((b) => b.addEventListener("click", () => (b.dataset.dl === "bank" ? vFormular(null, "kredit") : privatFormular())));
}

function privatFormular(alt) {
  const x = alt ? { ...alt } : { id: uid(), richtung: "geliehen", person: "", datum: isoHeute(), betrag: "", bemerkung: "" };
  let richtung = x.richtung === "verliehen" ? "verliehen" : "geliehen", weniger = zahlAus(x.betrag) < 0;
  const segment = (name, l, wert) => `<div class="seg-feld"><div class="segment" role="group">${l.map(([w, t]) => `<button type="button" data-${name}="${w}" aria-pressed="${wert === w}">${t}</button>`).join("")}</div></div>`;
  const personen = [...new Set(privatListe().map((p) => p.person).filter(Boolean))];
  blattOeffnen(blattHtml(alt ? "Private Buchung" : "Privates Darlehen", `
    <div class="feldgruppe">
      ${segment("pd-richtung", [["geliehen", "Wir haben geliehen"], ["verliehen", "Wir haben verliehen"]], richtung)}
      <div class="feld"><label for="pd-person">Von / an</label><input id="pd-person" name="person" list="pd-personen" value="${esc(x.person || "")}" autocomplete="off"><datalist id="pd-personen">${personen.map((p) => `<option value="${esc(p)}">`).join("")}</datalist></div>
    </div>
    <div class="feldgruppe" style="margin-top:12px">
      ${segment("pd-art", [["mehr", "Auszahlung"], ["weniger", "Rückzahlung, Erlass"]], weniger ? "weniger" : "mehr")}
      <div class="feld"><label for="pd-betrag">Betrag</label><input id="pd-betrag" name="betrag" inputmode="decimal" placeholder="0,00 €" value="${x.betrag === "" ? "" : zahlFeld(Math.abs(zahlAus(x.betrag)))}"></div>
      <div class="feld"><label for="pd-datum">Datum</label><input id="pd-datum" name="datum" type="date" value="${esc(x.datum || "")}"></div>
      <div class="feld"><label for="pd-bemerkung">Bemerkung</label><input id="pd-bemerkung" name="bemerkung" value="${esc(x.bemerkung || "")}" autocomplete="off"></div>
    </div>
    ${alt ? `<div class="hw-aktionen" style="margin-top:14px"><button type="button" class="knopf-klein" data-pd-loeschen style="color:var(--marke)">Löschen</button></div>` : ""}`, LEISTE_SICHERN, "pdform"));
  const f = $("#pdform");
  const schalter = (attr, setzen) => $$(`[data-${attr}]`, f).forEach((b) => b.addEventListener("click", () => { setzen(b.getAttribute("data-" + attr)); $$(`[data-${attr}]`, f).forEach((y) => y.setAttribute("aria-pressed", y === b)); }));
  schalter("pd-richtung", (w) => { richtung = w; });
  schalter("pd-art", (w) => { weniger = w === "weniger"; });
  f.addEventListener("submit", async (e) => {
    e.preventDefault();
    const fd = new FormData(f), person = String(fd.get("person") || "").trim(), betrag = zahl(String(fd.get("betrag") || "").trim());
    if (!person) { $("#pd-person").focus(); status("Bitte eintragen, von wem oder an wen", true); return; }
    if (!(betrag > 0)) { $("#pd-betrag").focus(); status("Bitte einen Betrag über 0 eingeben, ohne Minus", true); return; }
    const neu = { ...x, richtung, person, datum: String(fd.get("datum") || ""), betrag: weniger ? -betrag : betrag, bemerkung: String(fd.get("bemerkung") || "").trim() };
    $("#dlg").close();
    await aendern((d) => {
      privatUebernehmen(d, neu.id);
      d.darlehen ||= [];
      const i = d.darlehen.findIndex((y) => y.id === neu.id);
      if (i >= 0) d.darlehen[i] = neu; else d.darlehen.push(neu);
    }, alt ? "Gespeichert" : "Angelegt");
  });
  $("[data-pd-loeschen]", f)?.addEventListener("click", async () => {
    if (!(await frage("Buchung löschen?", `„${x.bemerkung || pdText(richtung, x.person)}“ über ${eur(zahlAus(x.betrag))} wird entfernt.`, { ja: "Löschen", gefahr: true }))) return;
    $("#dlg").close();
    await aendern((d) => { privatUebernehmen(d, x.id); d.darlehen = (d.darlehen || []).filter((y) => y.id !== x.id); }, "Gelöscht");
  });
}

function bindeDarlehen(main) {
  klick(main, "[data-pd]", (el) => { const x = privatListe().find((y) => y.id === el.dataset.pd); if (x) privatFormular(x); });
  klick(main, "[data-pd-uebernehmen]", async (el) => {
    el.disabled = true;
    await familieDarlehenFrisch(false);   // immer den frischen Stand übernehmen, nicht den von heute Morgen
    if (S.familieDarlehen?.frisch) await aendern((d) => { privatUebernehmen(d); d.einstellungen.darlehenVollstaendig = true; }, "Übernommen");
    else status("Die Familie-Datei ist gerade nicht lesbar. Bitte mit Netz noch einmal tippen.", true);
    el.disabled = false;
  });
}
