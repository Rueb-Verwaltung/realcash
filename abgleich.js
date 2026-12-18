/* Real Cash – Kontoauszug abgleichen (C45).
   CSV aus dem Online-Banking (ING, Sparkasse, Volksbank … – Spalten werden am Kopf erkannt) wird NUR auf diesem Gerät gelesen.
   Ergebnis: Was lief wie geplant, was fehlt, was war nicht im Plan, und der Endsaldo.
   Nichts wird gespeichert oder hochgeladen; den Kontostand übernimmt ihr erst mit einem Tipp (bestehender Dialog). */

// CSV mit ; oder , – Anführungszeichen und "" werden beachtet
function csvZeilen(text) {
  const sep = (text.split(/\r?\n/).slice(0, 30).join("\n").match(/;/g) || []).length > (text.split(/\r?\n/).slice(0, 30).join("\n").match(/,/g) || []).length / 2 ? ";" : ",";
  const zeilen = []; let z = [], f = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
    else if (c === '"') q = true;
    else if (c === sep) { z.push(f); f = ""; }
    else if (c === "\n" || c === "\r") { if (c === "\r" && text[i + 1] === "\n") i++; z.push(f); zeilen.push(z); z = []; f = ""; }
    else f += c;
  }
  if (f || z.length) { z.push(f); zeilen.push(z); }
  return zeilen.map((r) => r.map((x) => x.trim()));
}
function datumAusText(s) {
  const m = /^(\d{1,2})\.(\d{1,2})\.(\d{2,4})$/.exec(String(s).trim());
  if (m) { const j = +m[3] < 100 ? 2000 + +m[3] : +m[3]; return new Date(j, +m[2] - 1, +m[1]); }
  const i = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(s).trim());
  return i ? new Date(+i[1], +i[2] - 1, +i[3]) : null;
}
// Kopfzeile suchen und Spalten zuordnen
function kontoauszugLesen(text) {
  const zeilen = csvZeilen(text);
  const kopfIdx = zeilen.findIndex((r) => r.some((x) => /^(buchung|buchungstag|buchungsdatum|datum)$/i.test(x)) && r.some((x) => /^betrag/i.test(x)));
  if (kopfIdx < 0) throw new Error("Keine Kontoauszug-Spalten gefunden (Buchungstag und Betrag).");
  const kopf = zeilen[kopfIdx], f = (re) => kopf.findIndex((x) => re.test(x));
  const sp = { datum: f(/^(buchung|buchungstag|buchungsdatum|datum)$/i), betrag: f(/^betrag/i), name: f(/auftraggeber|empf|beg(ue|ü)nstigt|zahlungspflicht|^name/i),
    zweck: f(/verwendungszweck/i), text: f(/^buchungstext$/i), saldo: f(/^saldo/i) };
  const buchungen = [];
  for (const r of zeilen.slice(kopfIdx + 1)) {
    const datum = datumAusText(r[sp.datum]); const betrag = zahl(r[sp.betrag]);
    if (!datum || !Number.isFinite(betrag)) continue;
    buchungen.push({ datum, betrag, name: sp.name >= 0 ? r[sp.name] : "", zweck: [sp.text >= 0 ? r[sp.text] : "", sp.zweck >= 0 ? r[sp.zweck] : ""].filter(Boolean).join(" · "),
      saldo: sp.saldo >= 0 && r[sp.saldo] ? zahl(r[sp.saldo]) : null });
  }
  if (!buchungen.length) throw new Error("Keine Buchungen in der Datei.");
  // Endsaldo: Saldo der jüngsten Buchung (Banken sortieren unterschiedlich)
  const jung = [...buchungen].sort((a, b) => b.datum - a.datum)[0];
  const von = new Date(Math.min(...buchungen.map((b) => b.datum))), bis = new Date(Math.max(...buchungen.map((b) => b.datum)));
  return { buchungen, von, bis, saldo: jung.saldo != null && Number.isFinite(jung.saldo) ? jung.saldo : null };
}
const woerter = (s) => String(s || "").toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").split(/[^a-z0-9]+/).filter((w) => w.length >= 4);
// Plan gegen Auszug: gleicher Betrag (±1 Cent) im Zeitfenster ±6 Tage, sonst ähnlicher Betrag (±10 %) mit passendem Namen
function abgleichen(auszug, konto, d = S.daten) {
  // Fenster 6 Tage vor dem ersten Buchungstag: Fälliges vom 1. wird oft erst am 2. oder 3. gebucht
  const vorher = new Date(auszug.von); vorher.setDate(vorher.getDate() - 6);
  const plan = zahlungenZwischen(vorher, auszug.bis, d).filter((b) => b.konto === konto);
  const frei = auszug.buchungen.map((b, i) => ({ ...b, i })), benutzt = new Set();
  const tage = (a, b) => Math.abs(a - b) / 864e5;
  const passt = [], abweichend = [], fehlt = [];
  const imFenster = (p) => frei.filter((b) => !benutzt.has(b.i) && tage(b.datum, p.datum) <= 6 && Math.sign(b.betrag) === Math.sign(p.betrag));
  // 1. Durchgang: genaue Beträge für alle Posten zuerst, damit eine abweichende Zahlung nicht den falschen Posten belegt (C81)
  const offen = [];
  for (const p of plan) {
    const t = imFenster(p).filter((b) => Math.abs(b.betrag - p.betrag) < 0.015).sort((a, b) => tage(a.datum, p.datum) - tage(b.datum, p.datum))[0];
    if (t) { benutzt.add(t.i); passt.push({ p, b: t }); } else offen.push(p);
  }
  // 2. Durchgang: Abweichungen
  for (const p of offen) {
    const im = imFenster(p);
    const name = woerter(p.p.bezeichnung);
    let t = im.filter((b) => Math.abs(b.betrag - p.betrag) <= Math.abs(p.betrag) * 0.1 && name.some((w) => woerter(b.name + " " + b.zweck).includes(w)))[0];
    if (t) { benutzt.add(t.i); abweichend.push({ p, b: t, diff: t.betrag - p.betrag }); continue; }
    // Miete (C74): Teilzahlung oder geänderter Betrag, Betrag bis ±25 %, nächster Betrag zuerst.
    // C81: auch Zahlungen des Jobcenters (Bundesagentur für Arbeit, Kosten der Unterkunft) zählen als Mieteingang
    if (p.p.richtung === "Zugang" && /miete|pacht/i.test(p.p.bezeichnung || "")) {
      t = im.filter((b) => MIET_ZAHLER.test(b.name + " " + b.zweck) && Math.abs(b.betrag - p.betrag) <= Math.abs(p.betrag) * 0.25)
        .sort((a, b) => Math.abs(a.betrag - p.betrag) - Math.abs(b.betrag - p.betrag) || tage(a.datum, p.datum) - tage(b.datum, p.datum))[0];
      if (t) { benutzt.add(t.i); abweichend.push({ p, b: t, diff: t.betrag - p.betrag }); continue; }
    }
    // als „fehlt“ nur, was im Zeitraum des Auszugs fällig war und mindestens 3 Tage vor dessen Ende
    const spaet = new Date(auszug.bis); spaet.setDate(spaet.getDate() - 3);
    if (p.datum >= auszug.von && p.datum <= spaet) fehlt.push({ p });
  }
  plan.forEach((p, i) => (p._i = i));
  for (const l of [passt, abweichend, fehlt]) l.sort((a, b) => a.p._i - b.p._i);
  const ungeplant = frei.filter((b) => !benutzt.has(b.i)).sort((a, b) => Math.abs(b.betrag) - Math.abs(a.betrag));
  return { plan, passt, abweichend, fehlt, ungeplant };
}
/* C70: „Nicht im Plan“ gegen unbestätigte (vorerfasste) Zeilen der verknüpften Excel-Register prüfen.
   Gleicher Betrag (±1 Cent), Datum ±10 Tage. Bestätigt wird erst per Tipp auf „Zahlung passt“ (Markierung in Excel verschwindet). */
