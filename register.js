/* Real Cash – Excel-Register je Immobilie (lesen und Zeilen erfassen).
   Die Excel-Datei bleibt die Quelle: Real Cash zeigt ihre Tabelle an und fügt nach Bestätigung eine Zeile ein.
   Verknüpfung steht am Vermögenswert: imm.register = { id, pfad, name, blatt } (abwärtskompatibel, optional).
   Nichts davon landet in der Real-Cash-Datendatei außer dieser Verknüpfung. */
"use strict";

const REG = {
  basis: "https://graph.microsoft.com/v1.0/me/drive",
  async api(url, { method = "GET", body } = {}) {
    const tok = await AUTH.token();
    if (!tok) throw new NichtAngemeldet();
    const res = await fetch(url.startsWith("http") ? url : REG.basis + url, {
      method, headers: { Authorization: "Bearer " + tok, ...(body ? { "Content-Type": "application/json" } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (res.status === 401) { LS.del("token"); throw new NichtAngemeldet(); }
    if (!res.ok) {
      let t = ""; try { t = (await res.json()).error?.message || ""; } catch {}
      throw new Error(`OneDrive meldet ${res.status}${t ? ": " + t : ""}`);
    }
    return res.status === 204 ? null : res.json();
  },
  wb: (reg) => `/items/${encodeURIComponent(reg.id)}/workbook`,
  ws: (reg) => `${REG.wb(reg)}/worksheets/${encodeURIComponent(reg.blatt)}`,

  async dateienSuchen(begriff) {
    const q = (begriff || "xlsx").replace(/'/g, "''");
    const r = await REG.api(`/root/search(q='${encodeURIComponent(q)}')?$select=id,name,parentReference,file&$top=50`);
    return (r.value || []).filter((x) => x.file && /\.xlsx$/i.test(x.name));
  },
  async blaetter(id) {
    const r = await REG.api(`/items/${encodeURIComponent(id)}/workbook/worksheets?$select=name&$expand=tables($select=name)`);
    return (r.value || []).map((w) => ({ name: w.name, tabellen: (w.tables || []).length }));
  },
  async tabelle(reg) {
    const tabs = await REG.api(`${REG.ws(reg)}/tables?$select=name`);
    if (!tabs?.value?.length) throw new Error(`Auf dem Blatt „${reg.blatt}“ gibt es keine Excel-Tabelle.`);
    return `${REG.wb(reg)}/tables/${encodeURIComponent(tabs.value[0].name)}`;
  },
  // Kopf, Zeilen (Text wie in Excel angezeigt), Rohwerte und Formeln
  async laden(reg) {
    const t = await REG.tabelle(reg);
    const r = await REG.api(`${t}/range?$select=text,values,formulas,address`);
    const [kopf, ...text] = r.text || [];
    let a1 = "";
    try { a1 = String((await REG.api(`${REG.ws(reg)}/range(address='A1')?$select=text`)).text?.[0]?.[0] || ""); } catch {}
    // Lage der Tabelle: erste Datenzeile und Spalten (für Markierungen)
    const m = String(r.address || "").split("!").pop().match(/^\$?([A-Z]+)\$?(\d+):\$?([A-Z]+)/);
    const lage = m ? { von: m[1], bis: m[3], zeile0: +m[2] + 1 } : null;
    return { t, kopf: kopf.map(String), text, werte: (r.values || []).slice(1), formeln: (r.formulas || []).slice(1), a1, lage, offen: new Set(), geprueft: new Set() };
  },
  // Welche Zeilen sind noch „vorerfasst“ (gleiche Füllfarbe wie die Legende in A1)? Nur für die angefragten Zeilen.
  async markierungen(reg, tab, indizes) {
    if (!tab.lage || !/vorerfasst|nicht bestätigt|unbestätigt/i.test(tab.a1)) return;
    if (tab.farbe === undefined) {
      try { const f = await REG.api(`${REG.ws(reg)}/range(address='A1')/format/fill`); tab.farbe = f?.color && !/^#?FFFFFF$/i.test(f.color) ? f.color.toUpperCase() : null; }
      catch { tab.farbe = null; }
    }
    if (!tab.farbe) return;
    const neu = indizes.filter((i) => !tab.geprueft.has(i));
    for (let k = 0; k < neu.length; k += 20) {
      const teil = neu.slice(k, k + 20);
      const requests = teil.map((i) => ({ id: String(i), method: "GET", url: `/me/drive${REG.ws(reg)}/range(address='${tab.lage.von}${tab.lage.zeile0 + i}')/format/fill` }));
      const r = await REG.api("https://graph.microsoft.com/v1.0/$batch", { method: "POST", body: { requests } });
      for (const a of r?.responses || []) {
        const i = +a.id; tab.geprueft.add(i);
        if (String(a.body?.color || "").toUpperCase() === tab.farbe) tab.offen.add(i); else tab.offen.delete(i);
      }
    }
  },
  // Zeile bestätigen: Markierungsfarbe der ganzen Tabellenzeile entfernen
  async bestaetigen(reg, tab, i) {
    const z = tab.lage.zeile0 + i;
    await REG.api(`${REG.ws(reg)}/range(address='${tab.lage.von}${z}:${tab.lage.bis}${z}')/format/fill/clear`, { method: "POST" });
    tab.offen.delete(i);
  },
  // Vorschläge für Verknüpfungen, von Claude neben der Datendatei abgelegt (nie in der Datendatei selbst)
  async vorschlaege() {
    const ordner = dateipfad().split("/").slice(0, -1).join("/");
    const pfad = (ordner ? ordner + "/" : "") + "register-vorschlaege.json";
    try {
      const meta = await REG.api(`/root:/${pfad.split("/").map(encodeURIComponent).join("/")}?select=id,@microsoft.graph.downloadUrl`);
      const j = await (await fetch(meta["@microsoft.graph.downloadUrl"], { cache: "no-store" })).json();
      return Array.isArray(j?.vorschlaege) ? j.vorschlaege.filter((v) => v.id && v.blatt) : [];
    } catch { return []; }
  },
};

const excelSerial = (iso) => (Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)) - Date.UTC(1899, 11, 30)) / 864e5;

// Welche Spalte ist was (nur zur Darstellung, Excel bleibt maßgeblich)
function regSpalten(kopf) {
  const f = (re) => kopf.findIndex((k) => re.test(k));
  return {
    datum: f(/datum/i), betrag: f(/betrag|summe|brutto/i), titel: f(/buchungstext|text|bezeichnung|zweck|gegenstand/i),
    person: f(/person|lieferant|empf|zahler|name/i), richtung: f(/zu.?.?ab|richtung/i),
  };
}
// Neueste oben? Erkennt die Tabelle an der Datumsspalte selbst
function regOben(tab, sp) {
  if (sp.datum < 0) return true;
  const d = tab.werte.map((z) => z[sp.datum]).filter((x) => typeof x === "number" && x > 0);
  return d.length < 2 ? true : d[0] >= d[d.length - 1];
}
// Formelspalten füllt Excel selbst
function regFormelSpalte(tab, i) {
  const f = tab.formeln.slice(0, 5).map((z) => String(z[i] ?? ""));
  return f.length > 0 && f.every((x) => x.startsWith("="));
}

/* ---------- Verknüpfen ---------- */
async function registerVerknuepfen(imm) {
  let treffer = [];
  const zeichne = (meldung = "") => {
    $("#rg-treffer").innerHTML = meldung ? `<p class="hinweis">${esc(meldung)}</p>` :
      treffer.map((x, i) => `<li><button type="button" class="zeile" data-rg-datei="${i}"><span class="zeile-haupt"><span class="zeile-titel">${esc(x.name)}</span><span class="zeile-sub">${esc(decodeURIComponent(String(x.parentReference?.path || "").replace(/^\/drive\/root:\/?/, "")))}</span></span></button></li>`).join("");
    $$("[data-rg-datei]").forEach((b) => b.addEventListener("click", () => blattWaehlen(treffer[+b.dataset.rgDatei])));
  };
  const suchen = async () => {
    zeichne("Suche …");
    try { treffer = await REG.dateienSuchen($("#rg-q").value.trim()); zeichne(treffer.length ? "" : "Keine Excel-Datei gefunden."); }
    catch (e) { fehler(e); zeichne("Suche fehlgeschlagen."); }
  };
  blattOeffnen(blattHtml(`Excel-Register für ${esc(imm.name)}`, `
    <div class="feld"><label for="rg-q">Excel-Datei suchen</label><input id="rg-q" type="search" value="${esc(imm.name)}" placeholder="Name oder Adresse"></div>
    <ul class="liste" id="rg-vorschlag"></ul>
    <ul class="liste" id="rg-treffer"></ul>
    <p class="hinweis">Real Cash liest die Tabelle und trägt nur nach eurer Bestätigung eine Zeile ein.</p>`,
    `<button type="button" class="knopf" data-zu>Abbrechen</button><button type="submit" class="knopf primaer">Suchen</button>`, "rgform"));
  $("#rgform").addEventListener("submit", (e) => { e.preventDefault(); suchen(); });
  suchen();
  REG.vorschlaege().then((vs) => {
    const vergeben = new Set(vListe(S.daten).filter((v) => v.register && v.id !== imm.id).map((v) => v.register.id));
    const wort = (t) => String(t || "").toLowerCase().split(/[^a-zäöüß0-9]+/).filter((w) => w.length >= 4);
    const passt = (v) => wort(v.objekt).some((w) => wort(imm.name).includes(w));
    const liste = vs.filter((v) => !vergeben.has(v.id)).sort((a, b) => passt(b) - passt(a));
    if (!liste.length || !$("#rg-vorschlag")) return;
    $("#rg-vorschlag").innerHTML = liste.map((v, i) => `<li><button type="button" class="zeile" data-rg-vs="${i}"><span class="zeile-haupt"><span class="zeile-titel">Vorschlag: ${esc(v.name || v.pfad)}</span><span class="zeile-sub"><span>Blatt „${esc(v.blatt)}“</span>${v.objekt ? `<span>${esc(v.objekt)}</span>` : ""}</span></span><span class="neben">Übernehmen</span></button></li>`).join("");
    $$("[data-rg-vs]").forEach((b) => b.addEventListener("click", async () => {
      const v = liste[+b.dataset.rgVs];
      const reg = { id: v.id, pfad: v.pfad || v.name, name: v.name || String(v.pfad).split("/").pop(), blatt: v.blatt };
      await aendern((x) => { const q = (x.vermoegen || []).find((y) => y.id === imm.id); if (q) q.register = reg; }, "Register verknüpft");
      registerZeigen({ ...imm, register: reg });
    }));
  });

  async function blattWaehlen(datei) {
    zeichne("Blätter werden gelesen …");
    try {
      const bl = (await REG.blaetter(datei.id)).filter((b) => b.tabellen);
      if (!bl.length) { zeichne("Diese Datei hat kein Blatt mit einer Excel-Tabelle (Einfügen › Tabelle)."); return; }
      const merken = async (blatt) => {
        const pfad = decodeURIComponent(String(datei.parentReference?.path || "").replace(/^\/drive\/root:\/?/, "")) + "/" + datei.name;
        const reg = { id: datei.id, pfad, name: datei.name, blatt };
        await aendern((x) => { const v = (x.vermoegen || []).find((q) => q.id === imm.id); if (v) v.register = reg; }, "Register verknüpft");
        registerZeigen({ ...imm, register: reg });
      };
      if (bl.length === 1) return merken(bl[0].name);
      $("#rg-treffer").innerHTML = bl.map((b) => `<li><button type="button" class="zeile" data-rg-blatt="${esc(b.name)}"><span class="zeile-haupt"><span class="zeile-titel">Blatt „${esc(b.name)}“</span></span></button></li>`).join("");
      $$("[data-rg-blatt]").forEach((b) => b.addEventListener("click", () => merken(b.dataset.rgBlatt)));
    } catch (e) { fehler(e); zeichne("Datei konnte nicht gelesen werden."); }
  }
}

/* ---------- Anzeigen ---------- */
async function registerZeigen(imm) {
  const reg = imm.register;
  if (!reg) return registerVerknuepfen(imm);
  blattOeffnen(blattHtml(esc(imm.name), `<p class="hinweis">Register „${esc(reg.blatt)}“ wird geladen …</p>`, LEISTE_SCHLIESSEN, "rzform"));
  let tab;
  try { tab = await REG.laden(reg); }
  catch (e) {
    fehler(e);
    $(".blatt-inhalt").innerHTML = `<p class="hinweis">Die Excel-Datei konnte nicht gelesen werden. Wurde sie verschoben oder umbenannt?</p>
      <button type="button" class="mehr-knopf" data-rg-neu>Neu verknüpfen</button>`;
    $("[data-rg-neu]").addEventListener("click", () => registerVerknuepfen(imm));
    return;
  }
  const sp = regSpalten(tab.kopf);
  let filter = "", anzahl = 40, nurOffen = false;
  const betragText = (z) => {
    if (sp.betrag < 0) return "";
    const ab = sp.richtung >= 0 && /ab|aus/i.test(z[sp.richtung]) && !/zu/i.test(z[sp.richtung]);
    return `<span class="zeile-betrag"><span class="b1 num ${ab ? "neg" : ""}">${ab ? "−" : ""}${esc(z[sp.betrag])}</span></span>`;
  };
  const zeile = (z, i) => {
    const titel = z[sp.titel] || z[sp.person] || z.find((x) => x) || "(leer)";
    const sub = [sp.datum >= 0 ? z[sp.datum] : "", sp.titel >= 0 && sp.person >= 0 ? z[sp.person] : ""].filter(Boolean);
    return `<li><button type="button" class="zeile" data-rg-z="${i}"><span class="zeile-haupt"><span class="zeile-titel">${esc(titel)}</span><span class="zeile-sub">${tab.offen.has(i) ? `<span class="herkunft schaetzung">unbestätigt</span>` : ""}${sub.map((s) => `<span>${esc(s)}</span>`).join("")}</span></span>${betragText(z)}</button></li>`;
  };
  const zeichne = () => {
    const q = filter.toLowerCase();
    const idx = tab.text.map((z, i) => i).filter((i) => (!q || tab.text[i].join(" ").toLowerCase().includes(q)) && (!nurOffen || tab.offen.has(i)));
    const oben = regOben(tab, sp);
    const reihe = oben ? idx : idx.reverse();
    $("#rz-liste").innerHTML = reihe.slice(0, anzahl).map((i) => zeile(tab.text[i], i)).join("") || `<li><p class="hinweis">Keine Zeile passt.</p></li>`;
    $("#rz-mehr").hidden = reihe.length <= anzahl;
    $("#rz-zahl").textContent = `${reihe.length} ${reihe.length === 1 ? "Zeile" : "Zeilen"}${nurOffen ? " unbestätigt" : ""}, neueste zuerst`;
    const ob = $("#rz-offen");
    if (ob) { ob.hidden = !tab.offen.size && !nurOffen; ob.textContent = nurOffen ? "Alle zeigen" : `Nur unbestätigte (${tab.offen.size})`; }
    $$("[data-rg-z]").forEach((b) => b.addEventListener("click", () => zeileDetail(tab, +b.dataset.rgZ, reg)));
  };
  $(".blatt-inhalt").innerHTML = `
    <p class="hinweis" style="margin-top:0">${esc(reg.name)} · Blatt „${esc(reg.blatt)}“</p>
    <button type="button" class="knopf primaer" style="width:100%;margin-bottom:10px" data-rg-erfassen>Zeile erfassen</button>
    <div class="feld"><label for="rz-q">Suchen</label><input id="rz-q" type="search" placeholder="Text, Betrag, Datum"></div>
    <p class="hinweis" id="rz-zahl"></p>
    <button type="button" class="mehr-knopf" id="rz-offen" hidden></button>
    <ul class="liste" id="rz-liste"></ul>
    <button type="button" class="mehr-knopf" id="rz-mehr" hidden>Mehr anzeigen</button>
    <button type="button" class="knopf gefahr" style="width:100%;margin-top:12px" data-rg-loesen>Verknüpfung lösen</button>`;
  $("#rz-q").addEventListener("input", (e) => { filter = e.target.value; anzahl = 40; zeichne(); });
  $("#rz-mehr").addEventListener("click", () => { anzahl += 60; zeichne(); });
  $("#rz-offen").addEventListener("click", () => { nurOffen = !nurOffen; zeichne(); });
  $("[data-rg-erfassen]").addEventListener("click", () => zeileErfassen(imm, tab, sp));
  tab.neuZeichnen = zeichne;
  // Markierungen der neuesten 60 Zeilen im Hintergrund lesen
  const neueste = (regOben(tab, sp) ? tab.text.map((_, i) => i) : tab.text.map((_, i) => i).reverse()).slice(0, 60);
  REG.markierungen(reg, tab, neueste).then(() => { if ($("#rz-liste")) zeichne(); }).catch((e) => console.warn("Markierungen", e));
  $("[data-rg-loesen]").addEventListener("click", async () => {
    if (!(await frage("Verknüpfung lösen?", "Die Excel-Datei selbst bleibt unverändert.", { ja: "Lösen", gefahr: true }))) return;
    $("#dlg").close();
    await aendern((x) => { const v = (x.vermoegen || []).find((q) => q.id === imm.id); if (v) delete v.register; }, "Verknüpfung gelöst");
  });
  zeichne();
}

function zeileDetail(tab, i, reg) {
  const z = tab.text[i], offen = tab.offen.has(i);
  const dlg = blattOeffnen(blattHtml(offen ? "Zeile · unbestätigt" : "Zeile", `<table class="rechnung"><tbody>${tab.kopf.map((k, j) => z[j] === "" ? "" : `<tr><td>${esc(k)}</td><td style="text-align:right">${esc(z[j])}</td></tr>`).join("")}</tbody></table>
    ${offen ? `<p class="hinweis">Vorerfasst. Wenn die Zahlung auf dem Konto zu sehen ist, hier bestätigen; die Markierung in Excel verschwindet.</p>` : `<p class="hinweis">Ändern bitte direkt in Excel.</p>`}`,
    offen ? `<button type="button" class="knopf" data-zu>Schließen</button><button type="submit" class="knopf primaer">Zahlung passt</button>` : LEISTE_SCHLIESSEN, "rdform"), { dlg: $("#dlg2"), klein: true });
  if (offen) $("#rdform").addEventListener("submit", async (e) => {
    e.preventDefault();
    try { await REG.bestaetigen(reg, tab, i); dlg.close(); status("Bestätigt"); tab.neuZeichnen?.(); }
    catch (err) { fehler(err); }
  });
}

/* ---------- Erfassen ---------- */
function zeileErfassen(imm, tab, sp) {
  const heute = isoHeute();
  const felder = tab.kopf.map((k, i) => {
    if (!k || regFormelSpalte(tab, i)) return null;
    const werte = tab.text.map((z) => String(z[i] ?? "").trim()).filter(Boolean);
    const zahlen = tab.werte.map((z) => z[i]).filter((x) => typeof x === "number");
    const verschieden = [...new Set(werte)];
    let art = "text";
    if (/datum/i.test(k)) art = "datum";
    else if (i === sp.betrag || (zahlen.length > werte.length * 0.8 && werte.length)) art = "zahl";
    else if (verschieden.length && (verschieden.every((v) => /^(ja|nein|zugang|abgang)$/i.test(v)) || (verschieden.length <= 3 && werte.length >= 10))) art = "wahl";
    const paare = [["ja", "nein"], ["Zugang", "Abgang"]];
    for (const pr of paare) if (verschieden.some((v) => pr.some((x) => x.toLowerCase() === v.toLowerCase()))) pr.forEach((x) => { if (!verschieden.some((v) => v.toLowerCase() === x.toLowerCase())) verschieden.push(x); });
    // häufigste Werte zuerst als Vorschläge
    const haeufig = Object.entries(werte.reduce((m, w) => (m[w] = (m[w] || 0) + 1, m), {})).sort((a, b) => b[1] - a[1]).map(([w]) => w).slice(0, 40);
    return { k, i, art, optionen: art === "wahl" ? verschieden : haeufig };
  }).filter(Boolean);
  const markierenMoeglich = /vorerfasst|nicht bestätigt|unbestätigt/i.test(tab.a1);
  const feldHtml = (f) => {
    const id = `rf-${f.i}`;
    if (f.art === "datum") return `<div class="feld"><label for="${id}">${esc(f.k)}</label><input id="${id}" type="date" value="${/beleg|zahl/i.test(f.k) || f.i === sp.datum ? heute : ""}"></div>`;
    if (f.art === "zahl") return `<div class="feld"><label for="${id}">${esc(f.k)}</label><input id="${id}" inputmode="decimal" placeholder="0,00"></div>`;
    if (f.art === "wahl") return `<div class="feld"><label for="${id}">${esc(f.k)}</label><select id="${id}"><option value=""></option>${f.optionen.map((o) => `<option>${esc(o)}</option>`).join("")}</select></div>`;
    return `<div class="feld"><label for="${id}">${esc(f.k)}</label><input id="${id}" list="${id}-l" autocomplete="off"><datalist id="${id}-l">${f.optionen.map((o) => `<option value="${esc(o)}">`).join("")}</datalist></div>`;
  };
  const dlg = blattOeffnen(blattHtml("Zeile erfassen", `
    <p class="hinweis" style="margin-top:0">${esc(imm.name)} · ${esc(imm.register.blatt)}. Formelspalten rechnet Excel selbst.</p>
    <div class="feldgruppe">${felder.map(feldHtml).join("")}</div>
    ${markierenMoeglich ? `<label class="feld" style="display:flex;gap:10px;align-items:center"><input type="checkbox" id="rf-mark" checked> Als „vorerfasst“ markieren (Farbe aus A1)</label>` : ""}`,
    `<button type="button" class="knopf" data-zu>Abbrechen</button><button type="submit" class="knopf primaer">Prüfen</button>`, "rfform"), { dlg: $("#dlg2") });
  $("#rfform").addEventListener("submit", async (e) => {
    e.preventDefault();
    const werte = {}, zeilen = [];
    for (const f of felder) {
      const roh = $(`#rf-${f.i}`, dlg).value.trim();
      if (!roh) continue;
      if (f.art === "zahl") {
        const n = zahl(roh);
        if (Number.isNaN(n)) { $(`#rf-${f.i}`, dlg).focus(); status(`${f.k}: Zahl ungültig`, true); return; }
        werte[f.i] = n; zeilen.push(`${f.k}: ${n.toLocaleString("de-DE", { minimumFractionDigits: 2 })}`);
      } else if (f.art === "datum") { werte[f.i] = excelSerial(roh); zeilen.push(`${f.k}: ${roh.split("-").reverse().join(".")}`); }
      else { werte[f.i] = roh; zeilen.push(`${f.k}: ${roh}`); }
    }
    if (!zeilen.length) { $("input, select", dlg)?.focus(); status("Bitte mindestens ein Feld ausfüllen", true); return; }
    const mark = !!$("#rf-mark", dlg)?.checked;
    await new Promise((weiter) => { dlg.addEventListener("close", weiter, { once: true }); dlg.close(); });
    if (!(await frage("In Excel eintragen?", zeilen.join(" · ") + (mark ? " · markiert als vorerfasst" : ""), { ja: "Eintragen" }))) return;
    try {
      status("Wird eingetragen …");
      await registerZeileSchreiben(imm.register, tab, werte, regOben(tab, sp), mark);
      status("In Excel eingetragen");
      registerZeigen(imm);
    } catch (err) { fehler(err); }
  });
}

async function registerZeileSchreiben(reg, tab, werte, oben, markieren) {
  const zeile = tab.kopf.map((_, i) => (i in werte ? werte[i] : null));
  const r = await REG.api(`${tab.t}/rows/add`, { method: "POST", body: oben ? { index: 0, values: [zeile] } : { values: [zeile] } });
  if (markieren) {
    try {
      const fill = await REG.api(`${REG.ws(reg)}/range(address='A1')/format/fill`);
      if (fill?.color && !/^#?FFFFFF$/i.test(fill.color)) {
        const rng = await REG.api(`${tab.t}/rows/itemAt(index=${r?.index ?? 0})/range?$select=address`);
        const adr = String(rng.address).split("!").pop();
        await REG.api(`${REG.ws(reg)}/range(address='${adr}')/format/fill`, { method: "PATCH", body: { color: fill.color } });
      }
    } catch { /* Färben ist nur Komfort */ }
  }
}
