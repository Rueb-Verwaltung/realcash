/* Datenerhalt: DATENFORMAT (Feld „schema“) zählt nur hoch, wenn sich der Aufbau ändert; eine ältere App überschreibt keine neuere Datei. */
const DATENFORMAT = 2;  // 2: Rhythmus „einmalig“ mit Datum (C42)
/* Finanzen (früher Real Cash) – Anmeldung und Speicher.
   Datenhaltung: eine JSON-Datei im eigenen OneDrive (Microsoft Graph), nichts anderswo.
   Ohne clientId in config.js läuft die App im Demo-Modus (Beispieldaten, nur in diesem Browser).
   Übernommen aus Version 2.6; neu ist die tägliche Sicherung vor dem ersten Speichern. */
"use strict";

const CFG = window.REALCASH_CONFIG || {};
const DEMO = !CFG.clientId;
const LS = {
  get(k, d) { try { const v = localStorage.getItem("rc." + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem("rc." + k, JSON.stringify(v)); } catch {} },
  del(k) { try { localStorage.removeItem("rc." + k); } catch {} },
};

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
    catch (e) { if (NACHHOLEN.istNetzfehler(e)) throw e; LS.del("token"); return null; }  // ohne Netz angemeldet bleiben
  },
  abmelden() { LS.del("token"); LS.del("cache"); LS.del("konto"); LS.del("familieDarlehen"); location.hash = "#uebersicht"; location.reload(); },
};

// Robuste Anmeldung für alle Module (anmeldung-teilen.js, C136); ohne den Baustein gilt der Code oben
window.RB_ANMELDUNG?.haerten(AUTH, "rc.", "#uebersicht");

/* ---------- Speicher: OneDrive (Graph) oder Demo (lokal) ---------- */
const op = (p) => (window.ORDNER ? ORDNER.pfad(p) : p);  // Speicherort nach Ordner-Umzug (ordner.js)
const dateipfad = () => op(LS.get("dateipfad", CFG.dateipfad || "Real Cash App/realcash-daten.json"));
const graphPfad = () => "https://graph.microsoft.com/v1.0/me/drive/root:/" + dateipfad().split("/").map(encodeURIComponent).join("/");

class NichtAngemeldet extends Error {}
class KeineDatei extends Error {}
class Konflikt extends Error {}