const serialVon = (d) => (Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - Date.UTC(1899, 11, 30)) / 864e5;
async function registerAbgleich(auszug, ungeplant, d = S.daten) {
  const regs = vListe(d).filter((v) => v.register && v.register.id && v.register.blatt);
  if (DEMO || !regs.length || !ungeplant.length) return [];
  const treffer = [], frei = new Set(ungeplant.map((b) => b.i));
  const von = serialVon(auszug.von) - 15, bis = serialVon(auszug.bis) + 15;
  for (const imm of regs) {
    let tab; try { tab = await REG.laden(imm.register); } catch { continue; }
    const sp = regSpalten(tab.kopf);
    if (sp.datum < 0 || sp.betrag < 0) continue;
    const kand = tab.werte.map((z, i) => i).filter((i) => { const z = tab.werte[i]; return typeof z[sp.datum] === "number" && z[sp.datum] >= von && z[sp.datum] <= bis && typeof z[sp.betrag] === "number" && z[sp.betrag] !== 0; });
    if (!kand.length) continue;
    try { await REG.markierungen(imm.register, tab, kand); } catch { continue; }
    for (const i of kand) {
      if (!tab.offen.has(i)) continue;
      const z = tab.werte[i], betrag = Math.abs(z[sp.betrag]);
      const ab = sp.richtung >= 0 ? (/ab|aus/i.test(tab.text[i][sp.richtung]) && !/zu/i.test(tab.text[i][sp.richtung]) ? -1 : 1) : 0;
      const b = ungeplant.filter((b) => frei.has(b.i) && Math.abs(Math.abs(b.betrag) - betrag) < 0.015 && (!ab || Math.sign(b.betrag) === ab) && Math.abs(serialVon(b.datum) - z[sp.datum]) <= 10)
        .sort((x, y) => Math.abs(serialVon(x.datum) - z[sp.datum]) - Math.abs(serialVon(y.datum) - z[sp.datum]))[0];
      if (!b) continue;
      frei.delete(b.i);
      treffer.push({ imm, tab, i, b, titel: (sp.titel >= 0 && tab.text[i][sp.titel]) || (sp.person >= 0 && tab.text[i][sp.person]) || "Register-Zeile", datum: tab.text[i][sp.datum] });
    }
  }
  return treffer;
}
// Buchungstexte, die als Mieteingang gelten (C74, C81: Jobcenter zahlt direkt an den Vermieter)
const MIET_ZAHLER = /miete|pacht|jobcenter|bundesagentur|agentur f(?:ue|ü)r arbeit|\bkdu\b|unterkunft/i;
/* C74: Mieteingang gegen Soll (inkl. Staffel). Nur Abweichungen werden gemerkt (auf diesem Gerät) und als Hinweis
   auf die Startseite gegeben; kommt die Miete später doch, verschwindet der Hinweis beim nächsten Abgleich. */
