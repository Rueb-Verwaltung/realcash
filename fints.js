/* Real Cash – Konten per FinTS abrufen (C71).
   Weg: App → eigene Brücke (Cloudflare Worker, speichert nichts) → Bank. Die Bibliothek lib-fints wird erst bei Bedarf geladen.
   Auf dem Gerät (localStorage „rc.fints“): Brücken-Adresse, Registrierungsnummer, Login-Name, Bank-Parameter (BPD/UPD), Zuordnung der Konten.
   NIE gespeichert: PIN und TAN. Die PIN liegt nur im Arbeitsspeicher dieser Seite und ist nach dem Schließen weg.
   Real Cash schreibt nur nach eurer Bestätigung: Kontostand über den bestehenden Dialog, Restschuld/Guthaben über „Übernehmen“. */

const FINTS_LS = "rc.fints";
const FINTS_VERSION = "1.0";
const FINTS_LIB = "lib/lib-fints.js?v=1";
const FINTS_PIN = new Map();            // Zugang-ID → PIN, nur bis die Seite geschlossen wird
const FINTS_TAGE = 35;                  // Umsätze der letzten Wochen für den Abgleich
const FINTS_BANKEN = {
  ing: { name: "ING", blz: "50010517", url: "https://fints.ing.de/fints/" },
  sparkasse: { name: "Sparkasse", blz: "", url: "" },
  lbs: { name: "LBS", blz: "", url: "" },
  andere: { name: "Andere Bank", blz: "", url: "" },
};

/* ---------- Einstellungen auf dem Gerät ---------- */
const ISO_ZEIT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/;
function fintsLesen() {
  let c = null;
  try { c = JSON.parse(localStorage.getItem(FINTS_LS) || "null", (k, v) => (typeof v === "string" && ISO_ZEIT.test(v) ? new Date(v) : v)); } catch (e) { c = null; }
  c = c && typeof c === "object" ? c : {};
  return { bruecke: c.bruecke || "", produktId: c.produktId || "", taeglich: c.taeglich !== false, gefragtAm: c.gefragtAm || "", zugaenge: Array.isArray(c.zugaenge) ? c.zugaenge : [] };
}
function fintsSchreiben(c) { localStorage.setItem(FINTS_LS, JSON.stringify(c)); }
const fintsHeute = () => isoDatum(heute());
const fintsBereit = (c = fintsLesen()) => !!(c.bruecke && c.produktId);
const kontoSchluessel = (a) => [a.iban || "", a.accountNumber || "", a.subAccountId || ""].join("|");

/* ---------- Bibliothek ---------- */
function fintsBibliothek() {
  if (window.LibFints) return Promise.resolve(window.LibFints);
  if (fintsBibliothek.p) return fintsBibliothek.p;
  fintsBibliothek.p = new Promise((ok, nein) => {
    const s = document.createElement("script");
    s.src = FINTS_LIB;
    s.onload = () => (window.LibFints ? ok(window.LibFints) : nein(new Error("FinTS-Bibliothek fehlt")));
    s.onerror = () => { fintsBibliothek.p = null; nein(new Error("FinTS-Bibliothek nicht ladbar (offline?)")); };
    document.head.appendChild(s);
  });
  return fintsBibliothek.p;
}
async function fintsClient(z, pin, c = fintsLesen()) {
  const L = await fintsBibliothek();
  globalThis.LibFintsBruecke = c.bruecke.replace(/\/+$/, "") + "/";
  const conf = z.info
    ? L.FinTSConfig.fromBankingInformation(c.produktId, FINTS_VERSION, z.info, z.login, pin, z.tanVerfahren || undefined, z.tanMedium || undefined)
    : L.FinTSConfig.forFirstTimeUse(c.produktId, FINTS_VERSION, z.url, z.blz, z.login, pin);
  if (!conf.url) conf.url = z.url;
  return { client: new L.FinTSClient(conf), conf };
}
const bankText = (r) => (r && r.bankAnswers || []).map((a) => a.text).filter(Boolean).slice(0, 3).join(" · ");