// Private Darlehen aus der Familie-Datei nur lesen (C257). Geschrieben wird dort nichts, übernommen wird in die eigene Datei (darlehen.js).
// Ohne Netz gilt der letzte gelesene Stand; ist gar nichts da, sagt „fehler“, dass die Summe unvollständig ist.
async function familieDarlehenLesen() {
  try {
    const tok = await AUTH.token();
    if (!tok) return null;
    const pfad = op("Familie App/familie-daten.json").split("/").map(encodeURIComponent).join("/");
    const meta = await fetch(`https://graph.microsoft.com/v1.0/me/drive/root:/${pfad}?select=id,@microsoft.graph.downloadUrl`, { headers: { Authorization: "Bearer " + tok } });
    let liste = [];
    if (meta.status !== 404) {
      if (!meta.ok) throw new Error("OneDrive meldet " + meta.status);
      const res = await window.RB_LADEN.datei(await meta.json());
      if (!res.ok) throw new Error("OneDrive meldet " + res.status);
      const j = await res.json();
      liste = (Array.isArray(j?.darlehen) ? j.darlehen : []).map((x) => ({ id: String(x.id || ["fam", x.richtung, x.person, x.datum, x.betrag].join("-")),
        richtung: x.richtung === "verliehen" ? "verliehen" : "geliehen", person: String(x.person || ""), datum: String(x.datum || ""), betrag: betragLesen(x.betrag) ?? String(x.betrag), bemerkung: String(x.bemerkung || "") }));
    }
    LS.set("familieDarlehen", liste);
    return { liste, frisch: true };
  } catch (e) {
    console.warn("Familie-Darlehen", e);
    const alt = LS.get("familieDarlehen", null);
    return alt ? { liste: alt } : { liste: [], fehler: true };
  }
}
const SPEICHER = {
  async laden() {
    if (DEMO) { S.daten = normalisieren(LS.get("demo", null) || demoDaten()); return; }
    const tok = await AUTH.token();
    if (!tok) throw new NichtAngemeldet();
    await window.ORDNER?.klaeren(tok);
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
    const res = await window.RB_LADEN.datei(m);
    if (!res.ok) throw new Error("Datei konnte nicht geladen werden (" + res.status + ")");
    const roh = await res.text();
    S.zuNeu = Number(JSON.parse(roh)?.schema || 1) > DATENFORMAT;
    S.daten = normalisieren(JSON.parse(roh));
    S.geladen = roh;
    S.etag = m.eTag;
    S.geladenUm = Date.now();
    LS.set("cache", { daten: S.daten, zeit: Date.now() });
    // Offline-Eingaben dieses Geräts nachtragen; klappt das nicht, bleibt der Offline-Stand sichtbar
    if (OFFLINE.offen() && !OFFLINE.laeuft) {
      await OFFLINE.nachholen();
      if (OFFLINE.offen()) S.daten = normalisieren(OFFLINE.offen().lokal);
    }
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
  // Einmal am Tag vor dem ersten Speichern: geladenen Stand als Sicherung daneben ablegen.
  // Gibt es die Datei des Tages schon, bleibt sie unverändert. Fehler blockieren das Speichern nicht, werden aber gemeldet (TAGESSICHERUNG in nachholen.js, C245).
  async sichern(tok) {
    const tag = isoDatum(heute());
    if (LS.get("sicherung", "") === tag) { window.TAGESSICHERUNG?.da("Finanzen"); return; }   // auch wenn ein anderes Fenster gesichert hat
    if (!S.geladen) return;
    const ordner = dateipfad().split("/").slice(0, -1);
    const pfad = [...ordner, `realcash-daten-sicherung-${tag}.json`].map(encodeURIComponent).join("/");
    try {
      const res = await fetch(`https://graph.microsoft.com/v1.0/me/drive/root:/${pfad}:/content?@microsoft.graph.conflictBehavior=fail`, {
        method: "PUT", headers: { Authorization: "Bearer " + tok, "Content-Type": "application/json" }, body: S.geladen,
      });
      if (!res.ok && res.status !== 409) throw new Error("OneDrive-Fehler (" + res.status + ")");
      LS.set("sicherung", tag);
      window.TAGESSICHERUNG?.da("Finanzen");
    } catch (e) { window.TAGESSICHERUNG?.fehlt("Finanzen", e); }
  },
  async schreiben(neu, nurWennUnveraendert = true) {
    if (DEMO) { LS.set("demo", neu); S.daten = neu; return; }
    if (S.zuNeu) throw new Error("Deine Daten wurden mit einer neueren App-Version gespeichert. Bitte die App neu laden (Seite aktualisieren), dann klappt das Speichern wieder.");
    const tok = await AUTH.token();
    if (!tok) throw new NichtAngemeldet();
    if (S.geladen) { let alt = null; try { alt = JSON.parse(S.geladen); } catch {} DATENWAECHTER.schuetzen(alt, neu, "Finanzen"); }
    await this.sichern(tok);
    const h = { Authorization: "Bearer " + tok, "Content-Type": "application/json" };
    if (nurWennUnveraendert && S.etag) h["If-Match"] = S.etag;
    const res = await fetch(graphPfad() + ":/content", { method: "PUT", headers: h, body: JSON.stringify(neu, null, 1) });
    if (res.status === 412) throw new Konflikt();
    if (res.status === 401) { LS.del("token"); throw new NichtAngemeldet(); }
    if (!res.ok) throw new Error("Speichern fehlgeschlagen (" + res.status + ")");
    const m = await res.json();
    S.etag = m.eTag; S.daten = neu; S.geladen = JSON.stringify(neu, null, 1);
    LS.set("cache", { daten: neu, zeit: Date.now() });
    window.TAGESSICHERUNG?.gespeichert("Finanzen");
    if (typeof VERBUND !== "undefined") VERBUND.bald();
  },
};

// Offline-Eingaben (siehe nachholen.js): ohne Netz auf dem Gerät merken, beim nächsten Online-Gang nachtragen
const OFFLINE = NACHHOLEN.neu({
  schluessel: "rc.offline",
  async lesen() { await SPEICHER.laden(); return { daten: S.daten, etag: S.etag }; },
  async schreiben(daten) { await SPEICHER.schreiben(normalisieren(daten)); },
  istKonflikt: (e) => e instanceof Konflikt,
  async sichern(fern) {
    const tok = await AUTH.token();
    const zeit = new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-");
    const pfad = [...dateipfad().split("/").slice(0, -1), `realcash-daten-vor-nachtrag-${zeit}.json`].map(encodeURIComponent).join("/");
    const res = await fetch(`https://graph.microsoft.com/v1.0/me/drive/root:/${pfad}:/content`, {
      method: "PUT", headers: { Authorization: "Bearer " + tok, "Content-Type": "application/json" }, body: JSON.stringify(fern, null, 1),
    });
    if (!res.ok) throw new Error("Sicherung vor dem Nachtragen fehlgeschlagen (" + res.status + ")");
  },
  nachher(daten, info) {
    S.daten = normalisieren(daten);
    if (typeof render === "function") render();
    if (typeof standAktuell === "function") standAktuell();
    status(`${info.anzahl} Offline-Eingabe${info.anzahl === 1 ? "" : "n"} nachgetragen` + (info.konflikte.length ? ` · ${info.konflikte.length} Kollision${info.konflikte.length === 1 ? "" : "en"} – bitte ansehen` : ""), !!info.konflikte.length);
  },
  fehler() { const p = OFFLINE.offen(); if (p) { S.daten = normalisieren(p.lokal); if (typeof render === "function") render(); } },
  aendern: (m) => aendern(m),
});

function offlineAendern(mutator) {
  const basis = S.daten;
  const kopie = structuredClone(OFFLINE.ausgang(S.daten));
  mutator(kopie);
  const neu = normalisieren(kopie);
  if (!OFFLINE.merken(basis, neu)) { fehler(new Error("Nicht gespeichert: Der Speicher dieses Geräts ist voll. Bitte mit Netz erneut versuchen.")); return false; }
  S.daten = neu;
  render();
  const n = OFFLINE.anzahl();
  standZeigen(`Offline · ${n} Eingabe${n === 1 ? "" : "n"} warte${n === 1 ? "t" : "n"}`);
  status("Ohne Netz gespeichert – wird beim nächsten Online-Gang eingetragen");
  return true;
}

// Änderung anwenden und speichern. Hat das andere Handy inzwischen gespeichert,
// wird der neue Stand geladen und die Änderung darauf erneut angewendet.
// Ohne Netz: Änderung auf dem Gerät merken und später nachtragen (nachholen.js).
async function aendern(mutator, meldung = "Gespeichert") {
  status("Speichern …");
  if (!DEMO && OFFLINE.offen()) {
    await OFFLINE.nachholen();                         // erst ältere Offline-Eingaben nachtragen
    if (OFFLINE.offen()) return offlineAendern(mutator);
  }
  for (let versuch = 0; versuch < 3; versuch++) {
    const kopie = structuredClone(S.daten);
    mutator(kopie);
    try {
      await SPEICHER.schreiben(normalisieren(kopie));
      status(meldung + (DEMO ? " (Demo)" : ""));
      render();
      return true;
    } catch (e) {
      if (!DEMO && NACHHOLEN.istNetzfehler(e)) return offlineAendern(mutator);
      if (e instanceof Konflikt) {
        try { await SPEICHER.laden(); }
        catch (e2) { if (!DEMO && NACHHOLEN.istNetzfehler(e2)) return offlineAendern(mutator); fehler(e2); return false; }
        continue;
      }
      fehler(e);
      return false;
    }
  }
  fehler(new Error("Speichern nicht möglich – bitte neu laden."));
  return false;
}