const istMiete = (p) => p.richtung === "Zugang" && /miete|pacht/i.test(p.bezeichnung || "");
function mietPruefung(e) {
  const m = LS.get("mietPruefung", {}) || {};
  const schl = (x) => `${x.p.p.id || x.p.p.bezeichnung}@${x.p.datum.getFullYear()}-${String(x.p.datum.getMonth() + 1).padStart(2, "0")}`;
  const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  for (const x of e.passt) if (istMiete(x.p.p)) delete m[schl(x)];
  for (const x of e.abweichend) if (istMiete(x.p.p)) {
    if (x.diff >= -0.005) delete m[schl(x)];
    else m[schl(x)] = { titel: x.p.p.bezeichnung, datum: iso(x.p.datum), soll: x.p.betrag, ist: x.b.betrag };
  }
  for (const x of e.fehlt) if (istMiete(x.p.p)) m[schl(x)] = { titel: x.p.p.bezeichnung, datum: iso(x.p.datum), soll: x.p.betrag, ist: null };
  // ältere als 3 Monate verwerfen
  const grenze = new Date(); grenze.setMonth(grenze.getMonth() - 3);
  for (const [k, v] of Object.entries(m)) if (v.datum < iso(grenze)) delete m[k];
  LS.set("mietPruefung", m);
  if (typeof VERBUND !== "undefined") VERBUND.bald();
  return m;
}
const mietHinweise = () => Object.entries(LS.get("mietPruefung", {}) || {}).map(([id, v]) => ({ id, ...v,
  text: `Miete prüfen: ${v.titel} ${new Date(v.datum).toLocaleDateString("de-DE", { month: "long", year: "numeric" })} – ${v.ist == null ? "nicht eingegangen" : `${eur(v.soll - v.ist)} zu wenig`}` }));