/* ---------- PIN und TAN ---------- */
function geheimAbfragen(titel, { label, hinweis = "", ok = "Weiter" }) {
  return new Promise((fertig) => {
    const dlg = $("#dlg2");
    blattOeffnen(blattHtml(titel, `
      <div class="feldgruppe"><div class="feld block"><label for="fg-geheim">${esc(label)}</label>
      <input id="fg-geheim" type="password" autocomplete="off" autocapitalize="off" spellcheck="false" style="text-align:left"></div></div>
      ${hinweis ? `<p class="vorschau">${hinweis}</p>` : ""}`,
      `<button type="button" class="knopf" data-zu>Abbrechen</button><button type="submit" class="knopf primaer">${esc(ok)}</button>`, "fgform"), { dlg, klein: true });
    let raus = null;
    $("#fgform").addEventListener("submit", (e) => { e.preventDefault(); if (!$("#fg-geheim").value) { $("#fg-geheim").focus(); status(`Bitte ausfüllen: ${label}`, true); return; } raus = $("#fg-geheim").value; dlg.close(); });
    dlg.addEventListener("close", () => { const w = raus; raus = null; fertig(w); }, { once: true });
    setTimeout(() => $("#fg-geheim")?.focus(), 60);
  });
}
async function pinFuer(z) {
  if (FINTS_PIN.has(z.id)) return FINTS_PIN.get(z.id);
  const pin = await geheimAbfragen(`PIN ${z.name}`, { label: `PIN für ${z.login}`,
    hinweis: "Die PIN bleibt nur, solange Real Cash offen ist, und wird nirgends gespeichert. Sie geht verschlüsselt über eure Brücke an die Bank." });
  if (!pin) return null;
  FINTS_PIN.set(z.id, pin);
  return pin;
}
const warte = (ms) => new Promise((r) => setTimeout(r, ms));
// Antwort mit TAN-Bedarf zu Ende führen: Freigabe in der App (abwarten) oder TAN eingeben
async function mitTan(antwort, weiter, conf, { warteMs = 1000 } = {}) {
  let r = antwort;
  const m = conf.selectedTanMethod;
  if (!r.requiresTan) return r;
  if (m && m.isDecoupled) {
    const p = m.decoupled || {};
    let abgebrochen = false;
    const dlg = blattOeffnen(blattHtml("Freigabe in der Banking-App", `
      <p class="hinweis" style="margin-top:0">${esc(r.tanChallenge || "Bitte den Abruf in eurer Banking-App freigeben.")}</p>
      <p class="hinweis" id="fx-warte">Warte auf die Freigabe …</p>`, `<button type="button" class="knopf" data-zu style="flex:1">Abbrechen</button>`), { dlg: $("#dlg2"), klein: true });
    dlg.addEventListener("close", () => { abgebrochen = true; }, { once: true });
    await warte((p.waitingSecondsBeforeFirstStatusRequest ?? 2) * warteMs);
    const max = Math.min(p.maxStatusRequests || 60, 100);
    for (let i = 0; i < max && !abgebrochen; i++) {
      r = await weiter(r.tanReference);
      if (!r.requiresTan) break;
      await warte((p.waitingSecondsBetweenStatusRequests ?? 3) * warteMs);
    }
    if (dlg.open) { abgebrochen = false; dlg.close(); }
    if (r.requiresTan) throw new Error("Freigabe nicht erteilt – Abruf abgebrochen");
    return r;
  }
  const tan = await geheimAbfragen("TAN eingeben", { label: "TAN", hinweis: esc(r.tanChallenge || "TAN aus eurem TAN-Verfahren eingeben.") });
  if (!tan) throw new Error("Ohne TAN abgebrochen");
  return weiter(r.tanReference, tan);
}