function kontoauszugWaehlen(konto) {
  const inp = document.createElement("input");
  inp.type = "file"; inp.accept = ".csv,text/csv,text/plain";
  inp.addEventListener("change", async () => {
    const datei = inp.files && inp.files[0]; if (!datei) return;
    const roh = new Uint8Array(await datei.arrayBuffer());
    let text = new TextDecoder("utf-8").decode(roh);
    if (text.includes("�")) text = new TextDecoder("windows-1252").decode(roh);   // ältere Bank-Exporte
    try { kontoauszugZeigen(konto, kontoauszugLesen(text), datei.name); }
    catch (e) { status(e.message || String(e), true); }
  });
  inp.click();
}
function kontoauszugZeigen(konto, auszug, dateiname) {
  const e = abgleichen(auszug, konto);
  const tag = (d) => d.toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit", year: "numeric" });
  const zeile = (titel, sub, betrag, klasse = "") => `<li><div class="zeile"><span class="zeile-haupt"><span class="zeile-titel">${esc(titel)}</span><span class="zeile-sub">${sub}</span></span><b class="num ${klasse}">${eur(betrag)}</b></div></li>`;
  const block = (titel, n, inhalt, offen) => n ? `<details class="abgleich-block"${offen ? " open" : ""}><summary><b>${titel}</b><span class="neben">${n}</span></summary><ul class="liste">${inhalt}</ul></details>` : "";
  const html = blattHtml("Kontoauszug abgleichen", `
    <p class="hinweis" style="margin-top:0">${esc(kurzKonto(konto))} · ${tag(auszug.von)} bis ${tag(auszug.bis)} · ${auszug.buchungen.length} Buchungen. ${/^Abruf/.test(dateiname || "") ? "Direkt von der Bank abgerufen, nichts gespeichert." : "Die Datei bleibt auf diesem Gerät."}</p>
    <div class="kal-zahlen num">
      <div class="kal-zahl"><span>Wie geplant</span><b class="pos">${e.passt.length}</b></div>
      <div class="kal-zahl"><span>Betrag weicht ab</span><b class="${e.abweichend.length ? "neg" : ""}">${e.abweichend.length}</b></div>
      <div class="kal-zahl"><span>Geplant, nicht gefunden</span><b class="${e.fehlt.length ? "neg" : ""}">${e.fehlt.length}</b></div>
      <div class="kal-zahl"><span>Nicht im Plan</span><b>${e.ungeplant.length}</b></div>
      ${auszug.saldo != null ? `<div class="kal-zahl"><span>Kontostand laut Auszug (${tag(auszug.bis)})</span><b>${eur(auszug.saldo)}</b></div>` : ""}
    </div>
    ${block("Betrag weicht ab", e.abweichend.length, e.abweichend.map((x) => zeile(x.p.p.bezeichnung, `<span>geplant ${eur(x.p.betrag)} · gebucht ${tag(x.b.datum)}</span><span class="neg">${x.diff > 0 ? "+" : "−"}${eur(Math.abs(x.diff))}</span>`, x.b.betrag)).join(""), true)}
    ${block("Geplant, aber nicht gefunden", e.fehlt.length, e.fehlt.map((x) => zeile(x.p.p.bezeichnung, `<span>fällig ${tag(x.p.datum)}</span>`, x.p.betrag, "leise")).join(""), true)}
    <div id="ab-reg">${!DEMO && e.ungeplant.length && vListe(S.daten).some((v) => v.register) ? `<p class="hinweis">Excel-Register werden auf vorerfasste Zahlungen geprüft …</p>` : ""}</div>
    ${block("Nicht im Plan", e.ungeplant.length, e.ungeplant.slice(0, 30).map((b) => zeile(b.name || b.zweck || "Buchung", `<span>${tag(b.datum)}</span>${b.zweck && b.name ? `<span>${esc(b.zweck.slice(0, 60))}</span>` : ""}`, b.betrag)).join(""), false)}
    ${block("Wie geplant", e.passt.length, e.passt.map((x) => zeile(x.p.p.bezeichnung, `<span>${tag(x.b.datum)}</span>`, x.b.betrag, "pos")).join(""), false)}
    <p class="hinweis">Abgleich: gleicher Betrag ±6 Tage, sonst ähnlicher Betrag (±10 %) mit passendem Namen. Nichts wird gespeichert.</p>`,
    auszug.saldo != null && (heute() - auszug.bis) / 864e5 <= 3 ? `<button type="button" class="knopf" data-zu>Schließen</button><button type="button" class="knopf primaer" id="ab-stand">Kontostand übernehmen</button>` : LEISTE_SCHLIESSEN);
  const dlg = blattOeffnen(html);
  const k = $("#ab-stand", dlg);
  if (k) k.addEventListener("click", () => { dlg.close(); kontostandEintragen(konto, Number(auszug.saldo).toLocaleString("de-DE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })); });
  try { e.miete = mietPruefung(e); } catch (err) { console.warn("Mietprüfung", err); }
  e.register = registerAbgleich(auszug, e.ungeplant).catch(() => []).then((t) => {
    const ort = $("#ab-reg", dlg); if (!ort) return t;
    ort.innerHTML = t.length ? `<details class="abgleich-block" open><summary><b>Im Excel-Register vorerfasst</b><span class="neben">${t.length}</span></summary><ul class="liste">${t.map((x, n) => `<li><div class="zeile"><span class="zeile-haupt"><span class="zeile-titel">${esc(x.titel)}</span><span class="zeile-sub"><span>${esc(x.imm.name)} · Register ${esc(x.datum)} · gebucht ${tag(x.b.datum)}</span></span></span><b class="num">${eur(x.b.betrag)}</b></div><div class="ab-reg-knopf"><button type="button" class="knopf" data-rg-ok="${n}">Zahlung passt</button></div></li>`).join("")}</ul>
      <p class="hinweis">Gleicher Betrag, Datum ±10 Tage. „Zahlung passt“ entfernt die Markierung „vorerfasst“ in Excel.</p></details>` : "";
    ort.querySelectorAll("[data-rg-ok]").forEach((btn) => btn.addEventListener("click", async () => {
      const x = t[+btn.dataset.rgOk]; btn.disabled = true;
      try { await REG.bestaetigen(x.imm.register, x.tab, x.i); btn.outerHTML = `<span class="pos">In Excel bestätigt</span>`; status("In Excel bestätigt"); }
      catch (err) { btn.disabled = false; fehler(err); }
    }));
    return t;
  });
  return e;
}