/* ---------- Zugang einrichten ---------- */
function zugangFormular() {
  return new Promise((fertig) => {
    const dlg = $("#dlg2");
    const opt = Object.entries(FINTS_BANKEN).map(([k, b]) => `<option value="${k}">${esc(b.name)}</option>`).join("");
    blattOeffnen(blattHtml("Bankzugang hinzufügen", `
      <div class="feldgruppe">
        <div class="feld block"><label for="fz-bank">Bank</label><select id="fz-bank" name="bank">${opt}</select></div>
        <div class="feld block"><label for="fz-blz">Bankleitzahl</label><input id="fz-blz" name="blz" inputmode="numeric" autocomplete="off" style="text-align:left"></div>
        <div class="feld block"><label for="fz-url">FinTS-Adresse</label><input id="fz-url" name="url" autocomplete="off" placeholder="https://…" style="text-align:left"></div>
        <div class="feld block"><label for="fz-login">Login (Anmeldename oder Kontonummer)</label><input id="fz-login" name="login" autocomplete="off" autocapitalize="off" style="text-align:left"></div>
      </div>
      <p class="vorschau">ING ist vorbelegt. Für Sparkasse und LBS stehen Bankleitzahl und FinTS-Adresse in der Institutsliste, die ihr mit der Registrierung bekommt. Die Adresse muss auch in der Brücke freigegeben sein.</p>`,
      `<button type="button" class="knopf" data-zu>Abbrechen</button><button type="submit" class="knopf primaer">Verbinden</button>`, "fzform"), { dlg });
    const setze = () => { const b = FINTS_BANKEN[$("#fz-bank").value]; $("#fz-blz").value = b.blz; $("#fz-url").value = b.url; };
    $("#fz-bank").addEventListener("change", setze); setze();
    let raus = null;
    $("#fzform").addEventListener("submit", (e) => {
      e.preventDefault();
      const f = new FormData(e.target), w = (k) => String(f.get(k) || "").trim();
      if (!/^\d{8}$/.test(w("blz"))) { $("#fz-blz").focus(); status("Bankleitzahl: 8 Ziffern", true); return; }
      if (!/^https:\/\//.test(w("url"))) { $("#fz-url").focus(); status("FinTS-Adresse muss mit https:// beginnen", true); return; }
      if (!w("login")) { e.target.login.focus(); status("Bitte den Login eintragen.", true); return; }
      raus = { bank: w("bank"), name: FINTS_BANKEN[w("bank")].name, blz: w("blz"), url: w("url"), login: w("login") };
      dlg.close();
    });
    dlg.addEventListener("close", () => fertig(raus), { once: true });
  });
}
function tanVerfahrenWaehlen(liste) {
  const decoupled = liste.filter((m) => m.isDecoupled);
  if (liste.length === 1) return Promise.resolve(liste[0]);
  if (decoupled.length === 1) return Promise.resolve(decoupled[0]);
  return new Promise((fertig) => {
    const dlg = $("#dlg2");
    blattOeffnen(blattHtml("TAN-Verfahren", `<ul class="liste">${liste.map((m, i) => `<li><button type="button" class="zeile" data-tv="${i}" style="width:100%;text-align:left"><span class="zeile-titel">${esc(m.name)}</span><span class="zeile-sub">${m.isDecoupled ? "Freigabe in der App" : "TAN eingeben"}</span></button></li>`).join("")}</ul>`,
      `<button type="button" class="knopf" data-zu style="flex:1">Abbrechen</button>`), { dlg, klein: true });
    let raus = null;
    $$("[data-tv]", dlg).forEach((b) => b.addEventListener("click", () => { raus = liste[+b.dataset.tv]; dlg.close(); }));
    dlg.addEventListener("close", () => fertig(raus), { once: true });
  });
}
// Vorschlag, wohin ein Bankkonto in Real Cash gehört
function zuordnungVorschlag(a, d = S.daten) {
  const t = a.accountType, text = `${a.product || ""} ${a.holder1 || ""}`.toLowerCase();
  const vertraege = vListe(d);
  const passend = (typ) => vertraege.filter((v) => v.typ === typ).find((v) => woerter(v.name).some((w) => text.includes(w)));
  if (t === "LoanMortgageAccount") { const v = passend("kredit"); return v ? "v:" + v.id : ""; }
  if (t === "HomeSavingsContract") { const v = passend("bauspar"); return v ? "v:" + v.id : ""; }
  if (t === "CheckingAccount") { const k = d.listen.konten.find((k) => woerter(k).some((w) => text.includes(w))) || hauptkonto(d); return k ? "k:" + k : ""; }
  return "";
}
function zuordnungDialog(z, konten, d = S.daten) {
  return new Promise((fertig) => {
    const dlg = $("#dlg");
    const alt = Object.fromEntries((z.konten || []).map((k) => [k.schluessel, k.ziel]));
    const ziele = [["", "nicht abrufen"], ...d.listen.konten.map((k) => ["k:" + k, "Konto: " + k]),
      ...vListe(d).filter((v) => v.typ === "kredit" || v.typ === "bauspar").map((v) => ["v:" + v.id, (v.typ === "kredit" ? "Kredit: " : "Bauspar: ") + v.name])];
    const art = { CheckingAccount: "Girokonto", SavingsAccount: "Sparkonto", LoanMortgageAccount: "Darlehen", HomeSavingsContract: "Bausparvertrag", CreditCardAccount: "Kreditkarte", SecuritiesAccount: "Depot", FixedDepositAccount: "Festgeld" };
    blattOeffnen(blattHtml(`Konten bei ${esc(z.name)}`, `
      <p class="hinweis" style="margin-top:0">Wohin gehört jedes Konto in Real Cash? Kredite und Bausparverträge liefern nur einen Vorschlag für Restschuld bzw. Guthaben.</p>
      <div class="feldgruppe">${konten.map((a, i) => {
        const s = kontoSchluessel(a), w = s in alt ? alt[s] : zuordnungVorschlag(a, d);
        const titel = `${art[a.accountType] || "Konto"} ${a.product ? "· " + a.product : ""}`;
        const nr = a.iban ? a.iban.replace(/^(.{4}).*(.{4})$/, "$1 … $2") : "Nr. …" + String(a.accountNumber).slice(-4);
        return `<div class="feld block"><label for="fk-${i}">${esc(titel)} <span class="leise">${esc(nr)}</span></label>
          <select id="fk-${i}" data-fk="${i}">${ziele.map(([v, t]) => `<option value="${esc(v)}"${v === w ? " selected" : ""}>${esc(t)}</option>`).join("")}</select></div>`;
      }).join("")}</div>`, `<button type="button" class="knopf" data-zu>Abbrechen</button><button type="submit" class="knopf primaer">Speichern</button>`, "fkform"), { dlg });
    let raus = null;
    $("#fkform").addEventListener("submit", (e) => {
      e.preventDefault();
      raus = konten.map((a, i) => ({ schluessel: kontoSchluessel(a), ziel: $(`[data-fk="${i}"]`, dlg).value, art: a.accountType, iban: a.iban || "", nr: a.accountNumber, unter: a.subAccountId || "" }));
      dlg.close();
    });
    dlg.addEventListener("close", () => fertig(raus), { once: true });
  });
}
async function zugangHinzufuegen() {
  const c = fintsLesen();
  if (!fintsBereit(c)) { fintsVerwalten(); return; }
  const neu = await zugangFormular(); if (!neu) return;
  const z = { id: uid(), ...neu };
  const pin = await pinFuer(z); if (!pin) return;
  try {
    status("Verbinde mit " + z.name + " …");
    let { client, conf } = await fintsClient(z, pin, c);
    let r = await client.synchronize();
    if (!r.success) throw new Error(bankText(r) || "Anmeldung abgelehnt");
    const tv = await tanVerfahrenWaehlen(conf.availableTanMethods);
    if (!tv) return;
    client.selectTanMethod(tv.id);
    if (tv.activeTanMedia && tv.activeTanMedia.length === 1 && String(tv.tanMediaRequirement).toLowerCase().includes("required")) { client.selectTanMedia(tv.activeTanMedia[0]); z.tanMedium = tv.activeTanMedia[0]; }
    r = await mitTan(await client.synchronize(), (ref, tan) => client.synchronizeWithTan(ref, tan), conf);
    if (!r.success) throw new Error(bankText(r) || "Synchronisierung fehlgeschlagen");
    const konten = (conf.bankingInformation.upd && conf.bankingInformation.upd.bankAccounts) || [];
    if (!konten.length) throw new Error("Die Bank hat keine Konten gemeldet");
    z.tanVerfahren = tv.id; z.info = conf.bankingInformation;
    const zuo = await zuordnungDialog(z, konten); if (!zuo) return;
    z.konten = zuo;
    const c2 = fintsLesen(); c2.zugaenge = [...c2.zugaenge.filter((x) => x.id !== z.id), z]; fintsSchreiben(c2);
    status(`${z.name} verbunden: ${zuo.filter((k) => k.ziel).length} Konten`);
    fintsVerwalten();
  } catch (e) { FINTS_PIN.delete(z.id); status(e.message || String(e), true); }
}

/* ---------- Abruf ---------- */
function auszugAusAbruf(statements, saldo, von, bis) {
  const tag = (x) => { const t = new Date(x); return new Date(t.getFullYear(), t.getMonth(), t.getDate()); };
  const buchungen = (statements || []).flatMap((s) => s.transactions || []).map((t) => ({
    datum: tag(t.entryDate || t.valueDate), betrag: Number(t.amount),
    name: t.remoteName || "", zweck: [t.bookingText, t.purpose].filter(Boolean).join(" · "), saldo: null,
  })).filter((b) => Number.isFinite(b.betrag) && !isNaN(b.datum));
  return { buchungen, von: tag(von), bis: tag(bis), saldo: saldo == null ? null : Number(saldo) };
}
async function zugangAbrufen(z, c) {
  const pin = await pinFuer(z); if (!pin) return null;
  const { client, conf } = await fintsClient(z, pin, c);
  const ups = (conf.bankingInformation.upd && conf.bankingInformation.upd.bankAccounts) || [];
  const bis = heute(), von = new Date(bis); von.setDate(von.getDate() - FINTS_TAGE);
  const raus = [];
  try {
    for (const k of (z.konten || []).filter((k) => k.ziel)) {
      const konto = ups.find((a) => kontoSchluessel(a) === k.schluessel);
      if (!konto) { raus.push({ k, fehler: "Konto nicht mehr in der Bankliste" }); continue; }
      try {
        const b = await mitTan(await client.getAccountBalance(konto), (ref, tan) => client.getAccountBalanceWithTan(ref, tan), conf);
        if (!b.success || !b.balance) throw new Error(bankText(b) || "Kein Saldo");
        const e = { k, saldo: b.balance.balance, datum: b.balance.date };
        if (k.ziel.startsWith("k:")) {
          const u = await mitTan(await client.getAccountStatements(konto, von, bis), (ref, tan) => client.getAccountStatementsWithTan(ref, tan), conf);
          if (u.success) e.auszug = auszugAusAbruf(u.statements, b.balance.balance, von, bis);
          else e.hinweis = bankText(u) || "Umsätze nicht abrufbar";
        }
        raus.push(e);
      } catch (err) {
        if (/PIN/i.test(err.message || "")) FINTS_PIN.delete(z.id);
        raus.push({ k, fehler: err.message || String(err) });
      }
    }
  } finally {
    const c2 = fintsLesen(), x = c2.zugaenge.find((y) => y.id === z.id);
    if (x) { x.info = conf.bankingInformation; x.letzterAbruf = fintsHeute(); fintsSchreiben(c2); }
  }
  return raus;
}
async function fintsAbrufen() {
  const c = fintsLesen();
  if (!fintsBereit(c) || !c.zugaenge.length) { fintsVerwalten(); return; }
  const alle = [];
  for (const z of c.zugaenge) {
    try { const r = await zugangAbrufen(z, c); if (r) alle.push(...r.map((e) => ({ ...e, z }))); }
    catch (e) { FINTS_PIN.delete(z.id); alle.push({ z, k: { ziel: "" }, fehler: e.message || String(e) }); }
  }
  if (alle.length) abrufZeigen(alle);
  return alle;
}
// Vorschlag für Kredit/Bauspar: Bank-Saldo gegen den von Real Cash fortgeschriebenen Wert
function vertragVorschlag(e, d = S.daten) {
  const v = vListe(d).find((x) => "v:" + x.id === e.k.ziel); if (!v) return null;
  const bank = Math.round(Math.abs(e.saldo) * 100) / 100;
  const rc = v.typ === "kredit" ? kreditProjektion(v, d).Rheute : bausparProjektion(v, d).Gheute;
  return { v, feld: v.typ === "kredit" ? "restschuld" : "guthaben", bank, rc: rc == null ? null : rc, diff: rc == null ? null : bank - rc };
}
function abrufZeigen(alle) {
  const tag = (x) => new Date(x).toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit", year: "numeric" });
  const zeilen = alle.map((e, i) => {
    const titel = e.k.ziel ? e.k.ziel.slice(2) : e.z.name;
    if (e.fehler) return `<li><div class="zeile"><span class="zeile-haupt"><span class="zeile-titel">${esc(e.z.name)} · ${esc(titel)}</span><span class="zeile-sub neg">${esc(e.fehler)}</span></span></div></li>`;
    if (e.k.ziel.startsWith("v:")) {
      const p = vertragVorschlag(e); if (!p) return "";
      return `<li><div class="zeile"><span class="zeile-haupt"><span class="zeile-titel">${esc(p.v.name)}</span>
        <span class="zeile-sub"><span>Bank ${tag(e.datum)}: ${eur(p.bank)}</span>${p.rc != null ? `<span>Real Cash: ${eur(p.rc)}</span>` : ""}</span></span>
        <button type="button" class="knopf-klein primaer" data-fv="${i}">Übernehmen</button></div></li>`;
    }
    return `<li><div class="zeile"><span class="zeile-haupt"><span class="zeile-titel">${esc(kurzKonto(titel))}</span>
      <span class="zeile-sub"><span>${tag(e.datum)}</span><span>${e.auszug ? e.auszug.buchungen.length + " Buchungen" : esc(e.hinweis || "")}</span></span></span>
      <b class="num">${eur(e.saldo)}</b>${e.auszug ? `<button type="button" class="knopf-klein" data-fa="${i}">Abgleich</button>` : ""}</div></li>`;
  }).join("");
  const dlg = blattOeffnen(blattHtml("Kontenabruf", `
    <p class="hinweis" style="margin-top:0">Abruf von heute. Nichts ist übernommen: Kontostand über „Abgleich“, Restschuld und Guthaben über „Übernehmen“.</p>
    <ul class="liste">${zeilen}</ul>`, `<button type="button" class="knopf" id="fa-zug">Bankzugänge</button><button type="button" class="knopf primaer" data-zu>Schließen</button>`));
  $("#fa-zug", dlg).addEventListener("click", () => fintsVerwalten());
  $$("[data-fa]", dlg).forEach((b) => b.addEventListener("click", () => { const e = alle[+b.dataset.fa]; kontoauszugZeigen(e.k.ziel.slice(2), e.auszug, "Abruf " + e.z.name); }));
  $$("[data-fv]", dlg).forEach((b) => b.addEventListener("click", async () => {
    const e = alle[+b.dataset.fv], p = vertragVorschlag(e); if (!p) return;
    const was = p.feld === "restschuld" ? "Restschuld" : "Guthaben";
    if (!(await frage(`${was} übernehmen?`, `${p.v.name}: ${was} ${eur(p.bank)}, Stand ${tag(e.datum)}. Real Cash rechnet ab diesem Stand weiter.`, { ja: "Übernehmen" }))) return;
    await aendern((x) => { const v = (x.vermoegen || []).find((y) => y.id === p.v.id); if (v) { v[p.feld] = p.bank; v.stichtag = isoDatum(new Date(e.datum)); } }, was + " übernommen");
  }));
}

/* ---------- Verwalten ---------- */
function fintsVerwalten() {
  const c = fintsLesen();
  const zug = c.zugaenge.map((z) => `<li><div class="zeile"><span class="zeile-haupt"><span class="zeile-titel">${esc(z.name)}</span>
    <span class="zeile-sub"><span>${(z.konten || []).filter((k) => k.ziel).length} Konten</span><span>${z.letzterAbruf ? "zuletzt " + z.letzterAbruf.split("-").reverse().join(".") : "noch nicht abgerufen"}</span></span></span>
    <button type="button" class="knopf-klein" data-fzz="${z.id}">Zuordnen</button><button type="button" class="knopf-klein" data-fzw="${z.id}">Entfernen</button></div></li>`).join("");
  const dlg = blattOeffnen(blattHtml("Konten verbinden", `
    ${fintsBereit(c) ? "" : `<p class="hinweis" style="margin-top:0">Einmalig nötig: 1. FinTS-Registrierung (kostenlos, Registrierungsnummer kommt per Post/Mail). 2. Eigene Brücke bei Cloudflare (Anleitung im Ordner <b>bruecke</b> des Real-Cash-Repos). Beides hier eintragen, dann Bank hinzufügen.</p>`}
    <div class="feldgruppe">
      <div class="feld block"><label for="fv-br">Brücke (Adresse)</label><input id="fv-br" name="bruecke" value="${esc(c.bruecke)}" placeholder="https://realcash-bruecke.….workers.dev" autocomplete="off" style="text-align:left"></div>
      <div class="feld block"><label for="fv-pid">Registrierungsnummer (Produkt-ID)</label><input id="fv-pid" name="produktId" value="${esc(c.produktId)}" autocomplete="off" style="text-align:left"></div>
      <label class="feld block" style="display:flex;gap:8px;align-items:center"><input type="checkbox" name="taeglich"${c.taeglich ? " checked" : ""}> Einmal am Tag beim Öffnen fragen</label>
    </div>
    <p class="vorschau">Bleibt nur auf diesem Gerät. PIN und TAN werden nie gespeichert.</p>
    ${zug ? `<ul class="liste">${zug}</ul>` : ""}
    <div class="hw-aktionen" style="margin-top:10px">
      <button type="button" class="knopf-klein" data-fneu>Bank hinzufügen</button>
      ${c.zugaenge.length ? `<button type="button" class="knopf-klein primaer" data-fab>Jetzt abrufen</button>` : ""}
    </div>`, `<button type="button" class="knopf" data-zu>Schließen</button><button type="submit" class="knopf primaer">Sichern</button>`, "fvform"));
  const sichern = () => {
    const f = new FormData($("#fvform")), x = fintsLesen();
    x.bruecke = String(f.get("bruecke") || "").trim(); x.produktId = String(f.get("produktId") || "").trim(); x.taeglich = f.get("taeglich") === "on";
    if (x.bruecke && !/^https:\/\//.test(x.bruecke)) { $("#fvform").bruecke.focus(); status("Brücke muss mit https:// beginnen", true); return false; }
    fintsSchreiben(x); return true;
  };
  $("#fvform").addEventListener("submit", (e) => { e.preventDefault(); if (sichern()) { status("Gesichert"); dlg.close(); } });
  klick(dlg, "[data-fneu]", () => { if (sichern()) zugangHinzufuegen(); });
  klick(dlg, "[data-fab]", () => { if (sichern()) { dlg.close(); fintsAbrufen(); } });
  $$("[data-fzw]", dlg).forEach((b) => b.addEventListener("click", async () => {
    if (!(await frage("Bankzugang entfernen?", "Entfernt nur die Verbindung auf diesem Gerät. In Real Cash und bei der Bank ändert sich nichts.", { ja: "Entfernen", gefahr: true }))) return;
    const x = fintsLesen(); x.zugaenge = x.zugaenge.filter((z) => z.id !== b.dataset.fzw); fintsSchreiben(x); FINTS_PIN.delete(b.dataset.fzw); fintsVerwalten();
  }));
  $$("[data-fzz]", dlg).forEach((b) => b.addEventListener("click", async () => {
    const x = fintsLesen(), z = x.zugaenge.find((y) => y.id === b.dataset.fzz);
    const konten = (z && z.info && z.info.upd && z.info.upd.bankAccounts) || [];
    const zuo = await zuordnungDialog(z, konten); if (!zuo) { fintsVerwalten(); return; }
    z.konten = zuo; fintsSchreiben(x); fintsVerwalten();
  }));
}
// Einmal am Tag beim ersten Öffnen fragen (die PIN muss jemand eingeben – ohne gespeicherte PIN kein stiller Abruf)
function fintsTaeglich() {
  const c = fintsLesen();
  if (DEMO || !c.taeglich || !fintsBereit(c) || !c.zugaenge.length || c.gefragtAm === fintsHeute() || blattOffen()) return false;
  if (c.zugaenge.every((z) => z.letzterAbruf === fintsHeute())) return false;
  c.gefragtAm = fintsHeute(); fintsSchreiben(c);
  const dlg = blattOeffnen(blattHtml("Konten abrufen?", `<p class="hinweis" style="margin-top:0">Heute noch kein Abruf von ${esc(c.zugaenge.map((z) => z.name).join(", "))}. Dauert etwa eine Minute (PIN, ggf. Freigabe in der App).</p>`,
    `<button type="button" class="knopf" data-zu>Später</button><button type="button" class="knopf primaer" id="ft-ja">Jetzt abrufen</button>`), { dlg: $("#dlg2"), klein: true });
  $("#ft-ja", dlg).addEventListener("click", () => { dlg.close(); fintsAbrufen(); });
  return true;
}
